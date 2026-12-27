"""Sticky auto-language detection for the live Sarvam voice tutor.

Matches worker/catalog.js (11 spoken voice languages) and keeps the active
language sticky across short acknowledgements and mixed technical terms until
the learner clearly speaks a different language.
"""
import re

LANGUAGE_NAMES: dict[str, str] = {
    "en-IN": "English",
    "hi-IN": "Hindi",
    "ta-IN": "Tamil",
    "te-IN": "Telugu",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "mr-IN": "Marathi",
    "bn-IN": "Bengali",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
    "od-IN": "Odia",
}

DEFAULT_VOICES: dict[str, str] = {
    "en-IN": "simran_en_customer",
    "hi-IN": "amit_hi_conversational",
    "ta-IN": "gokul_ta_narration",
    "te-IN": "dev_en_conversational",
    "kn-IN": "dev_en_conversational",
    "ml-IN": "dev_en_conversational",
    "mr-IN": "dev_en_conversational",
    "bn-IN": "dev_en_conversational",
    "gu-IN": "dev_en_conversational",
    "pa-IN": "dev_en_conversational",
    "od-IN": "dev_en_conversational",
}

# Non-Devanagari Indic scripts map unambiguously to one voice code.
_SCRIPT_RANGES: tuple[tuple[str, int, int], ...] = (
    ("bn-IN", 0x0980, 0x09FF),  # Bengali
    ("pa-IN", 0x0A00, 0x0A7F),  # Gurmukhi
    ("gu-IN", 0x0A80, 0x0AFF),  # Gujarati
    ("od-IN", 0x0B00, 0x0B7F),  # Odia
    ("ta-IN", 0x0B80, 0x0BFF),  # Tamil
    ("te-IN", 0x0C00, 0x0C7F),  # Telugu
    ("kn-IN", 0x0C80, 0x0CFF),  # Kannada
    ("ml-IN", 0x0D00, 0x0D7F),  # Malayalam
)

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_WORD_RE = re.compile(r"[A-Za-z]+")


def normalize_lang_code(code: str | None) -> str | None:
    if not code or not isinstance(code, str):
        return None
    cleaned = code.strip()
    if cleaned.lower() == "or-in":
        return "od-IN"
    for valid in LANGUAGE_NAMES:
        if valid.lower() == cleaned.lower():
            return valid
    return None


def _script_lang(text: str) -> str | None:
    counts: dict[str, int] = {}
    for ch in text:
        cp = ord(ch)
        for lang, lo, hi in _SCRIPT_RANGES:
            if lo <= cp <= hi:
                counts[lang] = counts.get(lang, 0) + 1
                break
    if counts:
        return max(counts, key=counts.get)
    if _DEVANAGARI_RE.search(text):
        return "hi-IN"
    return None


def detect_spoken_language(
    text: str,
    event_lang: str | None = None,
    current_lang: str = "en-IN",
) -> str:
    """Return the active sticky voice language code after a final transcript."""
    cur = normalize_lang_code(current_lang) or "en-IN"
    clean = (text or "").strip()
    if not clean:
        return cur

    detected_event = normalize_lang_code(event_lang)
    detected_script = _script_lang(clean)

    # Clear Indic script wins when present (preserving mr-IN if STT identified Marathi).
    if detected_script:
        if detected_script == "hi-IN" and detected_event == "mr-IN":
            return "mr-IN"
        return detected_script

    # Explicit non-English language code from Saaras v4 (e.g. romanized speech).
    if detected_event and detected_event != "en-IN":
        return detected_event

    # Stay sticky on short acknowledgements or isolated technical words (e.g. "ok", "SQL", "Redis").
    latin_words = _LATIN_WORD_RE.findall(clean)
    if len(latin_words) >= 3:
        return "en-IN"

    return cur


def voice_for(lang_code: str, initial_lang: str, initial_voice: str) -> str:
    """Use the learner's original voice when returning to their initial language."""
    norm = normalize_lang_code(lang_code) or "en-IN"
    init = normalize_lang_code(initial_lang) or "en-IN"
    if norm == init and initial_voice:
        return initial_voice
    return DEFAULT_VOICES.get(norm, DEFAULT_VOICES["en-IN"])
