"""YouTube lecture ingestion with public captions + optional Gemini Lite fallback.

Design principles (100% original PanelCoach implementation):
1. Strict 11-char YouTube ID validation (rejects arbitrary hosts / SSRF).
2. Tier 1: Fetch public captions via YouTube ANDROID player endpoint (free).
3. Tier 2: When YouTube bot-blocks datacenter IPs or video has no captions AND
   GEMINI_API_KEY is configured, use YouTube oEmbed + Gemini countTokens (<=60m cap)
   + parallel chunked transcription with strict timestamp bounds checking.
4. Tier 3: Return structured VIDEO_NEEDS_TRANSCRIPT so the UI offers instant
   Paste / .srt / .vtt / audio upload fallback with zero dead ends.
"""
import asyncio
import json
import os
import re
from urllib.parse import parse_qs, urlparse

import httpx

YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
ANDROID_UA = "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip"
GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
MAX_DURATION_SEC = 3600  # 60 min cap to protect free-tier quota
CHUNK_SEC = 240
MAX_CHUNKS_PARALLEL = 6
AUDIO_TOKENS_PER_SEC = 32
MAX_TOTAL_CHARS = 40000


def extract_youtube_id(raw: str) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    try:
        parsed = urlparse(s if s.lower().startswith(("http://", "https://")) else "https://" + s)
    except ValueError:
        return None
    host = (parsed.hostname or "").lower()
    host = re.sub(r"^(www|m|music)\.", "", host)
    vid = None
    if host == "youtu.be":
        vid = parsed.path.lstrip("/").split("/")[0]
    elif host in ("youtube.com", "youtube-nocookie.com"):
        qs = parse_qs(parsed.query)
        if qs.get("v"):
            vid = qs["v"][0]
        else:
            m = re.match(r"^/(?:shorts|embed|live|v)/([^/?#]+)", parsed.path)
            if m:
                vid = m.group(1)
    return vid if vid and YOUTUBE_ID_RE.match(vid) else None


def format_mmss(sec: float) -> str:
    s = max(0, int(sec))
    h, rem = divmod(s, 3600)
    m, r = divmod(rem, 60)
    return f"{h}:{m:02d}:{r:02d}" if h else f"{m:02d}:{r:02d}"


def parse_mmss(val: str) -> int | None:
    m = re.match(r"^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$", (val or "").strip())
    if not m:
        return None
    return int(m.group(1) or 0) * 3600 + int(m.group(2)) * 60 + int(m.group(3))


def group_segments_to_chunks(segments: list[dict], max_chunk_chars: int = 680) -> list[dict]:
    """Merge short caption segments into clean MM:SS study chunks."""
    out: list[dict] = []
    cur_start: float | None = None
    cur_parts: list[str] = []
    cur_len = 0
    total = 0

    for seg in sorted(segments, key=lambda x: x.get("start", 0)):
        txt = re.sub(r"\[[^\]]*\]", " ", str(seg.get("text", "")))
        txt = re.sub(r"\s+", " ", txt).strip()
        if not txt:
            continue
        start = max(0.0, float(seg.get("start", 0)))
        if total >= MAX_TOTAL_CHARS or len(out) >= 64:
            break
        if cur_start is None:
            cur_start, cur_parts, cur_len = start, [txt], len(txt)
        elif cur_len + len(txt) + 1 <= max_chunk_chars and (start - cur_start) < 95:
            cur_parts.append(txt)
            cur_len += len(txt) + 1
        else:
            joined = " ".join(cur_parts)
            out.append({"ref": format_mmss(cur_start), "startSec": int(cur_start), "text": joined})
            total += len(joined)
            cur_start, cur_parts, cur_len = start, [txt], len(txt)

    if cur_start is not None and cur_parts and len(out) < 64 and total < MAX_TOTAL_CHARS:
        joined = " ".join(cur_parts)
        out.append({"ref": format_mmss(cur_start), "startSec": int(cur_start), "text": joined})
    return out


async def _fetch_oembed_title(client: httpx.AsyncClient, video_id: str) -> str | None:
    uri = f"https://www.youtube.com/watch?v={video_id}"
    try:
        r = await client.get(
            "https://www.youtube.com/oembed",
            params={"format": "json", "url": uri},
            timeout=15,
        )
        if r.status_code == 200:
            return r.json().get("title")
    except Exception:
        pass
    return None


async def _try_public_captions(client: httpx.AsyncClient, video_id: str) -> tuple[str | None, list[dict] | None, str]:
    """Return (title, segments, error_tag)."""
    try:
        r = await client.post(
            "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
            headers={"Content-Type": "application/json", "User-Agent": ANDROID_UA},
            json={
                "videoId": video_id,
                "context": {
                    "client": {
                        "clientName": "ANDROID",
                        "clientVersion": "20.10.38",
                        "androidSdkVersion": 30,
                        "hl": "en",
                    }
                },
            },
            timeout=20,
        )
    except Exception:
        return None, None, "network"
    if r.status_code != 200:
        return None, None, "http"
    data = r.json()
    play = data.get("playabilityStatus") or {}
    reason = str(play.get("reason") or "")
    title = (data.get("videoDetails") or {}).get("title")
    if re.search(r"not a bot|sign in to confirm", reason, re.I):
        return title, None, "bot_block"
    if play.get("status") != "OK":
        return title, None, "unavailable"

    tracks = (data.get("captions") or {}).get("playerCaptionsTracklistRenderer", {}).get("captionTracks") or []
    if not tracks:
        return title, None, "no_captions"

    spoken = next((t.get("languageCode", "").split("-")[0] for t in tracks if t.get("kind") == "asr"), None)

    def rank(t):
        code = str(t.get("languageCode") or "")
        return (
            (1 if t.get("kind") == "asr" else 2)
            + (4 if spoken and code.startswith(spoken) else 0)
            + (1.5 if code.startswith("en") else 1.0 if code.startswith("hi") else 0)
        )

    best = sorted(tracks, key=rank, reverse=True)[0]
    base_url = str(best.get("baseUrl") or "")
    parsed_cap = urlparse(base_url)
    if not (parsed_cap.hostname or "").endswith(".youtube.com"):
        return title, None, "bad_caption_url"
    sep = "&" if "?" in base_url else "?"
    cap_res = await client.get(base_url + sep + "fmt=json3", headers={"User-Agent": ANDROID_UA}, timeout=20)
    if cap_res.status_code != 200:
        return title, None, "caption_fetch_failed"
    try:
        cap_json = cap_res.json()
    except Exception:
        return title, None, "caption_parse_failed"
    events = cap_json.get("events") or []
    segments = []
    for ev in events:
        segs = ev.get("segs")
        if not segs:
            continue
        text = "".join(s.get("utf8", "") for s in segs).strip()
        if text:
            segments.append({"start": float(ev.get("tStartMs", 0)) / 1000.0, "text": text})
    return title, segments or None, "ok" if segments else "no_captions"


async def _gemini_request(client: httpx.AsyncClient, key: str, model: str, action: str, body: dict) -> dict | None:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:{action}"
    r = await client.post(url, headers={"x-goog-api-key": key, "Content-Type": "application/json"}, json=body, timeout=65)
    if r.status_code == 200:
        return r.json()
    if r.status_code in (429, 500, 502, 503):
        return None
    raise RuntimeError(f"gemini_{r.status_code}")


async def _try_gemini_fallback(client: httpx.AsyncClient, video_id: str, gemini_key: str) -> tuple[str | None, list[dict], int | None]:
    uri = f"https://www.youtube.com/watch?v={video_id}"
    title = await _fetch_oembed_title(client, video_id)
    tok_data = None
    for model in GEMINI_MODELS:
        tok_data = await _gemini_request(
            client, gemini_key, model, "countTokens",
            {"contents": [{"parts": [{"fileData": {"fileUri": uri}}]}]},
        )
        if tok_data:
            break
    if not tok_data:
        raise RuntimeError("gemini_unavailable")

    details = tok_data.get("promptTokensDetails") or []
    audio_tokens = next((int(d.get("tokenCount", 0)) for d in details if d.get("modality") == "AUDIO"), 0)
    duration = int(audio_tokens / AUDIO_TOKENS_PER_SEC) if audio_tokens > 0 else 0
    if duration <= 0:
        raise RuntimeError("no_audio")
    if duration > MAX_DURATION_SEC:
        raise RuntimeError("too_long")

    n_pieces = min(MAX_CHUNKS_PARALLEL, max(1, (duration + CHUNK_SEC - 1) // CHUNK_SEC))
    each = (duration + n_pieces - 1) // n_pieces
    ranges = [(i * each, min(duration, (i + 1) * each)) for i in range(n_pieces) if i * each < duration]

    async def transcribe_chunk(start_s: int, end_s: int) -> list[dict]:
        payload = {
            "contents": [{
                "parts": [
                    {
                        "fileData": {"fileUri": uri},
                        "videoMetadata": {"startOffset": f"{start_s}s", "endOffset": f"{end_s}s", "fps": 0.1},
                    },
                    {
                        "text": (
                            "Transcribe what is spoken in this video segment, in the language and script spoken. "
                            "One entry per sentence. Return JSON array of {at, text} where at is MM:SS inside this video. "
                            "If silent, return []."
                        )
                    },
                ]
            }],
            "generationConfig": {
                "mediaResolution": "MEDIA_RESOLUTION_LOW",
                "responseMimeType": "application/json",
                "responseSchema": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {"at": {"type": "STRING"}, "text": {"type": "STRING"}},
                        "required": ["at", "text"],
                    },
                },
            },
        }
        data = None
        for model in GEMINI_MODELS:
            data = await _gemini_request(client, gemini_key, model, "generateContent", payload)
            if data:
                break
        if not data:
            return []
        cand = (data.get("candidates") or [{}])[0]
        if cand.get("finishReason") != "STOP":
            return []
        raw_txt = "".join(p.get("text", "") for p in (cand.get("content") or {}).get("parts") or [])
        rows = json.loads(raw_txt or "[]")
        valid = []
        for row in rows:
            t_sec = parse_mmss(str(row.get("at", "")))
            txt = str(row.get("text", "")).strip()
            # Reject hallucinated out-of-window timestamps
            if t_sec is not None and txt and (start_s - 2) <= t_sec <= (end_s + 2):
                valid.append({"start": t_sec, "text": txt})
        return valid

    results = await asyncio.gather(*(transcribe_chunk(a, b) for a, b in ranges))
    flat = [s for batch in results for s in batch]
    return title, flat, duration


async def ingest_youtube(url_or_id: str, gemini_key: str | None = None) -> dict:
    """Ingest a YouTube video into timestamped MM:SS chunks with graceful fallbacks."""
    video_id = extract_youtube_id(url_or_id)
    if not video_id:
        return {"ok": False, "code": "INVALID_URL", "reason": "Provide a valid public YouTube URL."}

    async with httpx.AsyncClient(timeout=30) as client:
        title, segments, tag = await _try_public_captions(client, video_id)
        if segments:
            chunks = group_segments_to_chunks(segments)
            if len(chunks) >= 1:
                return {
                    "ok": True,
                    "videoId": video_id,
                    "title": title or f"YouTube {video_id}",
                    "method": "YouTube captions",
                    "chunks": chunks,
                }

        if tag == "unavailable":
            return {
                "ok": False,
                "videoId": video_id,
                "title": title,
                "code": "VIDEO_NEEDS_TRANSCRIPT",
                "reason": "This video is private, age-gated, or unavailable. Paste its transcript or upload an .srt file.",
            }

        key = (gemini_key or os.environ.get("GEMINI_API_KEY", "")).strip()
        if key:
            try:
                g_title, g_segments, duration = await _try_gemini_fallback(client, video_id, key)
                chunks = group_segments_to_chunks(g_segments)
                if chunks:
                    return {
                        "ok": True,
                        "videoId": video_id,
                        "title": g_title or title or f"YouTube {video_id}",
                        "durationSec": duration,
                        "method": "Gemini Lite audio",
                        "chunks": chunks,
                    }
            except RuntimeError as exc:
                msg = str(exc)
                if msg == "too_long":
                    return {
                        "ok": False,
                        "videoId": video_id,
                        "title": title,
                        "code": "VIDEO_NEEDS_TRANSCRIPT",
                        "reason": "This video is longer than 60 minutes. Paste the transcript or .srt file for instant study.",
                    }
                if msg == "no_audio":
                    return {
                        "ok": False,
                        "videoId": video_id,
                        "title": title,
                        "code": "VIDEO_NEEDS_TRANSCRIPT",
                        "reason": "No speech track detected in this video. Paste notes or try a different lecture.",
                    }

        return {
            "ok": False,
            "videoId": video_id,
            "title": title,
            "code": "VIDEO_NEEDS_TRANSCRIPT",
            "reason": "Automatic captions are unavailable right now. Paste the transcript or upload an .srt/.vtt file to continue.",
        }
