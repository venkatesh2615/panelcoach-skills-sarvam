"""Generate Sarvam-voiced Coach Tour (90s-style) and full end-to-end (5-min) MP4 videos.

Uses ONE consistent Sarvam Bulbul v4 Flash narrator (`kalpit_en_edtech`), a 3-line subtitle bar
so zero text ever clips, and saves exact narration manifests (`scripts/narration_90s.json`,
`scripts/narration_5min.json`) so you can dub or swap in your own Content Studio cloned voice:
    python scripts/dub_demo_video.py --manifest scripts/narration_90s.json --video docs/demo-90s.mp4 --lang hi-IN --out docs/demo-90s-hi.mp4
"""
import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

import httpx
from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
if sys.platform == "win32":
    import truststore
    truststore.inject_into_ssl()

W, H = 1280, 720
SPEAKER = "kalpit_en_edtech"

# ~100s crisp Coach / Judge Tour walking through /, and all 5 /tour steps + services used
SEGMENTS_90S = [
    (
        "docs/home-tour-cta.jpg",
        "01 · THE HOOK",
        "Don't lose your dream job to hesitation",
        "Most interview apps only give you a vague score. Sarvam PanelCoach lets you practise with a live AI panel in eleven Indian languages and prove you fixed the gap.",
    ),
    (
        "docs/video_frames/tour_1.png",
        "02 · LIVE HANDOFF · PRISM + BULBUL",
        "Prism spots a gap · Specialist speaks at Q3",
        "Open slash tour with zero login. While Lead Ananya asks Q2, Sarvam Prism checks Q1. At eighty-six percent gap risk, the specialist steps in at Q3 with Bulbul v4 Flash audio in English, Hindi, Tamil, or Telugu.",
    ),
    (
        "docs/video_frames/tour_2.png",
        "03 · TEACH-BACK KPI · MCP LIVE CHECK",
        "Before 33% → After 100% verbatim spans",
        "Next, you teach the skill back. Deterministic code checks three non-overlapping verbatim spans — action, why, and how to verify — and judges can verify it live over our Cowork MCP endpoint.",
    ),
    (
        "docs/video_frames/tour_3.png",
        "04 · DICTATE V1 & TOKEN FACTORY",
        "Clean dictation · Gemma 4 & EmbeddingGemma-2",
        "Sarvam Dictate removes spoken fillers while keeping Postgres and 200ms intact, with Saaras v4 fallback. Gemma 4 audits weak scores and EmbeddingGemma-2 cites exact JD clauses.",
    ),
    (
        "docs/video_frames/tour_4.png",
        "05 · 11 VOICE + 22 TRANSLATE",
        "22 scheduled Indian languages + 12 Noto scripts",
        "Learners speak in eleven languages and export PDF roadmaps translated by Sarvam Translate across all twenty-two scheduled Indian languages using twelve Noto script fonts.",
    ),
    (
        "docs/video_frames/tour_5.png",
        "06 · EVALS & 10+1 SARVAM SERVICES",
        "83.5% → 38.0% llm_wer · 100% intent · 5/5 KPI",
        "Our live evals report covers all eleven voice languages, twenty-two translations, Document AI, Dictate, Token Factory, guardrails, and optional Samvaad phone viva. Try slash tour now.",
    ),
]

# ~5-min real End-to-End walkthrough showing every real screen, panel handoff, and Sarvam service
SEGMENTS_5MIN = [
    (
        "docs/home-tour-cta.jpg",
        "01 · VISION & HOME",
        "Sarvam PanelCoach · Resolution 04: Learn a New Skill",
        "Welcome to Sarvam PanelCoach for Resolution 04: Learn a New Skill. We combine ten active Sarvam AI integrations plus an optional Samvaad phone-viva adapter to turn live interview gaps into verified learning progress in your language.",
    ),
    (
        "docs/admin-personas.jpg",
        "02 · BULBUL V4 FLASH · ADMIN STUDIO",
        "30+ Seeded Personas Across 11 Voice Languages",
        "In our zero-scroll Admin Persona Studio, organizers configure thirty-plus interviewers across eleven spoken languages with native-script pickers, skill chips, four strictness levels, and live Bulbul v4 Flash voice previews.",
    ),
    (
        "docs/admin-avatar-editor.jpg",
        "03 · AVATAR STUDIO & GOVERNANCE",
        "Canvas Crop, Zoom, Fill/Fit & Strict Allowlist",
        "Each persona uses our client-side Canvas Avatar Editor with drag-and-drop upload, pan, zoom, rotate, fill or fit framing, studio portraits, and gradient monograms — validated server-side in our Cloudflare Worker.",
    ),
    (
        "docs/admin-panels.jpg",
        "04 · DOCUMENT AI · PANELS",
        "JD Brief Text + Optional Sarvam Document AI PDF",
        "In Practice Panels, admins manage twenty-two built-in roles plus custom panels. Job descriptions accept brief text, an optional PDF parsed by Sarvam Document AI doc-ai slash v1, or both, with auto-balanced rubric weights.",
    ),
    (
        "docs/devices.jpg",
        "05 · PRE-FLIGHT LOBBY",
        "Camera, Mic, Latency & Optional Screen Share",
        "Candidates enter a private lobby to check camera, microphone, network round-trip latency, and consent. Screen sharing stays optional so interviews work smoothly on laptops, tablets, and mobile phones.",
    ),
    (
        "docs/hand.jpg",
        "06 · SARVAM 105B + PRISM HANDOFF",
        "Saaras v4 STT · Raised Hand Approved at Q2",
        "During the live LiveKit interview, Saaras v4 streams transcripts with keyterm boosting while waiting for explicit submit. After Q1, Sarvam 105B and Sarvam Prism run in parallel — approving a specialist hand-raise right during Q2.",
    ),
    (
        "docs/specialist.jpg",
        "07 · LIVE INTERVENTION · BULBUL SWAP",
        "Specialist Takes Q3 · Voice & Language Hot-Swap",
        "At turn Q3, our deterministic chair hands the floor to the specialist, swapping Bulbul v4 Flash speaker and language inside the same LiveKit room. Real-time guardrails redact PII and block prompt injections without breaking flow.",
    ),
    (
        "docs/video_frames/tour_3.png",
        "08 · DICTATE V1 & TOKEN FACTORY",
        "dictate-v1 · gemma4 Audit · embeddinggemma-2",
        "Spoken answers in Skill Studio use Sarvam Dictate v1 with automatic Saaras v4 fallback to strip fillers while preserving technical terms. Token Factory Gemma 4 audits the weakest scored turn and EmbeddingGemma-2 cites the closest JD clauses.",
    ),
    (
        "docs/roadmap.jpg",
        "09 · TRANSLATE V1 & PDF ROADMAP",
        "22 Scheduled Languages · 12 Noto Script Families",
        "After evaluation, learners get verified YouTube and Coursera resources, a seven-day deliberate practice plan, Sarvam Translate study notes across twenty-two Indian languages, and a PDF roadmap with twelve Noto scripts plus Gemma 4 provenance.",
    ),
    (
        "docs/voice-studio.jpg",
        "10 · LIVE VOICE TUTOR",
        "Interruptible Coaching · Worked Cards & SQL Lab",
        "Clicking Learn with AI tutor launches a LiveKit voice-to-voice tutor powered by Saaras v4, Sarvam 105B, and Bulbul v4 Flash. Learners interrupt with doubts, inspect visual concept cards, and practise in an isolated SQL lab.",
    ),
    (
        "docs/learning-progress.jpg",
        "11 · RESOLUTION 04 KPI PROOF",
        "Before 33% → After 100% Non-Overlapping Spans",
        "Our Resolution 04 KPI compares attempt one and teach-back across concrete action, why it works, and how to verify. Server code in worker slash tutor dot js checks character offsets and exposes the exact verifier on Cowork MCP at slash api slash mcp.",
    ),
    (
        "docs/observability.jpg",
        "12 · TELEMETRY, EVALS & GUARDRAILS",
        "Per-Event INR Costs · 11+22 Live Evals · CI",
        "Finally, Reviews and Audits records thirty end-to-end sessions with redacted reviewer access and per-event INR cost telemetry across every Sarvam model. Reproducible evals verify all eleven voice languages, twenty-two translations, Document AI, Dictate, Token Factory, and guardrails. Thank you for watching.",
    ),
]


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def render_slide(src_img: Path, chapter: str, headline: str, caption: str, out_png: Path) -> None:
    canvas = Image.new("RGB", (W, H), (10, 18, 28))
    if not src_img.exists():
        raise FileNotFoundError(f"Missing video slide image: {src_img}")
    img = Image.open(src_img).convert("RGB")
    box_w, box_h = W - 64, H - 178
    scale = min(box_w / img.width, box_h / img.height)
    nw, nh = int(img.width * scale), int(img.height * scale)
    img = img.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (W - nw) // 2
    oy = 56 + (box_h - nh) // 2
    canvas.paste(img, (ox, oy))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([ox - 1, oy - 1, ox + nw, oy + nh], outline=(38, 62, 82), width=2)

    # Top sleek brand bar
    draw.rectangle([0, 0, W, 48], fill=(13, 25, 38))
    draw.rectangle([0, 0, W, 3], fill=(20, 184, 166))
    f_tag = load_font(15, True)
    f_head = load_font(18, True)
    f_cap = load_font(16, False)
    draw.text((32, 15), chapter, fill=(94, 234, 212), font=f_tag)
    hw = draw.textlength(headline, font=f_head)
    draw.text((W - 32 - hw, 14), headline, fill=(241, 245, 249), font=f_head)

    # Bottom 3-line subtitle bar (zero clipping!)
    bar_top = H - 110
    draw.rectangle([0, bar_top, W, H], fill=(8, 15, 24))
    draw.line([(0, bar_top), (W, bar_top)], fill=(20, 184, 166), width=2)
    wrapped = textwrap.wrap(caption, width=102)[:3]
    line_h = 26
    start_y = bar_top + (110 - len(wrapped) * line_h) // 2
    for line in wrapped:
        lw = draw.textlength(line, font=f_cap)
        draw.text(((W - lw) // 2, start_y), line, fill=(241, 245, 249), font=f_cap)
        start_y += line_h

    canvas.save(out_png)


def synthesize_tts(client: httpx.Client, text: str, speaker: str, out_wav: Path) -> float:
    r = client.post(
        "https://api.sarvam.ai/text-to-speech",
        json={
            "model": "bulbul:v4-flash",
            "speaker": speaker,
            "target_language_code": "en-IN",
            "text": text,
        },
    )
    r.raise_for_status()
    out_wav.write_bytes(base64.b64decode(r.json()["audios"][0]))
    dur = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out_wav)],
        text=True,
    ).strip()
    return float(dur)


def build_video(name: str, segments: list[tuple[str, str, str, str]], out_mp4: Path, manifest_path: Path, speaker: str) -> None:
    headers = {"api-subscription-key": os.environ["SARVAM_API_KEY"], "Content-Type": "application/json"}
    manifest = {"name": name, "speaker": speaker, "language": "en-IN", "segments": []}
    with tempfile.TemporaryDirectory() as tmp, httpx.Client(headers=headers, timeout=60) as client:
        tmp_dir = Path(tmp)
        clips = []
        total = 0.0
        for i, (img_rel, chapter, headline, narration) in enumerate(segments):
            slide_png = tmp_dir / f"slide_{i:02d}.png"
            wav_raw = tmp_dir / f"wav_{i:02d}.wav"
            clip_mp4 = tmp_dir / f"clip_{i:02d}.mp4"
            render_slide(ROOT / img_rel, chapter, headline, narration, slide_png)
            raw_dur = synthesize_tts(client, narration, speaker, wav_raw)
            dur = round(raw_dur + 0.5, 2)
            total += dur
            subprocess.check_call(
                [
                    "ffmpeg", "-y",
                    "-loop", "1", "-framerate", "24", "-t", f"{dur:.2f}", "-i", str(slide_png),
                    "-i", str(wav_raw),
                    "-af", f"apad=whole_dur={dur:.2f}",
                    "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p",
                    "-crf", "26", "-preset", "fast",
                    "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "96k",
                    "-shortest", str(clip_mp4),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            clips.append(clip_mp4)
            manifest["segments"].append({
                "index": i + 1,
                "chapter": chapter,
                "headline": headline,
                "image": img_rel,
                "duration": dur,
                "narration": narration,
            })
            print(f"[{name} {i+1}/{len(segments)}] {chapter} ({dur:.1f}s)")

        concat_txt = tmp_dir / "concat.txt"
        concat_txt.write_text("\n".join(f"file '{c.as_posix()}'" for c in clips), encoding="utf-8")
        out_mp4.parent.mkdir(parents=True, exist_ok=True)
        subprocess.check_call(
            [
                "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt),
                "-c", "copy", "-movflags", "+faststart", str(out_mp4),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        manifest["total_seconds"] = round(total, 2)
        manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"DONE {out_mp4}: {total:.1f}s, {out_mp4.stat().st_size:,} bytes")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", choices=["90s", "5min", "both"], default="both")
    parser.add_argument("--speaker", default=SPEAKER)
    args = parser.parse_args()
    if args.target in ("90s", "both"):
        build_video("90s", SEGMENTS_90S, ROOT / "docs" / "demo-90s.mp4", ROOT / "scripts" / "narration_90s.json", args.speaker)
    if args.target in ("5min", "both"):
        build_video("5min", SEGMENTS_5MIN, ROOT / "docs" / "demo-5min.mp4", ROOT / "scripts" / "narration_5min.json", args.speaker)


if __name__ == "__main__":
    main()
