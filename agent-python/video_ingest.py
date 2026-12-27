"""YouTube lecture ingestion with multi-tier no-key captions + Gemini Lite fallback.

Tier order (100% original PanelCoach implementation):
1. Strict 11-char YouTube ID validation (rejects arbitrary hosts / SSRF).
   Detects playlists cleanly (PLAYLIST_DETECTED) instead of failing generically.
2. Tier 1a: Optional `youtube-transcript-api` (handles WEB/ANDROID quirks across
   all 11 Indic languages + English, zero API key).
3. Tier 1b: Direct YouTube ANDROID player endpoint (`fmt=json3` + XML/SRV1 fallback).
4. Tier 2: When captions are unavailable or bot-blocked AND GEMINI_API_KEY is set,
   use YouTube oEmbed + Gemini countTokens (<=2h cap) + parallel chunked
   transcription with 2-pass retryDelay backoff (`[FIRST, SECOND, FIRST, SECOND]`)
   and strict timestamp bounds checking.
5. Tier 3: Structured VIDEO_NEEDS_TRANSCRIPT response so the UI shows thumbnail +
   instant .srt/.vtt/audio/paste recovery with zero dead ends.
"""
import asyncio
import json
import os
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx

try:
    from youtube_transcript_api import YouTubeTranscriptApi  # type: ignore
except Exception:
    YouTubeTranscriptApi = None  # optional graceful fallback

YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
ANDROID_UA = "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip"
GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
PREFERRED_LANGS = ("en", "en-IN", "hi", "ta", "te", "kn", "ml", "mr", "bn", "gu", "pa", "or", "od")
MAX_DURATION_SEC = 7200  # 2-hour cap (matches chunked safety bound)
CHUNK_SEC = 240
MAX_CHUNKS_PARALLEL = 8
AUDIO_TOKENS_PER_SEC = 32
MAX_TOTAL_CHARS = 40000
MAX_CHUNKS = 64


def is_playlist_only_url(raw: str) -> bool:
    if not raw or not isinstance(raw, str):
        return False
    try:
        parsed = urlparse(raw.strip() if raw.strip().lower().startswith(("http://", "https://")) else "https://" + raw.strip())
    except ValueError:
        return False
    host = re.sub(r"^(www|m|music)\.", "", (parsed.hostname or "").lower())
    return host in ("youtube.com", "youtube-nocookie.com") and parsed.path.startswith("/playlist") and bool(parse_qs(parsed.query).get("list"))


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


def group_segments_to_chunks(segments: list[dict], max_chunk_chars: int = 680) -> tuple[list[dict], bool]:
    """Merge short caption segments into clean MM:SS study chunks. Returns (chunks, truncated)."""
    out: list[dict] = []
    cur_start: float | None = None
    cur_parts: list[str] = []
    cur_len = 0
    total = 0
    truncated = False

    for seg in sorted(segments, key=lambda x: x.get("start", 0)):
        txt = re.sub(r"\[[^\]]*\]", " ", str(seg.get("text", "")))
        txt = re.sub(r"<[^>]+>", " ", txt)
        txt = re.sub(r"\s+", " ", txt).strip()
        if not txt:
            continue
        start = max(0.0, float(seg.get("start", 0)))
        if total >= MAX_TOTAL_CHARS or len(out) >= MAX_CHUNKS:
            truncated = True
            break
        if cur_start is None:
            cur_start, cur_parts, cur_len = start, [txt], len(txt)
        elif cur_len + len(txt) + 1 <= max_chunk_chars and (start - cur_start) < 95:
            # Skip exact consecutive rolling caption duplicate
            if cur_parts[-1] != txt:
                cur_parts.append(txt)
                cur_len += len(txt) + 1
        else:
            joined = " ".join(cur_parts)
            out.append({"ref": format_mmss(cur_start), "startSec": int(cur_start), "text": joined})
            total += len(joined)
            cur_start, cur_parts, cur_len = start, [txt], len(txt)

    if cur_start is not None and cur_parts:
        if len(out) < MAX_CHUNKS and total < MAX_TOTAL_CHARS:
            joined = " ".join(cur_parts)
            out.append({"ref": format_mmss(cur_start), "startSec": int(cur_start), "text": joined})
        else:
            truncated = True
    return out, truncated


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


def _try_ytdlp_sync(video_id: str) -> tuple[str | None, list[dict] | None]:
    """Tier 1c: yt-dlp subtitle-only fallback (no video download, no API key)."""
    uri = f"https://www.youtube.com/watch?v={video_id}"
    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            proc = subprocess.run(
                [
                    "yt-dlp",
                    "--no-playlist",
                    "--skip-download",
                    "--write-auto-subs",
                    "--write-subs",
                    "--sub-langs",
                    "en.*,hi.*,ta.*,te.*,kn.*,ml.*,mr.*,bn.*,gu.*,pa.*,or.*",
                    "--sub-format",
                    "json3/vtt",
                    "--socket-timeout",
                    "15",
                    "--print-json",
                    "-o",
                    f"{tmpdir}/sub.%(ext)s",
                    uri,
                ],
                capture_output=True,
                text=True,
                timeout=35,
            )
            title = None
            if proc.stdout.strip():
                try:
                    meta = json.loads(proc.stdout.strip().splitlines()[-1])
                    title = meta.get("title")
                except Exception:
                    pass
            # Look for downloaded json3 subtitle files
            for sub_path in sorted(Path(tmpdir).glob("*.json3")):
                try:
                    cap_json = json.loads(sub_path.read_text(encoding="utf-8", errors="ignore"))
                    segs = []
                    for ev in cap_json.get("events") or []:
                        raw = "".join(s.get("utf8", "") for s in (ev.get("segs") or [])).strip()
                        if raw:
                            segs.append({"start": float(ev.get("tStartMs", 0)) / 1000.0, "text": raw})
                    if segs:
                        return title, segs
                except Exception:
                    pass
            # Fallback: VTT cues
            for sub_path in sorted(Path(tmpdir).glob("*.vtt")):
                txt = sub_path.read_text(encoding="utf-8", errors="ignore")
                segs = []
                cur_start = None
                for line in txt.splitlines():
                    m = re.match(r"^(?:(\d{1,2}):)?(\d{2}):(\d{2})\.\d+\s*-->", line.strip())
                    if m:
                        cur_start = int(m.group(1) or 0) * 3600 + int(m.group(2)) * 60 + int(m.group(3))
                    elif cur_start is not None and line.strip() and not line.strip().startswith("WEBVTT"):
                        clean = re.sub(r"<[^>]+>", "", line).strip()
                        if clean:
                            segs.append({"start": float(cur_start), "text": clean})
                        cur_start = None
                if segs:
                    return title, segs
            return title, None
    except Exception:
        return None, None


def _try_transcript_api_sync(video_id: str) -> list[dict] | None:
    if YouTubeTranscriptApi is None:
        return None
    try:
        # Support both youtube-transcript-api v1.x instance API and legacy static API
        api = YouTubeTranscriptApi()
        if hasattr(api, "list"):
            tlist = api.list(video_id)
            try:
                transcript = tlist.find_transcript(list(PREFERRED_LANGS))
            except Exception:
                transcript = next(iter(tlist), None)
            if transcript is None:
                return None
            rows = transcript.fetch()
            out = []
            for row in rows:
                start = getattr(row, "start", None)
                text = getattr(row, "text", None)
                if start is None and isinstance(row, dict):
                    start = row.get("start", 0)
                    text = row.get("text", "")
                if text and str(text).strip():
                    out.append({"start": float(start or 0), "text": str(text).strip()})
            return out or None
        rows = YouTubeTranscriptApi.get_transcript(video_id, languages=list(PREFERRED_LANGS))
        return [{"start": float(r.get("start", 0)), "text": str(r.get("text", "")).strip()} for r in rows if r.get("text")] or None
    except Exception:
        return None


def _parse_xml_captions(xml_text: str) -> list[dict]:
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    out = []
    for elem in root.iter():
        if elem.tag.endswith(("text", "p")):
            txt = "".join(elem.itertext()).strip()
            if not txt:
                continue
            start = elem.attrib.get("start") or elem.attrib.get("t")
            if start is None:
                continue
            try:
                sec = float(start) / (1000.0 if elem.tag.endswith("p") else 1.0)
                out.append({"start": sec, "text": txt})
            except ValueError:
                pass
    return out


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
    details = data.get("videoDetails") or {}
    title = details.get("title")
    if details.get("isLiveContent") and details.get("isLive"):
        return title, None, "live_stream"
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
    if cap_res.status_code == 200:
        try:
            cap_json = cap_res.json()
            events = cap_json.get("events") or []
            segments = []
            for ev in events:
                segs = ev.get("segs")
                if not segs:
                    continue
                text = "".join(s.get("utf8", "") for s in segs).strip()
                if text:
                    segments.append({"start": float(ev.get("tStartMs", 0)) / 1000.0, "text": text})
            if segments:
                return title, segments, "ok"
        except Exception:
            pass
    # Fallback: XML / SRV1 format
    xml_res = await client.get(base_url, headers={"User-Agent": ANDROID_UA}, timeout=20)
    if xml_res.status_code == 200 and xml_res.text.strip():
        segs = _parse_xml_captions(xml_res.text)
        if segs:
            return title, segs, "ok"
    return title, None, "caption_parse_failed"


class _GeminiRetryLater(Exception):
    def __init__(self, wait: float, why: str):
        super().__init__(why)
        self.wait = wait


async def _gemini_request(client: httpx.AsyncClient, key: str, model: str, action: str, body: dict) -> dict:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:{action}"
    try:
        r = await client.post(url, headers={"x-goog-api-key": key, "Content-Type": "application/json"}, json=body, timeout=65)
    except Exception as exc:
        raise _GeminiRetryLater(1.5, str(exc))
    if r.status_code == 200:
        return r.json()
    if r.status_code in (429, 500, 502, 503):
        m = re.search(r'"retryDelay":\s*"([\d.]+)s"', r.text or "")
        delay = float(m.group(1)) if m else 2.0
        raise _GeminiRetryLater(delay, f"gemini_{r.status_code}")
    raise RuntimeError(f"gemini_{r.status_code}")


async def _try_with_backoff(fn):
    """2-pass retry alternating between GEMINI_MODELS with retryDelay wait."""
    wait = 0.0
    schedule = (GEMINI_MODELS[0], GEMINI_MODELS[1], GEMINI_MODELS[0], GEMINI_MODELS[1])
    for idx, model in enumerate(schedule):
        if idx == 2:
            await asyncio.sleep(min(20.0, wait + 1.0))
        try:
            return await fn(model)
        except _GeminiRetryLater as exc:
            wait = max(wait, exc.wait)
    raise RuntimeError("gemini_unavailable")


async def _try_gemini_fallback(client: httpx.AsyncClient, video_id: str, gemini_key: str) -> tuple[str | None, list[dict], int | None]:
    uri = f"https://www.youtube.com/watch?v={video_id}"
    title = await _fetch_oembed_title(client, video_id)
    tok_data = await _try_with_backoff(
        lambda m: _gemini_request(
            client, gemini_key, m, "countTokens",
            {"contents": [{"parts": [{"fileData": {"fileUri": uri}}]}]},
        )
    )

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
        try:
            data = await _try_with_backoff(lambda m: _gemini_request(client, gemini_key, m, "generateContent", payload))
        except RuntimeError:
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
            if t_sec is not None and txt and (start_s - 2) <= t_sec <= (end_s + 2):
                valid.append({"start": t_sec, "text": txt})
        return valid

    results = await asyncio.gather(*(transcribe_chunk(a, b) for a, b in ranges))
    flat = [s for batch in results for s in batch]
    return title, flat, duration


async def ingest_youtube(url_or_id: str, gemini_key: str | None = None) -> dict:
    """Ingest a YouTube video into timestamped MM:SS chunks with multi-tier fallbacks."""
    if is_playlist_only_url(url_or_id):
        return {
            "ok": False,
            "code": "PLAYLIST_DETECTED",
            "reason": "Paste a single video link instead of a playlist URL.",
        }
    video_id = extract_youtube_id(url_or_id)
    if not video_id:
        return {"ok": False, "code": "INVALID_URL", "reason": "Provide a valid public YouTube URL."}

    async with httpx.AsyncClient(timeout=30) as client:
        # Tier 1a: optional youtube-transcript-api (no API key required)
        tapi_segs = await asyncio.to_thread(_try_transcript_api_sync, video_id)
        if tapi_segs:
            chunks, truncated = group_segments_to_chunks(tapi_segs)
            if chunks:
                title = await _fetch_oembed_title(client, video_id)
                return {
                    "ok": True,
                    "videoId": video_id,
                    "title": title or f"YouTube {video_id}",
                    "method": "YouTube transcript API",
                    "truncated": truncated,
                    "chunks": chunks,
                }

        # Tier 1b: direct YouTube ANDROID player endpoint (json3 + XML fallback)
        title, segments, tag = await _try_public_captions(client, video_id)
        if segments:
            chunks, truncated = group_segments_to_chunks(segments)
            if chunks:
                return {
                    "ok": True,
                    "videoId": video_id,
                    "title": title or f"YouTube {video_id}",
                    "method": "YouTube captions",
                    "truncated": truncated,
                    "chunks": chunks,
                }

        # Tier 1c: yt-dlp subtitle-only fallback (no video download, no API key)
        if tag not in ("live_stream", "unavailable"):
            yd_title, yd_segs = await asyncio.to_thread(_try_ytdlp_sync, video_id)
            if yd_segs:
                chunks, truncated = group_segments_to_chunks(yd_segs)
                if chunks:
                    return {
                        "ok": True,
                        "videoId": video_id,
                        "title": yd_title or title or f"YouTube {video_id}",
                        "method": "yt-dlp captions",
                        "truncated": truncated,
                        "chunks": chunks,
                    }

        if tag == "live_stream":
            return {
                "ok": False,
                "videoId": video_id,
                "title": title,
                "code": "LIVE_STREAM",
                "reason": "Live streams aren't supported yet. Wait until the recording finishes or paste a transcript.",
            }
        if tag == "unavailable":
            return {
                "ok": False,
                "videoId": video_id,
                "title": title,
                "code": "VIDEO_NEEDS_TRANSCRIPT",
                "reason": "This video is private, age-gated, or unavailable. Paste its transcript or upload an .srt file.",
            }

        # Tier 2: Gemini Lite audio transcription with 2-pass retryDelay backoff
        key = (gemini_key or os.environ.get("GEMINI_API_KEY", "")).strip()
        if key:
            try:
                g_title, g_segments, duration = await _try_gemini_fallback(client, video_id, key)
                chunks, truncated = group_segments_to_chunks(g_segments)
                if chunks:
                    return {
                        "ok": True,
                        "videoId": video_id,
                        "title": g_title or title or f"YouTube {video_id}",
                        "durationSec": duration,
                        "method": "Gemini Lite audio",
                        "truncated": truncated,
                        "chunks": chunks,
                    }
            except RuntimeError as exc:
                msg = str(exc)
                if msg == "too_long":
                    return {
                        "ok": False,
                        "videoId": video_id,
                        "title": title,
                        "code": "TOO_LONG",
                        "reason": "This video is longer than 2 hours. Paste the transcript or .srt file for instant study.",
                    }
                if msg == "no_audio":
                    return {
                        "ok": False,
                        "videoId": video_id,
                        "title": title,
                        "code": "NO_SPEECH",
                        "reason": "No speech track detected in this video. Paste notes or try a different lecture.",
                    }

        return {
            "ok": False,
            "videoId": video_id,
            "title": title,
            "code": "VIDEO_NEEDS_TRANSCRIPT",
            "reason": "Automatic captions are unavailable right now. Paste the transcript or upload an .srt/.vtt file to continue.",
        }
