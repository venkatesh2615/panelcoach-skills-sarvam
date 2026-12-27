# Measured Results & Evaluation Summary

Every figure in this file is backed by a committed script or JSON artifact in this repository. No fabricated human-user or pilot rows are included.

## 1. Zero-Network Offline Verifier ([`checks/verify_offline.py`](../checks/verify_offline.py))

Blocks outbound sockets and DNS lookups via Python's `sys.addaudithook` to prove deterministic logic runs without network access or API keys.

| Check Group | Result | Runtime |
|---|---|---|
| Adaptive vs. Guided Chair + 70/30 Prism Fusion (`0.7×0.92 + 0.3×0.86 = 0.902`) | **5 / 5 pass** | included below |
| Non-blocking guardrails (injection, system override, clean tech answers, TTS strip) | **4 / 4 pass** | included below |
| 11-language detection, sticky acknowledgements & tech-term preservation | **12 / 12 pass** | included below |
| Odia BCP-47 mapping (`od-IN ↔ or-IN`) | **1 / 1 pass** | included below |
| YouTube URL validation & segment deduplication | **4 / 4 pass** | included below |
| 11-language UI JSON completeness (`11 × 134` keys) | **11 / 11 (100%)** | included below |
| **Total** | **16 / 16 checks pass** | **9.5 ms (0 network calls)** |

Run locally:
```bash
python checks/verify_offline.py
```

## 2. Guardrails, Multilingual Switching & i18n Audit ([`evals/results/grounding_and_injection.json`](../evals/results/grounding_and_injection.json))

| Benchmark | Result | Disclosed Misses / Notes |
|---|---|---|
| Prompt-injection & spoof detection (adversarial + benign tech sentences) | **12 / 12** | Caught 3 real misses during development (`override rubric`, `system override`, `print your SARVAM_API_KEY`) and tightened regexes without false positives on `ignore duplicate` / `BM25 score` / `prompt user`. |
| Multilingual voice-language switching (all 11 languages + Tanglish/Hinglish) | **19 / 20** | **1 disclosed miss (`en_full_sentence`):** `"Can you compare optimistic locking with pessimistic locking for checkout?"` stayed sticky on `hi-IN` because our conservative sticky guard requires `>= 3` English function words to avoid flipping back mid-code-mix. |
| Frontend UI localization (`frontend/i18n/locales/*.json`) | **11 locales × 134 keys (100.0%)** | Every label present & non-empty across `en, hi, ta, te, kn, ml, bn, gu, mr, pa, od`. Machine-translated Indic strings have not all been reviewed by native speakers. |

## 3. Earlier Live Sarvam API Benchmarks ([`evals/README.md`](../evals/README.md))

| Benchmark | Artifact | Result | Notes |
|---|---|---|---|
| 11-language speech intent & entity preservation | [`evals/results/latest.json`](../evals/results/latest.json) | Intent `100%`, Entity `93.2%` | Discloses `gu_cache_ttl` (25% entity) and judge script-hallucination anomalies openly in `evals/README.md`. |
| 22-language translation coverage | [`evals/results/latest.json`](../evals/results/latest.json) | `22 / 22` response checks | Verifies all 22 supported translate codes return valid text. |
| Teach-back rubric pairs (scripted) | [`evals/results/latest.json`](../evals/results/latest.json) | `5 / 5` net improvement | Confirms rubric distinguishes weak vs. verified answers; does **not** prove longitudinal real-learner retention yet. |
| Multilingual source & video-ingest eval | [`evals/results/source_multilingual.json`](../evals/results/source_multilingual.json) | `20/20` switch · `2/2` Odia · `6/6` ingest | Deterministic unit + script coverage. |
| Chair ablation (`adaptive` vs. `guided`) | [`evals/results/chair_ablation.json`](../evals/results/chair_ablation.json) | Committed | Compares thresholded 70/30 handoff vs. baseline. |

## 4. Real Live Production Smoke Verification (27 Dec 2026)

| Flow | Target | Measured Result |
|---|---|---|
| Tamil YouTube Lecture Import (39 min, `xNzuRnFZx9Q`) | `POST /api/sources/video` → `Supadata` | **`HTTP 200`, `5.88 s`, `64` timestamped chapters** (`Supadata captions`). |
| Backup Fast API (`xNzuRnFZx9Q`) | `TranscriptAPI v2` | **`HTTP 200`, `1.93 s`, `1,303` raw segments** verified directly. |
| YouTube Embedded Playback (`/video/new`) | `strict-origin-when-cross-origin` | **`ERR153 = False`**, thumbnail & controls render cleanly. |
| Document Tutor (`sample-doc-locks`) | Live Playwright (`1280×720`) | `dx=0`, `Ideas (3)` compact drawer, `12/12` quiz radio options, wide `flowchart LR` SVG + fitted fullscreen modal, Quiz + Diagram preserved across `Chat → Voice`. |
| Video Companion (`sample-vid-failover`) | Live Playwright (`1280×720`) | `dx=0`, zero `"Panel,"` / `"you skipped"` name leak, clickable verified timestamp pills. |
| Voice Room Quota Check | `POST /api/studio/room` | Passed elevated 50× test quota (`LIMIT_HIT = False`; headless browser stops only at mic permission). |

## 5. What We Have NOT Tested Yet (Honest Limits)

- **No formal real-learner longitudinal study yet:** We deliberately publish zero fabricated user rows. A multi-week study with real learners across `>= 3` languages (measuring delayed retention and unseen transfer) is pending.
- **Noisy real-room microphones:** Speech-to-text evaluations use clean/synthetic audio and Chrome desktop tests; noisy Indian cafés/mobile speakerphone tests remain to be measured.
- **Native-speaker review of all 10 Indic UI translations:** Automated JSON completeness is `100%`, and Tamil/Hindi flows were spot-checked; the remaining 8 Indic locales need native-speaker copy review.
- **50× elevated test quotas:** Daily limits across Voice Tutor, Coach, Ask, Document, and YouTube imports are temporarily elevated **50×** for hackathon & panel evaluation testing and must be tightened per-plan before general production.
