"""Bounded retries for replayable Sarvam REST requests and pre-stream chat failures."""
import asyncio
from collections import deque
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import os
import random

import httpx
from livekit.agents import APIConnectOptions, SessionConnectOptions
from livekit.plugins import sarvam
from openai import AsyncOpenAI


def retry_after_seconds(value):
    if not value:
        return 0
    if value.isascii() and value.isdecimal():
        return int(value)
    try:
        return max(0, (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds())
    except (ValueError, TypeError, OverflowError):
        return 0


class SarvamClient(httpx.AsyncClient):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.chat_starts = deque()

    def reserve_chat_call(self, now):
        # panel_model creates one client per room, shared by concurrent stages.
        while self.chat_starts and self.chat_starts[0] <= now - 60:
            self.chat_starts.popleft()
        if len(self.chat_starts) >= 40:
            return False
        self.chat_starts.append(now)
        return True

    async def send(self, request, **kwargs):
        # All callers send bounded JSON bodies. Buffer the request, never a successful stream.
        await request.aread()
        for attempt in range(3):
            if request.url.path.endswith("/chat/completions") and not self.reserve_chat_call(time.monotonic()):
                return httpx.Response(429, request=request, headers={"Retry-After": "60"},
                                      json={"error": {"message": "Voice session request limit reached"}})
            response = await super().send(request, **kwargs)
            if response.status_code not in (429, 500, 502, 503) or attempt == 2:
                return response
            await response.aread()
            try:
                data = response.json()
            except ValueError:
                data = None
            error = data.get("error") if isinstance(data, dict) else None
            if isinstance(error, dict) and error.get("code") == "seat_budget_exhausted_error":
                return response
            delay = max(2 ** attempt + random.uniform(0, 0.25),
                        retry_after_seconds(response.headers.get("retry-after")))
            if delay > 5:
                return response
            await response.aclose()
            await asyncio.sleep(delay)


# The HTTP layer owns LLM retries. LiveKit owns bounded WebSocket reconnects.
CHAT_CONNECT = APIConnectOptions(max_retry=0)
VOICE_CONNECT = SessionConnectOptions(
    llm_conn_options=CHAT_CONNECT,
    stt_conn_options=APIConnectOptions(max_retry=2, retry_interval=1.5),
    tts_conn_options=APIConnectOptions(max_retry=2, retry_interval=1.5),
)


def panel_model():
    key = os.environ["SARVAM_API_KEY"]
    client = AsyncOpenAI(api_key=key, base_url="https://api.sarvam.ai/v2",
                         default_headers={"api-subscription-key": key}, max_retries=0,
                         http_client=SarvamClient(timeout=httpx.Timeout(60, connect=15)))
    return sarvam.LLM(model="sarvam-105b", client=client)
