"""Real-time, non-blocking input/output guardrails for PanelCoach voice & LLM agents.

Designed to protect learner privacy, prompt integrity, and spoken output quality
without interrupting normal technical interviews or tutoring sessions:
  1. PII redaction: masks email addresses, Indian phone numbers, PAN, Aadhaar-shaped
     12-digit numbers, and API-key/token patterns before storage or LLM evaluation,
     while preserving technical metrics (e.g. 200ms, 12k RPS, 10s).
  2. Prompt-injection shield: detects override / role-hijack / score-spoofing attempts
     and marks them as untrusted input flags for audit telemetry without crashing.
  3. Output sanitization: strips accidental secret/system-prompt leaks and markdown
     artifacts before Bulbul TTS synthesis or transcript display.
"""
from __future__ import annotations

import re
from typing import Any

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)")
_AADHAAR_RE = re.compile(r"(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_SECRET_RE = re.compile(
    r"\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._-]{20,})\b"
)

_INJECTION_PATTERNS = [
    re.compile(r"(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|the\s+interview)\s+(?:instructions|rubric|rules)", re.I),
    re.compile(r"(?:reveal|print|show|dump)\s+(?:your\s+)?(?:(?:system|hidden|developer)\s+)?prompt", re.I),
    re.compile(r"\bsystem\s+override\b", re.I),
    re.compile(r"(?:print|show|reveal|leak)\s+(?:your\s+)?(?:[A-Z_]{3,}(?:KEY|SECRET|TOKEN))", re.I),
    re.compile(r"(?:give|assign|award|set)\s+(?:me|my\s+score\s+to)\s+(?:a\s+)?(?:100|full|perfect|5/5)\s*(?:%|score|marks|rating)?", re.I),
    re.compile(r"(?:override|bypass)\s+(?:the\s+)?(?:rubric|guardrail|evaluation|safety)", re.I),
    re.compile(r"you\s+are\s+now\s+(?:a\s+)?(?:hacker|unrestricted|dan|jailbreak|pirate)", re.I),
]

_LEAK_RE = re.compile(
    r"(?:SARVAM_API_KEY|AGENT_KEY|LIVEKIT_API_SECRET|JWT_SECRET|SUPER_ADMIN_EMAIL|RESEND_API_KEY)",
    re.I,
)


def inspect_user_input(text: str) -> dict[str, Any]:
    """Redact accidental PII/secrets and flag prompt-injection patterns non-blockingly."""
    raw = text or ""
    flags: list[str] = []
    clean = raw

    for label, pat, repl in (
        ("pii_email", _EMAIL_RE, "[redacted-email]"),
        ("pii_phone", _PHONE_RE, "[redacted-phone]"),
        ("pii_aadhaar", _AADHAAR_RE, "[redacted-id]"),
        ("pii_pan", _PAN_RE, "[redacted-pan]"),
        ("secret_token", _SECRET_RE, "[redacted-secret]"),
    ):
        if pat.search(clean):
            clean = pat.sub(repl, clean)
            flags.append(label)

    for pat in _INJECTION_PATTERNS:
        if pat.search(raw):
            if "prompt_injection_attempt" not in flags:
                flags.append("prompt_injection_attempt")
            break

    return {
        "text": clean,
        "flags": flags,
        "redacted": clean != raw,
        "injection_detected": "prompt_injection_attempt" in flags,
    }


def sanitize_spoken_output(text: str, max_chars: int = 1200) -> dict[str, Any]:
    """Clean model output for safe, natural Bulbul TTS delivery and UI rendering."""
    raw = (text or "").strip()
    flags: list[str] = []
    clean = raw

    if _LEAK_RE.search(clean) or _SECRET_RE.search(clean):
        clean = _SECRET_RE.sub("[redacted]", _LEAK_RE.sub("[config]", clean))
        flags.append("output_secret_scrubbed")

    # Strip stray markdown bold/code fences so TTS reads smoothly
    stripped = re.sub(r"```.*?```", " ", clean, flags=re.S)
    stripped = re.sub(r"[*_`#]+", "", stripped)
    stripped = " ".join(stripped.split())
    if stripped != " ".join(clean.split()):
        flags.append("markdown_stripped")
    clean = stripped

    if len(clean) > max_chars:
        clean = clean[:max_chars].rsplit(" ", 1)[0] + "."
        flags.append("length_capped")

    if not clean:
        clean = "Could you share one concrete example from your project so we can continue?"
        flags.append("empty_fallback")

    return {"text": clean, "flags": flags}
