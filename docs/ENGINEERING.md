# Engineering Notes: Deterministic Firewalls & Resilience

PanelCoach follows one core rule: **models suggest; deterministic code checks and enforces.**

## 1. Deterministic Guardrails Between Models and Users

| Boundary | Model Role | Code Firewall |
|---|---|---|
| Specialist intervention | `sarvam-105b` supervisor + `sarvam-prism` probability | [`chair.py`](../agent-python/chair.py) enforces `0.7 × supervisor + 0.3 × prism >= 0.80`, `raise_hand == True`, `N+2` turn spacing, max 2 interventions per specialist, and explicit separation of `adaptive` vs. `guided` demo modes. |
| Teach-back rubric scoring | `sarvam-105b` proposes quote passages | [`worker/tutor.js`](../worker/tutor.js) validates **non-overlapping verbatim substring spans** inside the learner's actual answer. Reused or hallucinated spans count as `0`. |
| Source citations (PDF / YouTube) | `sarvam-105b` cites `[p.#]` / `[MM:SS]` | [`worker/sourceChunks.js`](../worker/sourceChunks.js) `quoteInChunks()` checks references against actual indexed chunks before showing verified green pills. |
| Prompt injection & PII | Untrusted user text / transcripts | [`guardrails.py`](../agent-python/guardrails.py) redacts email, Indian phone, Aadhaar-shaped 12-digit IDs, PAN, and secret tokens; flags injection/override attempts non-blockingly; strips markdown/env names before `bulbul:v4-flash` TTS. |
| Speech-to-text & TTS code mismatch | `saaras:v4` vs. `bulbul:v4-flash` | [`tutor_lang.py`](../agent-python/tutor_lang.py) maps Odia cleanly (`or-IN ↔ od-IN`), applies sticky tech-term guards, and preserves the initial speaker slot on mid-room switches. |
| Chat ↔ Voice state integrity | LiveKit WebRTC + REST Studio | [`LiveTutor.tsx`](../frontend/LiveTutor.tsx) & [`studio.tsx`](../frontend/studio.tsx) sync full conversation history including interactive `QuizCard` and `MermaidDiagram` payloads; compacted source payloads stay well under the `48 KB` room metadata cap. |

## 2. Fast → Slow YouTube Ingestion Waterfall

YouTube routinely blocks datacenter IPs (such as Hugging Face ZeroGPU). PanelCoach resolves transcripts from fastest edge API to slowest audio fallback:

1. **D1 cache** (signed-in users, 0 credits, `< 50 ms`)
2. **Supadata (`mode=native`)** — Cloudflare Worker edge, no IP block, ~2–6 s with exact ms timestamps
3. **TranscriptAPI v2** — fast backup API, ~1.5–3 s with exact timestamps
4. **HF Space Python bridge** (HMAC-SHA256 signed `ts:hex`, 2-min TTL): `youtube-transcript-api` → `youtubei/v1/player` → `yt-dlp` subs-only → **Gemini Lite audio** (handles uncaptioned videos up to 2 hours)
5. **User recovery card**: paste transcript or upload `.srt` / `.vtt` (handles UTF-8 BOM, inline `<c>` tags, and rolling duplicates)

## 3. Redacted Session Receipt (`panelcoach-receipt/1`)

Inside Skill Studio's **Skill check** sidebar, **Who ran live** records every real API call (`step`, `provider`, `model`, `endpoint`, `latency_ms`, `status`, `lang`) and exports a downloadable JSON receipt with **zero** learner transcripts, prompts, uploaded documents, audio, or API keys.

## 4. Security & Privacy Boundaries

- All Sarvam, Supadata, TranscriptAPI, Gemini, and LiveKit secrets stay server-side in Cloudflare Worker Secrets / HF Space Secrets.
- Reviewer workspaces are sandboxed separately from production D1 tables.
- YouTube embeds use `youtube-nocookie.com` with `referrerPolicy="strict-origin-when-cross-origin"` (fixing YouTube Error 153 while preserving minimal referrer disclosure).
- Daily rate and quota limits are **temporarily elevated 50×** for hackathon & panel evaluation testing (documented in `worker/index.js`, `worker/tutor.js`, `worker/sources.js`, and `worker/ask.js`). Tighten per-plan before general production.
