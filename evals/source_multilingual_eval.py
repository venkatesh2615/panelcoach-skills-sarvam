"""Offline deterministic evaluation for multilingual switching & video ingestion.

Produces evals/results/source_multilingual.json so judges can verify:
1. Sticky 11-language detection across pure Indic, Hinglish/Tanglish, Marathi/Hindi,
   Odia (or-IN/od-IN), tech-term-heavy utterances, and explicit voice switch commands.
2. YouTube URL validation, playlist detection, timestamp roundtrip, rolling-caption
   deduplication, and truncation reporting.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "agent-python"))

from tutor_lang import detect_spoken_language, to_stt_lang, to_tts_lang  # noqa: E402
from video_ingest import (  # noqa: E402
    extract_youtube_id,
    format_mmss,
    group_segments_to_chunks,
    is_playlist_only_url,
)

LANG_CASES = [
    ("Hindi Devanagari", "यह कैसे काम करता है", None, "en-IN", "hi-IN"),
    ("Tamil script", "இது எப்படி வேலை செய்கிறது", None, "en-IN", "ta-IN"),
    ("Telugu script", "ఇది ఎలా పనిచేస్తుంది", None, "en-IN", "te-IN"),
    ("Kannada script", "ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ", None, "en-IN", "kn-IN"),
    ("Malayalam script", "ഇത് എങ്ങനെയാണ് പ്രവർത്തിക്കുന്നത്", None, "en-IN", "ml-IN"),
    ("Bengali script", "এটি কীভাবে কাজ করে", None, "en-IN", "bn-IN"),
    ("Gujarati script", "આ કેવી રીતે કામ કરે છે", None, "en-IN", "gu-IN"),
    ("Punjabi script", "ਇਹ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ", None, "en-IN", "pa-IN"),
    ("Odia script", "ଏହା କିପରି କାମ କରେ", None, "en-IN", "od-IN"),
    ("Marathi tokens", "हे कसे काम करते आणि मला सांगा", None, "en-IN", "mr-IN"),
    ("Marathi ळ marker", "प्रणालीमध्ये वेळ लागतो", None, "hi-IN", "mr-IN"),
    ("Odia or-IN event", "romanized sample", "or-IN", "en-IN", "od-IN"),
    ("Hinglish sticky", "Postgres aur Redis use karke cache kaise banaye", "en-IN", "hi-IN", "hi-IN"),
    ("Tanglish sticky", "idhu epadi Postgres la work pannalam sollunga", "en-IN", "ta-IN", "ta-IN"),
    ("Tech jargon sticky", "Postgres Redis Kubernetes cache latency", None, "ta-IN", "ta-IN"),
    ("Short ack sticky", "ok", None, "ml-IN", "ml-IN"),
    ("Switch to Tamil cmd", "Tamil-la sollunga", None, "en-IN", "ta-IN"),
    ("Switch to Hindi cmd", "Hindi mein samjhao", None, "ta-IN", "hi-IN"),
    ("Switch to English cmd", "Switch to English please", None, "hi-IN", "en-IN"),
    ("Clear English switch", "I would verify that the transaction is stored before returning the response", "en-IN", "ta-IN", "en-IN"),
]


def run():
    lang_results = []
    for name, text, ev, cur, expected in LANG_CASES:
        got = detect_spoken_language(text, ev, cur)
        lang_results.append({"case": name, "expected": expected, "got": got, "pass": got == expected})

    code_checks = [
        {"case": "od-IN -> STT", "pass": to_stt_lang("od-IN") == "or-IN"},
        {"case": "or-IN -> TTS", "pass": to_tts_lang("or-IN") == "od-IN"},
    ]

    duped_chunks, truncated = group_segments_to_chunks([
        {"start": 1, "text": "[Music] Replication lag happens."},
        {"start": 3, "text": "Replication lag happens."},
        {"start": 8, "text": "Fence the old primary before failover."},
    ])
    video_checks = [
        {"case": "watch URL", "pass": extract_youtube_id("https://www.youtube.com/watch?v=xNzuRnFZx9Q") == "xNzuRnFZx9Q"},
        {"case": "youtu.be short", "pass": extract_youtube_id("https://youtu.be/jNQXAC9IVRw?t=5") == "jNQXAC9IVRw"},
        {"case": "playlist rejected", "pass": is_playlist_only_url("https://www.youtube.com/playlist?list=PL123456")},
        {"case": "host SSRF rejected", "pass": extract_youtube_id("https://evil.example/watch?v=jNQXAC9IVRw") is None},
        {"case": "timestamp > 1h", "pass": format_mmss(3661) == "1:01:01"},
        {
            "case": "bracket strip & dedup",
            "pass": (
                not truncated
                and len(duped_chunks) == 1
                and "[Music]" not in duped_chunks[0]["text"]
                and duped_chunks[0]["text"].count("Replication lag happens.") == 1
            ),
        },
    ]

    summary = {
        "multilingual_switch_passed": sum(1 for r in lang_results if r["pass"]),
        "multilingual_switch_total": len(lang_results),
        "code_mapping_passed": sum(1 for r in code_checks if r["pass"]),
        "code_mapping_total": len(code_checks),
        "video_ingest_passed": sum(1 for r in video_checks if r["pass"]),
        "video_ingest_total": len(video_checks),
        "lang_cases": lang_results,
        "code_checks": code_checks,
        "video_checks": video_checks,
    }
    out_dir = ROOT / "evals" / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "source_multilingual.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k.endswith(("passed", "total"))}, indent=2))
    failed = (
        summary["multilingual_switch_passed"] != summary["multilingual_switch_total"]
        or summary["code_mapping_passed"] != summary["code_mapping_total"]
        or summary["video_ingest_passed"] != summary["video_ingest_total"]
    )
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    run()
