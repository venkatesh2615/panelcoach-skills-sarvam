import asyncio
import logging
import time
import uuid
import httpx


class Trace:
    """Idempotent event delivery off the audio path. No raw model inputs or credential values."""

    def __init__(self, endpoint, headers):
        self.url = endpoint + "/events"
        self.headers = headers
        self.pending = []
        self.lock = asyncio.Lock()
        self.sender = None

    def emit(self, stage, **fields):
        self.pending.append(dict(id=uuid.uuid4().hex, at=int(time.time()*1000), stage=stage,
                                 status=fields.pop("status", "ok"), **fields))
        if not self.sender or self.sender.done():
            self.sender = asyncio.create_task(self.flush())

    async def flush(self):
        async with self.lock:
            if not self.pending:
                return
            async with httpx.AsyncClient(headers=self.headers, timeout=6) as client:
                while self.pending:
                    batch = self.pending[:40]
                    for retry in range(3):
                        try:
                            response = await client.post(self.url, json={"events": batch})
                            response.raise_for_status()
                            del self.pending[:len(batch)]
                            break
                        except httpx.HTTPError:
                            await asyncio.sleep(.25 * (retry+1))
                    else:
                        logging.warning("Agent event delivery delayed")
                        return
