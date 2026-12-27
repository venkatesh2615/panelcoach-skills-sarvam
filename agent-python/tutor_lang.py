"""Sticky auto-language detection for live Sarvam voice agents (panel & tutor).

Supports all 11 spoken voice languages in worker/catalog.js:
- Always listens in auto/multilingual mode.
- Replies in the SAME language the user speaks, even if the UI default differs.
- Stays sticky on short acknowledgements, technical jargon, and code-mixed
  Hinglish/Tanglish speech instead of snapping back to English prematurely.
- Separates STT codes (Odia = or-IN) from TTS/Translate codes (Odia = od-IN).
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

DEFAULT_VOICES: dict[str, tuple[str, str]] = {
    "en-IN": ("simran_en_customer", "dev_en_conversational"),
    "hi-IN": ("kavya_hi_conversational", "amit_hi_conversational"),
    "ta-IN": ("gokul_ta_narration", "vijay_ta_narration"),
    "te-IN": ("simran_en_customer", "dev_en_conversational"),
    "kn-IN": ("simran_en_customer", "dev_en_conversational"),
    "ml-IN": ("simran_en_customer", "dev_en_conversational"),
    "mr-IN": ("simran_en_customer", "dev_en_conversational"),
    "bn-IN": ("simran_en_customer", "dev_en_conversational"),
    "gu-IN": ("simran_en_customer", "dev_en_conversational"),
    "pa-IN": ("simran_en_customer", "dev_en_conversational"),
    "od-IN": ("simran_en_customer", "dev_en_conversational"),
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

_MR_TOKENS = {"आहे", "आहेत", "नाही", "मध्ये", "आणि", "मला", "तुम्ही", "कसे", "त्यामुळे", "कारण", "पण", "करा", "होईल"}
_HI_TOKENS = {"है", "हैं", "नहीं", "और", "मैं", "क्या", "कैसे", "लेकिन", "क्योंकि", "करें", "होगा", "मेरा", "आप"}

_TECH_TERMS = {
    "api", "apis", "sql", "nosql", "postgres", "postgresql", "mysql", "redis", "mongo", "mongodb",
    "kafka", "docker", "kubernetes", "k8s", "react", "node", "nodejs", "python", "java", "javascript",
    "typescript", "http", "https", "rest", "grpc", "json", "xml", "yaml", "csv", "pdf", "srt", "vtt",
    "cache", "caching", "ttl", "index", "indexing", "query", "join", "group", "replica", "replication",
    "failover", "sharding", "lock", "locking", "mutex", "idempotency", "idempotent", "retry", "retries",
    "timeout", "latency", "throughput", "rps", "qps", "sla", "slo", "jwt", "oauth", "oidc", "rbac",
    "aws", "gcp", "azure", "cloud", "cdn", "dns", "tls", "ssl", "tcp", "udp", "ci", "cd", "git", "github",
    "llm", "rag", "stt", "tts", "ocr", "mcp", "webrtc", "livekit", "worker", "queue", "webhook", "database",
    "db", "table", "row", "column", "primary", "standby", "backup", "transaction", "commit", "rollback",
    "server", "client", "service", "microservice", "endpoint", "status", "code", "error", "log", "metrics",
    "ok", "okay", "yes", "no", "hmm", "uh", "um", "hi", "hello", "thanks", "thank", "please",
}

_ROMANIZED_INDIC: dict[str, set[str]] = {
    "hi-IN": {"hai", "hain", "nahi", "kya", "kaise", "aur", "mein", "karna", "karke", "liye", "mera", "apna", "matlab", "kyunki", "batao", "samjhao", "bolna", "bolo", "achha", "theek", "acha"},
    "ta-IN": {"naan", "illa", "illai", "enna", "eppadi", "idhu", "adhu", "pannalam", "sollunga", "sollu", "pesunga", "puriyala", "purinjuthu", "irukku", "aagum", "varum", "la", "da", "pa"},
    "te-IN": {"nenu", "ledu", "enti", "ela", "idi", "adi", "cheppandi", "cheppu", "avunu", "kadu", "untundi", "chestamu", "valla"},
    "kn-IN": {"naanu", "illa", "enu", "hege", "idu", "adu", "heli", "maadi", "aagutte", "ide", "matladi"},
    "ml-IN": {"njan", "illa", "entha", "engane", "ithu", "athu", "parayu", "parayamo", "cheyyam", "undu", "aakum"},
    "mr-IN": {"ahe", "nahi", "kase", "ani", "mala", "tumhi", "kara", "hoil", "madhe", "karun", "sanga"},
    "bn-IN": {"ami", "na", "ki", "kemon", "kivabe", "eta", "ota", "bolun", "korte", "hobe", "ache"},
    "gu-IN": {"hu", "nathi", "shu", "kevi", "rite", "aa", "te", "kaho", "karvu", "thay", "che"},
    "pa-IN": {"main", "nahi", "ki", "kivein", "eh", "oh", "dasso", "karna", "hove", "hai", "sada"},
    "od-IN": {"mu", "nahi", "kana", "kemiti", "eita", "seita", "kuhantu", "kariba", "heba", "achi"},
}

_EN_FUNCTION_WORDS = {
    "the", "is", "are", "was", "were", "have", "has", "had", "would", "could", "should",
    "because", "when", "where", "which", "that", "this", "with", "from", "into", "about",
    "before", "after", "while", "then", "than", "also", "very", "just", "only", "first",
    "second", "verify", "check", "using", "store", "send", "return", "prevent", "avoid",
}

_SWITCH_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("en-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain\s+(?:this\s+|it\s+)?in|talk in)\s+english\b|\benglish\s+(?:please|only|mein)\b", re.I)),
    ("hi-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+hindi\b|\bhindi\s+(?:mein|me|la)\s+(?:bolo|batao|samjhao|pesunga)\b", re.I)),
    ("ta-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+tamil\b|\btamil\s*[-]?\s*(?:la|il)\s+(?:sollunga|pesunga|sollu)\b", re.I)),
    ("te-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+telugu\b|\btelugu\s*[-]?\s*(?:lo)\s+(?:cheppandi|matladandi)\b", re.I)),
    ("kn-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+kannada\b|\bkannada\s*[-]?\s*(?:dalli|alli)\s+(?:heli|matladi)\b", re.I)),
    ("ml-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+malayalam\b|\bmalayalam\s*[-]?\s*(?:il)\s+(?:parayu|parayamo)\b", re.I)),
    ("mr-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+marathi\b|\bmarathi\s+(?:madhe|t)\s+(?:sanga|bola)\b", re.I)),
    ("bn-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+(?:bengali|bangla)\b|\bbangla(?:y|te)\s+bolun\b", re.I)),
    ("gu-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+gujarati\b|\bgujarati\s+ma\s+kaho\b", re.I)),
    ("pa-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+punjabi\b|\bpunjabi\s+(?:vich|ch)\s+dasso\b", re.I)),
    ("od-IN", re.compile(r"\b(?:switch to|speak in|reply in|explain in)\s+(?:odia|oriya)\b", re.I)),
)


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


def to_stt_lang(code: str | None) -> str:
    """LiveKit Saaras v4 streaming & Dictate v1 expect or-IN for Odia."""
    norm = normalize_lang_code(code) or "en-IN"
    return "or-IN" if norm == "od-IN" else norm


def to_tts_lang(code: str | None) -> str:
    """Bulbul v4 Flash TTS & Translate v1 expect od-IN for Odia."""
    return normalize_lang_code(code) or "en-IN"


def _devanagari_lang(text: str, detected_event: str | None, cur: str) -> str:
    if "ळ" in text:
        return "mr-IN"
    words = set(re.findall(r"[\u0900-\u097F]+", text))
    mr_hits = len(words & _MR_TOKENS)
    hi_hits = len(words & _HI_TOKENS)
    if mr_hits > hi_hits:
        return "mr-IN"
    if hi_hits > mr_hits:
        return "hi-IN"
    if detected_event in ("mr-IN", "hi-IN"):
        return detected_event
    if cur == "mr-IN":
        return "mr-IN"
    return "hi-IN"


def _script_lang(text: str, detected_event: str | None, cur: str) -> str | None:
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
        return _devanagari_lang(text, detected_event, cur)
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

    # 1. Explicit voice command overrides everything immediately.
    for lang_code, pat in _SWITCH_PATTERNS:
        if pat.search(clean):
            return lang_code

    detected_event = normalize_lang_code(event_lang)

    # 2. Clear Indic script wins immediately (with Marathi/Hindi disambiguation).
    detected_script = _script_lang(clean, detected_event, cur)
    if detected_script:
        return detected_script

    # 3. Explicit non-English language tag from Saaras v4 (e.g., romanized speech).
    if detected_event and detected_event != "en-IN":
        return detected_event

    # 4. Romanized Indic particle check (prevents snapping Hinglish/Tanglish to English).
    latin_words = [w.lower() for w in _LATIN_WORD_RE.findall(clean)]
    non_tech = [w for w in latin_words if w not in _TECH_TERMS]
    if cur != "en-IN":
        cur_markers = sum(1 for w in non_tech if w in _ROMANIZED_INDIC.get(cur, set()))
        if cur_markers >= 1:
            return cur
        # Check if user spoke another romanized Indic language.
        for lang_code, markers in _ROMANIZED_INDIC.items():
            if sum(1 for w in non_tech if w in markers) >= 2:
                return lang_code
        # Only snap back to English with strong English signal (not just tech words).
        en_func = sum(1 for w in non_tech if w in _EN_FUNCTION_WORDS)
        if len(non_tech) >= 4 and (en_func >= 2 or (detected_event == "en-IN" and en_func >= 1)):
            return "en-IN"
        return cur

    # Currently English: stay English unless we saw >=2 clear romanized Indic markers.
    best_lang, best_hits = cur, 0
    for lang_code, markers in _ROMANIZED_INDIC.items():
        hits = sum(1 for w in non_tech if w in markers)
        if hits > best_hits:
            best_lang, best_hits = lang_code, hits
    if best_hits >= 2:
        return best_lang
    return cur


def voice_for(lang_code: str, initial_lang: str, initial_voice: str, slot: int = 0) -> str:
    """Pick a valid Bulbul v4 Flash speaker while preserving voice slot diversity."""
    norm = to_tts_lang(lang_code)
    if norm == normalize_lang_code(initial_lang) and initial_voice:
        return initial_voice
    pair = DEFAULT_VOICES.get(norm, DEFAULT_VOICES["en-IN"])
    if initial_voice and any(tag in initial_voice for tag in ("amit", "dev", "gokul", "vijay", "kalpit")):
        return pair[1]
    return pair[slot % 2]
