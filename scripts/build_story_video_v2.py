"""Build flagship ~60s animated Story Videos for Sarvam PanelCoach (English & Hindi).

Uses real Sarvam Bulbul v4 Flash multi-speaker voices (cached in .local/story_v2_audio/)
and renders an authentic animated split-stage PanelCoach UI via Playwright + ffmpeg.

Usage:
    python scripts/build_story_video_v2.py --lang en
    python scripts/build_story_video_v2.py --lang hi
"""
import argparse
import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import httpx
from dotenv import load_dotenv
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
if sys.platform == "win32":
    try:
        import truststore
        truststore.inject_into_ssl()
    except Exception:
        pass

CACHE = ROOT / ".local" / "story_v2_audio"
CACHE.mkdir(parents=True, exist_ok=True)
PUBLIC = ROOT / "frontend" / "public"
W, H = 1280, 720
FPS = 24

# 8-beat multi-speaker scripts (exact English master + natural Hindi dub)
SCRIPTS = {
    "en": [
        {
            "beat": 0, "speaker": "priya", "badge": "Priya", "tone": "priya",
            "lang": "en-IN", "voice": "simran_en_customer",
            "headline": "Most prep tools only score you.",
            "text": "I practised alone for weeks, and never knew what I actually missed.",
            "subtitle": "“I practised alone for weeks, and never knew what I actually missed.”",
            "expr": "worried",
        },
        {
            "beat": 1, "speaker": "ananya", "badge": "Ananya · Lead", "tone": "lead",
            "lang": "en-IN", "voice": "ishita_en_customer",
            "headline": "One real panel. Three roles.",
            "text": "The primary database fails right after a customer pays. How do you know their order is safe?",
            "subtitle": "“The primary database fails right after a customer pays. How do you know their order is safe?”",
            "expr": "listen",
        },
        {
            "beat": 1, "speaker": "priya", "badge": "Priya", "tone": "priya",
            "lang": "en-IN", "voice": "simran_en_customer",
            "headline": "One real panel. Three roles.",
            "text": "I would just switch to the backup database right away.",
            "subtitle": "“I’d just switch to the backup database right away.”",
            "expr": "speaking",
        },
        {
            "beat": 2, "speaker": "vikram", "badge": "Vikram · Specialist", "tone": "specialist",
            "lang": "ta-IN", "voice": "gokul_ta_narration",
            "reuse_file": PUBLIC / "tour-audio" / "ta.mp3",
            "headline": "Prism catches the missing check.",
            "text": "",
            "subtitle": "Tamil follow-up: “When replication lag rises during failover, how do you verify no orders are lost?”",
            "expr": "surprised",
        },
        {
            "beat": 3, "speaker": "tutor", "badge": "Sarvam Tutor", "tone": "tutor",
            "lang": "en-IN", "voice": "kalpit_en_edtech",
            "headline": "Say “draw it” in your language.",
            "text": "An online backup can still drop the last order. Always verify replication lag and reconcile order IDs first.",
            "subtitle": "“An online backup can still drop the last order. Verify lag and reconcile order IDs first.”",
            "expr": "thinking",
        },
        {
            "beat": 4, "speaker": "priya", "badge": "Priya", "tone": "priya",
            "lang": "en-IN", "voice": "simran_en_customer",
            "headline": "Cleaner speech. Zero lost terms.",
            "text": "Even my rough voice notes keep Postgres and two hundred milliseconds completely intact.",
            "subtitle": "“Even my rough voice notes keep Postgres and 200ms completely intact.”",
            "expr": "speaking",
        },
        {
            "beat": 5, "speaker": "priya", "badge": "Priya · Retry", "tone": "tutor",
            "lang": "en-IN", "voice": "simran_en_customer",
            "headline": "New scenario. Proves you learned it.",
            "text": "Fence the old primary because stale lag drops writes, and run a canary query so zero seats are lost.",
            "subtitle": "“Fence the old primary because stale lag drops writes, and run a canary query so zero seats are lost.”",
            "expr": "happy",
        },
        {
            "beat": 6, "speaker": "tutor", "badge": "PanelCoach", "tone": "lead",
            "lang": "en-IN", "voice": "kalpit_en_edtech",
            "headline": "33% → 100%. Evidence, not guesses.",
            "text": "Proof you transferred the skill — in English or twenty-two Indian languages.",
            "subtitle": "Proof you transferred the skill — in English or 22 Indian languages.",
            "expr": "happy",
        },
        {
            "beat": 7, "speaker": "tutor", "badge": "PanelCoach", "tone": "lead",
            "lang": "en-IN", "voice": "kalpit_en_edtech",
            "headline": "Try it now. Zero login.",
            "text": "Sarvam PanelCoach. The interview that teaches you what you couldn't answer.",
            "subtitle": "Sarvam PanelCoach — The interview that teaches you what you couldn’t answer.",
            "expr": "happy",
        },
    ],
    "hi": [
        {
            "beat": 0, "speaker": "priya", "badge": "प्रिया (Priya)", "tone": "priya",
            "lang": "hi-IN", "voice": "kavya_hi_conversational",
            "headline": "ज़्यादातर ऐप्स सिर्फ़ स्कोर देते हैं।",
            "text": "मैंने हफ़्तों अकेले अभ्यास किया, पर कभी समझ नहीं आया कि मेरी कमी कहाँ थी।",
            "subtitle": "“मैंने हफ़्तों अकेले अभ्यास किया, पर कभी समझ नहीं आया कि कमी कहाँ थी।”",
            "expr": "worried",
        },
        {
            "beat": 1, "speaker": "ananya", "badge": "अनन्या · Lead", "tone": "lead",
            "lang": "hi-IN", "voice": "simran_en_customer",
            "headline": "एक असली पैनल। तीन भूमिकाएँ।",
            "text": "पेमेंट के ठीक बाद प्राइमरी डेटाबेस बंद हो जाए, तो आप कैसे पक्का करेंगी कि ऑर्डर सुरक्षित है?",
            "subtitle": "“पेमेंट के बाद डेटाबेस बंद हो जाए, तो कैसे पक्का करेंगी कि ऑर्डर सुरक्षित है?”",
            "expr": "listen",
        },
        {
            "beat": 1, "speaker": "priya", "badge": "प्रिया (Priya)", "tone": "priya",
            "lang": "hi-IN", "voice": "kavya_hi_conversational",
            "headline": "एक असली पैनल। तीन भूमिकाएँ।",
            "text": "मैं तुरंत बैकअप डेटाबेस पर स्विच कर दूँगी।",
            "subtitle": "“मैं तुरंत बैकअप डेटाबेस पर स्विच कर दूँगी।”",
            "expr": "speaking",
        },
        {
            "beat": 2, "speaker": "vikram", "badge": "विक्रम · Specialist", "tone": "specialist",
            "lang": "hi-IN", "voice": "amit_hi_conversational",
            "headline": "Prism छूटी हुई जाँच पकड़ता है।",
            "text": "एक सवाल पूछूँगा। फ़ेलओवर में अगर रेप्लिकेशन लैग बढ़ जाए, तो आप कैसे जाँचेंगी कि कोई ऑर्डर गुम न हो?",
            "subtitle": "“फ़ेलओवर में रेप्लिकेशन लैग बढ़ जाए, तो कैसे जाँचेंगी कि कोई ऑर्डर गुम न हो?”",
            "expr": "surprised",
        },
        {
            "beat": 3, "speaker": "tutor", "badge": "Sarvam Tutor", "tone": "tutor",
            "lang": "hi-IN", "voice": "amit_hi_conversational",
            "headline": "अपनी भाषा में “draw it” कहें।",
            "text": "सिर्फ़ ऑनलाइन बैकअप काफ़ी नहीं है। पहले लैग और ऑर्डर आईडी का मिलान करें।",
            "subtitle": "“ऑनलाइन बैकअप में भी आख़िरी ऑर्डर छूट सकता है। पहले लैग और ऑर्डर आईडी मिलाएँ।”",
            "expr": "thinking",
        },
        {
            "beat": 4, "speaker": "priya", "badge": "प्रिया (Priya)", "tone": "priya",
            "lang": "hi-IN", "voice": "kavya_hi_conversational",
            "headline": "साफ़ डिक्टेशन। सटीक शब्द।",
            "text": "मेरे बोलने के नोट्स में भी Postgres और दो सौ मिलीसेकंड बिल्कुल सटीक रहते हैं।",
            "subtitle": "“मेरे बोलने के नोट्स में भी Postgres और 200ms बिल्कुल सटीक रहते हैं।”",
            "expr": "speaking",
        },
        {
            "beat": 5, "speaker": "priya", "badge": "प्रिया · Retry", "tone": "tutor",
            "lang": "hi-IN", "voice": "kavya_hi_conversational",
            "headline": "नया सवाल। पक्की समझ।",
            "text": "पुराने प्राइमरी को लॉक करूँगी क्योंकि पुराने लैग में राइट्स छूट जाते हैं, और कैनरी क्वेरी से जाँच करूँगी।",
            "subtitle": "“पुराने प्राइमरी को लॉक करूँगी क्योंकि लैग में राइट्स छूटते हैं, और कैनरी क्वेरी से जाँचूँगी।”",
            "expr": "happy",
        },
        {
            "beat": 6, "speaker": "tutor", "badge": "PanelCoach", "tone": "lead",
            "lang": "hi-IN", "voice": "amit_hi_conversational",
            "headline": "33% → 100%. सबूत के साथ।",
            "text": "अंग्रेज़ी या बाईस भारतीय भाषाओं में आपकी तरक़्क़ी का पक्का प्रमाण।",
            "subtitle": "अंग्रेज़ी या 22 भारतीय भाषाओं में आपकी तरक़्क़ी का पक्का प्रमाण।",
            "expr": "happy",
        },
        {
            "beat": 7, "speaker": "tutor", "badge": "PanelCoach", "tone": "lead",
            "lang": "hi-IN", "voice": "amit_hi_conversational",
            "headline": "अभी आज़माएँ। बिना लॉगिन।",
            "text": "Sarvam PanelCoach. वह इंटरव्यू, जो आपको वही सिखाता है जिसका जवाब आप नहीं दे पाए।",
            "subtitle": "Sarvam PanelCoach — वह इंटरव्यू जो सिखाए क्या छूटा था।",
            "expr": "happy",
        },
    ],
}


def portrait_uri(pid: str, cx: int, cy: int) -> str:
    img = Image.open(ROOT / "frontend" / "portraits.jpg")
    scale = img.width / 560.0
    left = int((cx - 16) * scale)
    top = int((cy - 16) * scale)
    side = int(32 * scale)
    crop = img.crop((left, top, left + side, top + side)).resize((180, 180), Image.Resampling.LANCZOS)
    from io import BytesIO
    buf = BytesIO()
    crop.save(buf, format="JPEG", quality=92)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def tts_line(text: str, lang: str, voice: str, api_key: str) -> Path:
    key = hashlib.sha256(f"bulbul:v4-flash|{lang}|{voice}|{text}".encode()).hexdigest()[:16]
    dest = CACHE / f"{key}.wav"
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    r = httpx.post(
        "https://api.sarvam.ai/text-to-speech",
        headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
        json={
            "model": "bulbul:v4-flash",
            "speaker": voice,
            "target_language_code": lang,
            "text": text,
        },
        timeout=45,
    )
    if r.status_code != 200:
        raise RuntimeError(f"TTS {r.status_code} ({lang}/{voice}): {r.text[:240]}")
    audio_b64 = r.json()["audios"][0]
    dest.write_bytes(base64.b64decode(audio_b64))
    return dest


def media_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def build_audio_track(lines, api_key: str, work_dir: Path):
    """Synthesize every line, measure duration, return (timeline, master_wav_path, total_sec)."""
    timeline = []
    t = 0.25
    inputs = []
    filters = []
    for idx, line in enumerate(lines):
        if line.get("reuse_file") and Path(line["reuse_file"]).exists():
            src = Path(line["reuse_file"])
        else:
            src = tts_line(line["text"], line["lang"], line["voice"], api_key)
        dur = media_duration(src)
        # Keep Tamil specialist clip crisp (~8.5s max feels natural without dragging)
        start = round(t, 3)
        end = round(t + dur, 3)
        timeline.append({**line, "start": start, "end": end, "dur": round(dur, 3), "src": str(src)})
        inputs += ["-i", str(src)]
        delay_ms = int(round(start * 1000))
        filters.append(f"[{idx}:a]aresample=48000,pan=mono|c0=c0,adelay={delay_ms}|{delay_ms}[a{idx}]")
        t = end + (0.34 if line["beat"] != lines[min(idx + 1, len(lines) - 1)]["beat"] else 0.22)
    total = round(t + 0.55, 2)
    mix_inputs = "".join(f"[a{i}]" for i in range(len(lines)))
    fc = ";".join(filters) + f";{mix_inputs}amix=inputs={len(lines)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad=whole_dur={total}[out]"
    master = work_dir / "master.m4a"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", "[out]", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-t", str(total), str(master)],
        check=True,
    )
    return timeline, master, total


HTML_TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 1280px; height: 720px; overflow: hidden; background: #0a131c; color: #f1f5f9; font-family: "Inter", "Segoe UI", system-ui, sans-serif; }
  .canvas {
    position: relative; width: 1280px; height: 720px; display: flex; flex-direction: column;
    background: radial-gradient(ellipse at 76% 18%, rgba(20,184,166,0.20), transparent 52%),
                radial-gradient(ellipse at 18% 82%, rgba(16,185,129,0.12), transparent 50%), #0b141e;
    transition: background 0.5s ease;
  }
  .canvas[data-tone="specialist"] {
    background: radial-gradient(ellipse at 76% 20%, rgba(245,158,11,0.24), transparent 52%),
                radial-gradient(ellipse at 18% 82%, rgba(20,184,166,0.12), transparent 50%), #0d131a;
  }
  .canvas[data-tone="tutor"] {
    background: radial-gradient(ellipse at 76% 22%, rgba(16,185,129,0.24), transparent 52%),
                radial-gradient(ellipse at 18% 82%, rgba(20,184,166,0.12), transparent 50%), #091614;
  }
  /* Top Header */
  .topbar { height: 76px; padding: 0 38px; display: flex; align-items: center; justify-content: space-between; }
  .headline { font-size: 28px; font-weight: 800; letter-spacing: -0.03em; color: #ffffff; }
  .brandPill { display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-radius: 999px; background: rgba(15,27,38,0.85); border: 1px solid rgba(94,234,212,0.28); font-size: 13px; font-weight: 700; color: #5eead4; letter-spacing: 0.04em; }
  .brandDot { width: 10px; height: 10px; border-radius: 50%; background: #2dd4bf; box-shadow: 0 0 12px #2dd4bf; }
  .progressRail { position: absolute; top: 0; left: 0; right: 0; height: 4px; background: rgba(148,163,184,0.14); }
  .progressFill { height: 100%; width: 0%; background: linear-gradient(90deg, #14b8a6, #5eead4); }
  .canvas[data-tone="specialist"] .progressFill { background: linear-gradient(90deg, #f59e0b, #fcd34d); }
  .canvas[data-tone="tutor"] .progressFill { background: linear-gradient(90deg, #10b981, #6ee7b7); }

  /* Split Stage */
  .stage { flex: 1; display: grid; grid-template-columns: 380px minmax(0, 1fr); gap: 28px; padding: 0 38px 20px; align-items: center; min-height: 0; }

  /* Left Learner Stage */
  .learnerCard {
    background: rgba(16, 29, 41, 0.92); border: 1px solid rgba(148,163,184,0.22); border-radius: 22px;
    padding: 24px 22px; display: flex; flex-direction: column; align-items: center; text-align: center;
    box-shadow: 0 22px 54px rgba(2,6,14,0.55); height: 492px; justify-content: space-between;
  }
  .avatarWrap { position: relative; width: 138px; height: 138px; border-radius: 50%; display: grid; place-items: center; background: linear-gradient(145deg, #134e4a, #0f172a); border: 3px solid #2dd4bf; }
  .canvas[data-tone="specialist"] .avatarWrap { border-color: #f59e0b; }
  .canvas[data-tone="tutor"] .avatarWrap { border-color: #10b981; }
  .avatarRing { position: absolute; inset: -10px; border-radius: 50%; border: 2px solid #2dd4bf; opacity: 0.35; }
  .canvas[data-tone="specialist"] .avatarRing { border-color: #f59e0b; }
  .canvas[data-tone="tutor"] .avatarRing { border-color: #10b981; }
  .learnerName { font-size: 20px; font-weight: 700; margin-top: 8px; }
  .learnerState { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(20,184,166,0.16); color: #5eead4; margin-top: 6px; }
  .learnerState.warn { background: rgba(245,158,11,0.18); color: #fcd34d; }
  .learnerState.ok { background: rgba(16,185,129,0.2); color: #6ee7b7; }
  .wave { display: flex; align-items: center; justify-content: center; gap: 4px; height: 32px; margin: 4px 0; }
  .wave i { display: block; width: 5px; border-radius: 999px; background: #2dd4bf; height: 8px; }
  .canvas[data-tone="specialist"] .wave i { background: #f59e0b; }
  .canvas[data-tone="tutor"] .wave i { background: #10b981; }
  .answerBox {
    width: 100%; background: #0b1622; border: 1px solid #284054; border-radius: 14px;
    padding: 14px; text-align: left; font-size: 14.5px; line-height: 1.5; color: #e2e8f0; min-height: 122px;
  }
  .answerBox small { display: block; font-size: 10.5px; letter-spacing: 0.08em; font-weight: 700; color: #7dd3fc; margin-bottom: 6px; text-transform: uppercase; }
  .hlAmber { background: rgba(245,158,11,0.24); color: #fde68a; padding: 1px 4px; border-radius: 4px; border-bottom: 2px solid #f59e0b; }
  .hlGreen { background: rgba(16,185,129,0.22); color: #a7f3d0; padding: 1px 4px; border-radius: 4px; border-bottom: 2px solid #10b981; }
  .hlStrike { text-decoration: line-through; color: #f87171; opacity: 0.65; }

  /* Right Authentic App Window */
  .appWindow {
    background: #101e2c; border: 1.5px solid #2a4256; border-radius: 22px; height: 492px;
    box-shadow: 0 28px 68px rgba(0,0,0,0.62); overflow: hidden; display: flex; flex-direction: column;
  }
  .canvas[data-tone="specialist"] .appWindow { border-color: #f59e0b; box-shadow: 0 0 0 1px rgba(245,158,11,0.35), 0 28px 68px rgba(245,158,11,0.16); }
  .canvas[data-tone="tutor"] .appWindow { border-color: #10b981; box-shadow: 0 0 0 1px rgba(16,185,129,0.3), 0 28px 68px rgba(16,185,129,0.16); }
  .winChrome { height: 40px; background: #0c1722; border-bottom: 1px solid #1e3345; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #94a3b8; }
  .winDots { display: flex; gap: 6px; }
  .winDots i { width: 10px; height: 10px; border-radius: 50%; background: #334155; }
  .winDots i:nth-child(1) { background: #ef4444; }
  .winDots i:nth-child(2) { background: #f59e0b; }
  .winDots i:nth-child(3) { background: #10b981; }
  .winBody { flex: 1; padding: 22px 26px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }

  .facesRow { display: flex; justify-content: space-around; align-items: center; gap: 16px; }
  .pCard { flex: 1; background: #142636; border: 1.5px solid #263e52; border-radius: 16px; padding: 16px 12px; text-align: center; position: relative; }
  .pCard.active { border-color: #2dd4bf; background: #123338; box-shadow: 0 0 24px rgba(45,212,191,0.22); }
  .pCard.intervene { border-color: #f59e0b; background: #2c2010; box-shadow: 0 0 28px rgba(245,158,11,0.28); }
  .pCard img { width: 78px; height: 78px; border-radius: 50%; object-fit: cover; border: 2px solid rgba(255,255,255,0.2); }
  .pCard b { display: block; font-size: 15px; margin-top: 8px; }
  .pCard small { display: block; font-size: 11.5px; color: #94a3b8; margin-top: 2px; }
  .handBadge { position: absolute; top: -11px; right: 10px; background: #f59e0b; color: #111827; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }

  .panelBox { background: #0c1722; border: 1px solid #274054; border-radius: 14px; padding: 16px 18px; }
  .prismCard { background: rgba(245,158,11,0.12); border: 1.5px solid #f59e0b; border-radius: 14px; padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .scoreBig { font-size: 56px; font-weight: 800; color: #6ee7b7; letter-spacing: -0.04em; line-height: 1; }
  .pillRow { display: flex; flex-wrap: wrap; gap: 8px; }
  .pill { padding: 6px 12px; border-radius: 999px; font-size: 12.5px; font-weight: 600; background: #142636; border: 1px solid #2c465c; color: #cbd5e1; }
  .pill.teal { background: rgba(20,184,166,0.18); border-color: #2dd4bf; color: #99f6e4; }
  .pill.amber { background: rgba(245,158,11,0.18); border-color: #f59e0b; color: #fde68a; }
  .pill.ok { background: rgba(16,185,129,0.18); border-color: #10b981; color: #a7f3d0; }

  /* Bottom Subtitle Strip */
  .subBar {
    height: 82px; background: #070d14; border-top: 1px solid rgba(148,163,184,0.16);
    padding: 0 38px; display: flex; align-items: center; gap: 16px;
  }
  .spkPill {
    flex-shrink: 0; padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 800;
    background: #1e293b; color: #f8fafc; border: 1px solid #475569;
  }
  .spkPill.priya { background: #134e4a; color: #99f6e4; border-color: #2dd4bf; }
  .spkPill.lead { background: #0f3d44; color: #5eead4; border-color: #14b8a6; }
  .spkPill.specialist { background: #78350f; color: #fde68a; border-color: #f59e0b; }
  .spkPill.tutor { background: #064e3b; color: #a7f3d0; border-color: #10b981; }
  .subText { font-size: 20px; font-weight: 500; color: #f8fafc; line-height: 1.3; }
</style>
</head>
<body>
<div class="canvas" id="root" data-tone="lead">
  <div class="progressRail"><div class="progressFill" id="prog"></div></div>
  <div class="topbar">
    <div class="headline" id="headline">Most prep tools only score you.</div>
    <div class="brandPill"><span class="brandDot"></span>SARVAM PANELCOACH · LIVE LOOP</div>
  </div>
  <div class="stage">
    <div class="learnerCard">
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div class="avatarWrap" id="avatarWrap">
          <div class="avatarRing" id="avatarRing"></div>
          <svg id="priyaFace" width="118" height="118" viewBox="0 0 120 120"></svg>
        </div>
        <div class="learnerName">Priya · Backend Candidate</div>
        <div class="learnerState" id="learnerState">Practising solo</div>
      </div>
      <div class="wave" id="wave">${"<i></i>"*12}</div>
      <div class="answerBox" id="answerBox">
        <small>Live Transcript</small>
        <div id="answerText">Waiting for panel question…</div>
      </div>
    </div>
    <div class="appWindow">
      <div class="winChrome">
        <div class="winDots"><i></i><i></i><i></i></div>
        <span id="winTitle">sarvam-panelcoach.pages.dev</span>
        <span id="winBadge" class="pill teal" style="padding:2px 9px;font-size:11px;">Live Panel</span>
      </div>
      <div class="winBody" id="winBody"></div>
    </div>
  </div>
  <div class="subBar">
    <span class="spkPill priya" id="spkPill">Priya</span>
    <span class="subText" id="subText"></span>
  </div>
</div>

<script>
const P0 = "__P0__", P1 = "__P1__", P3 = "__P3__";
const TIMELINE = __TIMELINE__;
const TOTAL = __TOTAL__;

function drawPriya(expr, mouthOpen) {
  const mouth = expr === "happy"
    ? `<path d="M44 76 Q60 ${89 + mouthOpen*4} 76 76" stroke="#1e293b" stroke-width="3.6" fill="none" stroke-linecap="round"/>`
    : expr === "surprised"
    ? `<ellipse cx="60" cy="79" rx="7" ry="${7 + mouthOpen*3}" fill="#7f1d1d"/>`
    : expr === "worried" || expr === "thinking"
    ? `<path d="M46 80 Q60 ${74 - mouthOpen*2} 74 80" stroke="#1e293b" stroke-width="3.2" fill="none" stroke-linecap="round"/>`
    : `<rect x="49" y="${75 - mouthOpen*2}" width="22" height="${5 + mouthOpen*9}" rx="5" fill="#7f1d1d"/>`;
  const brow = expr === "worried" || expr === "surprised"
    ? `<path d="M39 46 Q46 41 53 46" stroke="#1e293b" stroke-width="3" fill="none"/><path d="M67 46 Q74 41 81 46" stroke="#1e293b" stroke-width="3" fill="none"/>`
    : `<path d="M39 48 Q46 44 53 47" stroke="#1e293b" stroke-width="3" fill="none"/><path d="M67 47 Q74 44 81 48" stroke="#1e293b" stroke-width="3" fill="none"/>`;
  return `
    <circle cx="60" cy="60" r="56" fill="#e2e8f0"/>
    <path d="M22 108 C22 86 98 86 98 108" fill="#0f766e"/>
    <path d="M26 52 C26 20 94 20 94 52 C94 74 88 86 80 86 L40 86 C32 86 26 74 26 52 Z" fill="#1e1b2e"/>
    <circle cx="60" cy="60" r="28" fill="#f1c29b"/>
    <path d="M34 50 C38 30 82 30 86 50 C76 41 44 41 34 50 Z" fill="#1e1b2e"/>
    ${brow}
    <circle cx="47" cy="57" r="3.4" fill="#1e293b"/>
    <circle cx="73" cy="57" r="3.4" fill="#1e293b"/>
    <circle cx="60" cy="66" r="1.8" fill="#d99a74"/>
    <circle cx="60" cy="48" r="1.8" fill="#b91c1c"/>
    ${mouth}
  `;
}

function panelRow(mode) {
  return `<div class="facesRow">
    <div class="pCard ${mode==='lead'?'active':''}">
      <img src="${P0}" alt="Ananya"/>
      <b>Ananya Krishnan</b><small>Lead · en-IN</small>
    </div>
    <div class="pCard ${mode==='specialist'?'intervene':mode==='home'?'active':''}">
      ${mode==='specialist' ? '<span class="handBadge">✋ HAND RAISED</span>' : ''}
      <img src="${P1}" alt="Vikram"/>
      <b>Vikram Rao</b><small>Specialist · ${mode==='specialist'?'ta-IN / hi-IN':'Platform'}</small>
    </div>
    <div class="pCard">
      <img src="${P3}" alt="Arjun"/>
      <b>Arjun Mehta</b><small>Manager · Metrics</small>
    </div>
  </div>`;
}

function typewriter(str, p) {
  const n = Math.max(0, Math.floor(str.length * Math.min(1, Math.max(0, p))));
  return str.slice(0, n);
}

window.setFrame = function(t) {
  const root = document.getElementById("root");
  const prog = document.getElementById("prog");
  prog.style.width = ((t / TOTAL) * 100).toFixed(2) + "%";

  let active = TIMELINE[TIMELINE.length - 1];
  for (const item of TIMELINE) {
    if (t >= item.start - 0.15 && t <= item.end + 0.35) { active = item; break; }
  }
  const beat = active.beat;
  const speaking = t >= active.start && t <= active.end;
  const localP = Math.min(1, Math.max(0, (t - active.start) / Math.max(0.4, active.dur)));
  const pulse = speaking ? (0.45 + 0.55 * Math.abs(Math.sin(t * 14))) : 0.12;

  root.dataset.tone = beat === 2 ? "specialist" : (beat === 3 || beat === 5 || beat === 6) ? "tutor" : "lead";
  document.getElementById("headline").textContent = active.headline;
  document.getElementById("subText").textContent = active.subtitle;
  const pill = document.getElementById("spkPill");
  pill.className = "spkPill " + active.tone;
  pill.textContent = active.badge;

  // Learner expression + waveform
  document.getElementById("priyaFace").innerHTML = drawPriya(active.expr, active.speaker === "priya" && speaking ? pulse : 0);
  document.getElementById("avatarRing").style.transform = `scale(${(1 + pulse * 0.11).toFixed(3)})`;
  document.getElementById("avatarRing").style.opacity = speaking ? "0.7" : "0.2";
  const bars = document.querySelectorAll("#wave i");
  bars.forEach((b, i) => {
    const h = speaking ? (7 + Math.abs(Math.sin(t * 12 + i * 0.65)) * 22) : 6;
    b.style.height = h.toFixed(1) + "px";
  });

  const lState = document.getElementById("learnerState");
  const ans = document.getElementById("answerText");
  const winTitle = document.getElementById("winTitle");
  const winBadge = document.getElementById("winBadge");
  const body = document.getElementById("winBody");

  if (beat === 0) {
    lState.className = "learnerState"; lState.textContent = "Practising solo";
    ans.innerHTML = "Ready to practise Backend Engineering with a real 3-person panel.";
    winTitle.textContent = "sarvam-panelcoach.pages.dev";
    winBadge.className = "pill teal"; winBadge.textContent = "Zero Login";
    body.innerHTML = `
      ${panelRow("home")}
      <div class="panelBox" style="text-align:center;">
        <div style="font-size:12px;color:#5eead4;font-weight:700;letter-spacing:.08em;">THE INTERVIEW THAT TEACHES YOU</div>
        <div style="font-size:24px;font-weight:800;margin:8px 0 12px;">“Database failed after payment — how is the order safe?”</div>
        <div class="pillRow" style="justify-content:center;">
          <span class="pill teal">🎙 Speak (LiveKit)</span>
          <span class="pill">⌨ Type Answer (Zero Mic)</span>
          <span class="pill">11 Voice · 22 Langs</span>
        </div>
      </div>`;
  } else if (beat === 1) {
    lState.className = "learnerState"; lState.textContent = active.speaker === "priya" ? "Speaking · Saaras v4" : "Listening to Q1";
    const typed = active.speaker === "priya" ? typewriter("“I’d just switch to the backup database right away.”", localP * 1.15) : "Listening to Ananya’s question…";
    ans.innerHTML = typed;
    winTitle.textContent = "Live Panel · Turn 1 of 6";
    winBadge.className = "pill teal"; winBadge.textContent = "Lead · en-IN";
    body.innerHTML = `
      ${panelRow("lead")}
      <div class="panelBox">
        <div style="font-size:12px;color:#5eead4;font-weight:700;">SAARAS V4 · REAL-TIME TRANSCRIPT</div>
        <div style="font-size:17px;margin-top:8px;color:#f8fafc;">${typed}</div>
        <div class="pillRow" style="margin-top:12px;">
          <span class="pill teal">Adaptive Mode · Live Gate</span>
          <span class="pill">Prism listening silently…</span>
        </div>
      </div>`;
  } else if (beat === 2) {
    lState.className = "learnerState warn"; lState.textContent = "Gap detected!";
    ans.innerHTML = `“I’d just <span class="hlAmber">switch to the backup</span> database right away.”<div style="font-size:12px;color:#fcd34d;margin-top:6px;">⚠ Missing: replication lag &amp; order check</div>`;
    winTitle.textContent = "Live Panel · Specialist Intervention";
    winBadge.className = "pill amber"; winBadge.textContent = "Bulbul Voice Swap";
    body.innerHTML = `
      ${panelRow("specialist")}
      <div class="prismCard">
        <div>
          <div style="font-size:11.5px;font-weight:800;color:#fcd34d;letter-spacing:.08em;">✋ 70/30 PRISM HANDOFF APPROVED · Q3</div>
          <div style="font-size:15px;margin-top:4px;color:#fef3c7;">Supervisor <b>0.92</b> × 70% + Prism <b>0.86</b> × 30% = <b>0.902 ≥ 0.80</b></div>
        </div>
        <span class="pill amber" style="font-size:14px;font-weight:800;">0.902</span>
      </div>`;
  } else if (beat === 3) {
    lState.className = "learnerState ok"; lState.textContent = "Learning with Tutor";
    ans.innerHTML = `You said: <span class="hlAmber">switch to backup</span><div style="font-size:12px;color:#6ee7b7;margin-top:6px;">✓ Coach drew the 850ms lag gap</div>`;
    winTitle.textContent = "Live Voice Tutor · Interactive Whiteboard";
    winBadge.className = "pill ok"; winBadge.textContent = "Emerald Tutor";
    const glow = Math.min(1, localP * 1.4);
    body.innerHTML = `
      <div style="font-size:14px;color:#6ee7b7;font-weight:700;">INTERACTIVE SVG · DATABASE FAILOVER</div>
      <svg viewBox="0 0 656 212" style="width:100%;height:auto;background:#09131d;border:1px solid #1e3a38;border-radius:14px;padding:8px;">
        <defs><marker id="ma" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#f59e0b"/></marker>
        <marker id="mg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#10b981"/></marker></defs>
        <rect x="26" y="68" width="160" height="72" rx="12" fill="#2c1d0d" stroke="#f59e0b" stroke-width="2.5"/>
        <text x="106" y="99" fill="#fde68a" font-size="14" font-weight="700" text-anchor="middle">Primary DB</text>
        <text x="106" y="121" fill="#f59e0b" font-size="12" text-anchor="middle">OUTAGE ✕</text>
        <line x1="188" y1="104" x2="246" y2="104" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4" marker-end="url(#ma)"/>
        <text x="217" y="91" fill="#fcd34d" font-size="11" font-weight="700" text-anchor="middle">850ms lag</text>
        <rect x="248" y="68" width="164" height="72" rx="12" fill="#2c1d0d" stroke="#f59e0b" stroke-width="${(2+glow*2).toFixed(1)}"/>
        <text x="330" y="99" fill="#fde68a" font-size="14" font-weight="700" text-anchor="middle">Standby DB</text>
        <text x="330" y="121" fill="#fcd34d" font-size="12" text-anchor="middle">⚠ Un-replicated</text>
        <line x1="414" y1="104" x2="466" y2="104" stroke="#10b981" stroke-width="3" marker-end="url(#mg)"/>
        <rect x="468" y="68" width="166" height="72" rx="12" fill="#0d2b24" stroke="#10b981" stroke-width="${(2+glow*3).toFixed(1)}"/>
        <text x="551" y="99" fill="#a7f3d0" font-size="14" font-weight="700" text-anchor="middle">Verify Gate ✓</text>
        <text x="551" y="121" fill="#6ee7b7" font-size="12" text-anchor="middle">Lag &lt; 200ms + IDs</text>
      </svg>
      <div class="panelBox" style="border-color:#10b981;">
        <span style="color:#6ee7b7;font-weight:700;">Tutor tip:</span> Compare confirmed order IDs &amp; fence old primary before routing writes.
      </div>`;
  } else if (beat === 4) {
    lState.className = "learnerState"; lState.textContent = "Dictate v1 Active";
    ans.innerHTML = `<span class="hlStrike">um, basically</span> I added a <span class="hlGreen">Postgres</span> replica under <span class="hlGreen">200ms</span>.`;
    winTitle.textContent = "Skill Studio · Sarvam Dictate v1";
    winBadge.className = "pill teal"; winBadge.textContent = "dictate-v1";
    body.innerHTML = `
      <div class="panelBox">
        <div style="font-size:12px;color:#94a3b8;font-weight:700;">RAW SPOKEN TRANSCRIPT</div>
        <div style="font-size:18px;margin-top:8px;color:#cbd5e1;">“<span class="hlStrike">um, basically</span> I added a Postgres read replica to cut latency below 200 milliseconds”</div>
      </div>
      <div style="text-align:center;color:#5eead4;font-weight:800;font-size:15px;">↓ POST /v2/dictate · Custom Vocab + Saaras v4 Fallback</div>
      <div class="panelBox" style="border-color:#2dd4bf;background:#0e2729;">
        <div style="font-size:12px;color:#5eead4;font-weight:700;">CLEAN TECHNICAL OUTPUT</div>
        <div style="font-size:19px;margin-top:8px;color:#f8fafc;font-weight:600;">“I added a <span class="hlGreen">Postgres</span> read replica to cut latency below <span class="hlGreen">200 milliseconds</span>.”</div>
      </div>`;
  } else if (beat === 5) {
    lState.className = "learnerState ok"; lState.textContent = "Unseen Transfer Check";
    ans.innerHTML = `<span class="hlGreen">Fence old primary</span>, <span class="hlGreen">because stale lag drops writes</span>, <span class="hlGreen">run canary query</span>.`;
    winTitle.textContent = "Teach-Back · Railway Ticket Challenge";
    winBadge.className = "pill ok"; winBadge.textContent = "Live /api/mcp";
    body.innerHTML = `
      <div class="panelBox">
        <div style="font-size:12px;color:#6ee7b7;font-weight:700;">NON-OVERLAPPING VERBATIM EVIDENCE</div>
        <div style="display:grid;gap:10px;margin-top:12px;font-size:16px;">
          <div>✅ <b>Concrete action</b> — <span class="hlGreen">“Fence the old primary”</span></div>
          <div>✅ <b>Why it works</b> — <span class="hlGreen">“because stale lag drops writes”</span></div>
          <div>✅ <b>How to verify</b> — <span class="hlGreen">“run a canary query”</span></div>
        </div>
      </div>
      <div class="pillRow"><span class="pill ok">3 / 3 Criteria Evidenced</span><span class="pill ok">0 Regressions</span></div>`;
  } else if (beat === 6) {
    const p = Math.min(1, localP * 2.5);
    const eased = 1 - Math.pow(1 - p, 3);
    const score = Math.round(33 + 67 * eased);
    const dash = Math.round(283 * (score / 100));
    lState.className = "learnerState ok"; lState.textContent = "Skill Verified ✓";
    ans.innerHTML = `Attempt 1: <b>33%</b> → Retry: <b style="color:#6ee7b7;">${score}%</b><div style="font-size:12px;color:#6ee7b7;margin-top:6px;">Downloadable PNG Progress Card</div>`;
    winTitle.textContent = "Skill Progress · Resolution 04";
    winBadge.className = "pill ok"; winBadge.textContent = score >= 100 ? "Net +67%" : `Net +${score - 33}%`;
    body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-around;gap:24px;flex:1;">
        <svg width="160" height="160" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="45" fill="none" stroke="#1e3a38" stroke-width="12"/>
          <circle cx="60" cy="60" r="45" fill="none" stroke="#10b981" stroke-width="12" stroke-linecap="round"
            stroke-dasharray="${dash} 283" transform="rotate(-90 60 60)"/>
          <text x="60" y="67" text-anchor="middle" fill="#ffffff" font-size="26" font-weight="800">${score}%</text>
        </svg>
        <div style="display:grid;gap:10px;">
          <div style="font-size:14px;color:#6ee7b7;font-weight:700;">VERIFIED TRANSFER</div>
          <div class="scoreBig">33% → ${score}%</div>
          <div class="pillRow"><span class="pill ok">11 Voice Languages</span><span class="pill teal">22 Study Languages</span></div>
          <div class="pillRow"><span class="pill">12-Script PDF Roadmap</span><span class="pill">PNG Card</span></div>
        </div>
      </div>`;
  } else {
    lState.className = "learnerState ok"; lState.textContent = "Your turn!";
    ans.innerHTML = `Open <b>sarvam-panelcoach.pages.dev/tour</b> — no login or mic required to try.`;
    winTitle.textContent = "Sarvam PanelCoach · Resolution 04";
    winBadge.className = "pill teal"; winBadge.textContent = "Live Now";
    body.innerHTML = `
      ${panelRow("home")}
      <div class="panelBox" style="text-align:center;border-color:#2dd4bf;background:#0e2729;">
        <div style="font-size:26px;font-weight:800;color:#ffffff;">sarvam-panelcoach.pages.dev/tour</div>
        <div style="font-size:15px;color:#99f6e4;margin:8px 0 12px;">The interview that teaches you what you couldn’t answer.</div>
        <div class="pillRow" style="justify-content:center;">
          <span class="pill ok">9 Live Sarvam APIs</span>
          <span class="pill teal">Cowork MCP · /api/mcp</span>
          <span class="pill">Zero Login Preview</span>
        </div>
      </div>`;
  }
};
window.setFrame(0);
</script>
</body>
</html>
"""


def render_video(lang: str, out_mp4: Path, save_poster: bool = False):
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        sys.exit("SARVAM_API_KEY missing in .env")

    lines = SCRIPTS[lang]
    with tempfile.TemporaryDirectory() as td:
        work = Path(td)
        print(f"[{lang}] Synthesizing {len(lines)} Bulbul v4 Flash clips...", flush=True)
        timeline, master_audio, total = build_audio_track(lines, api_key, work)
        print(f"[{lang}] Audio ready: {total:.2f}s across {len(timeline)} lines", flush=True)

        html = (
            HTML_TEMPLATE
            .replace("${\"<i></i>\"*12}", "<i></i>" * 12)
            .replace("__P0__", portrait_uri("p0", 120, 108))
            .replace("__P1__", portrait_uri("p1", 281, 108))
            .replace("__P3__", portrait_uri("p3", 281, 233))
            .replace("__TIMELINE__", json.dumps([{k: v for k, v in x.items() if k not in ("src", "reuse_file")} for x in timeline], ensure_ascii=False))
            .replace("__TOTAL__", str(total))
        )
        stage_html = work / "stage.html"
        stage_html.write_text(html, encoding="utf-8")

        n_frames = int(total * FPS)
        print(f"[{lang}] Rendering {n_frames} frames @ {FPS}fps -> {out_mp4.name}", flush=True)
        ff = subprocess.Popen(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
                "-i", str(master_audio),
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k",
                "-movflags", "+faststart", "-shortest",
                str(out_mp4),
            ],
            stdin=subprocess.PIPE,
        )

        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            page = browser.new_page(viewport={"width": W, "height": H})
            page.goto(stage_html.as_uri(), wait_until="load")
            for f in range(n_frames):
                t = f / FPS
                page.evaluate(f"window.setFrame({t:.4f})")
                jpg = page.screenshot(type="jpeg", quality=86)
                ff.stdin.write(jpg)
                if save_poster and f == int((timeline[3]["start"] + 1.2) * FPS):
                    page.screenshot(path=str(PUBLIC / "coach-poster.jpg"), type="jpeg", quality=90)
                if f % 120 == 0:
                    print(f"[{lang}]   frame {f}/{n_frames} ({t:.1f}s/{total:.1f}s)", flush=True)
            browser.close()
        ff.stdin.close()
        rc = ff.wait()
        if rc != 0:
            sys.exit(f"ffmpeg failed with code {rc}")
        print(f"[{lang}] DONE: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["en", "hi", "both"], default="both")
    args = ap.parse_args()
    if args.lang in ("en", "both"):
        render_video("en", PUBLIC / "coach-story.mp4", save_poster=True)
    if args.lang in ("hi", "both"):
        render_video("hi", PUBLIC / "coach-story-hi.mp4", save_poster=False)


if __name__ == "__main__":
    main()
