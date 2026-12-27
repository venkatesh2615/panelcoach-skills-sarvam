# Sarvam PanelCoach Evaluation Suite (`evals/`)

Production evaluation harness separating **deterministic code tests**, **zero-network offline gates**, **Sarvam model evals**, and **multi-agent behavior evals** — following [Sarvam's Evaluating Indian Language ASR guide](https://www.sarvam.ai/blogs/evaluating-indian-language-asr) and honest failure-reporting practices.

## 1. Repository Separation: `tests/` vs. `checks/` vs. `evals/`

| Directory | Purpose | Network / API Key | Pass / Fail Semantics |
|---|---|---|---|
| **`tests/`** & `worker/*.test.mjs` | Unit, API, security, D1 CRUD, and Playwright browser tests (*does the code work?*) | None (mocked fixtures / local browser) | Binary (`pass` / `fail`) |
| **`checks/`** (`verify_offline.py`) | Zero-network smoke gate blocking sockets & DNS via `sys.addaudithook` (*can anything secretly phone home?*) | Blocked (`0` network calls) | Binary (`16/16` in `9.5 ms`) |
| **`evals/`** (this folder) | **Model Evals** & **Agent Evals** measuring accuracy, grounding, safety, language fidelity, and policy ablations (*is the AI accurate, grounded & safe?*) | Mixed (clearly tagged below) | Metrics, F1, WER, disclosed misses |

---

## 2. Evaluation Index (Model Evals vs. Agent Evals)

### A. Model Evaluations (Sarvam API Quality)

| Eval Script | Target Models / Scope | Network | Artifact | Latest Headline Result |
|---|---|---|---|---|
| [`run_sarvam_evals.py`](run_sarvam_evals.py) | **`saaras:v4` + `bulbul:v4-flash`** (`llm_wer`, `llm_intent_entity` across all 11 voice languages) | Live Sarvam API (SHA-256 cached) | [`latest.json`](results/latest.json) · [`report.html`](results/report.html) | `83.5% → 38.0%` `llm_wer` · Intent `100%` · Entity `93.2%` |
| [`run_sarvam_evals.py`](run_sarvam_evals.py) | **`sarvam-translate:v1`** (all 22 scheduled Indian study-note languages) | Live Sarvam API | [`latest.json`](results/latest.json) | `22 / 22` NFC non-empty, numeric `"200"` preserved |
| [`run_sarvam_evals.py`](run_sarvam_evals.py) | **`doc-ai/v1`** (olmOCR-style JD & Resume PDF parse jobs) | Live Sarvam API | [`latest.json`](results/latest.json) | `100%` key-fact recall (`3.8–3.9 s`) |
| [`ask-live.mjs`](ask-live.mjs) | **`sarvam-105b`** Ask AI live smoke & tool-grounding check | Live Worker API | Console output | Manual live probe |

### B. Agent Evaluations (Decision Gates, Guardrails, Multilingual Control & Grounding)

| Eval Script | What It Evaluates | Network | Artifact | Latest Headline Result |
|---|---|---|---|---|
| [`ablation_chair.py`](ablation_chair.py) | **`105B only`** vs. **`70% 105B + 30% Prism`** specialist handoff policy | Offline (synthetic fixtures) | [`chair_ablation.json`](results/chair_ablation.json) | `F1: 0.5455 → 1.0000` *(synthetic calibration fixtures; see disclaimer inside JSON)* |
| [`grounding_and_injection_eval.py`](grounding_and_injection_eval.py) | Prompt-injection / secret-probe / score-spoof guardrails + 11-lang sticky switching + `11 × 134` i18n completeness | Offline (`0` calls) | [`grounding_and_injection.json`](results/grounding_and_injection.json) | Guardrails **`12 / 12`** · Switching **`19 / 20`** *(1 disclosed miss)* · i18n **`100.0%`** |
| [`source_multilingual_eval.py`](source_multilingual_eval.py) | Cross-language detection, Odia `or-IN ↔ od-IN` mapping, and video-ingest URL/dedup cases | Offline (`0` calls) | [`source_multilingual.json`](results/source_multilingual.json) | `20 / 20` switch · `2 / 2` Odia · `6 / 6` video ingest |
| [`run_sarvam_evals.py`](run_sarvam_evals.py) | Paired **Teach-Back Rubric KPI** (5 scripted *First Attempt → Teach-Back* pairs) | Offline / cached | [`latest.json`](results/latest.json) | `5 / 5` net improvement *(synthetic pairs)* |
| [`run_all_offline.py`](run_all_offline.py) | Orchestrates `checks/verify_offline.py` + all offline agent evals into one scorecard | Offline (`0` calls) | [`offline_summary.json`](results/offline_summary.json) | `4 / 4` suites pass |

---

## 3. Reproducible Commands

```bash
# Run ALL zero-network offline checks & agent evals (one command, zero API keys):
python evals/run_all_offline.py

# Run individual offline evals:
python checks/verify_offline.py
python evals/ablation_chair.py
python evals/source_multilingual_eval.py
python evals/grounding_and_injection_eval.py

# Run full live Sarvam model eval suite (requires SARVAM_API_KEY):
python evals/run_sarvam_evals.py
python evals/run_sarvam_evals.py --no-cache
```

*(CI runs `python checks/verify_offline.py` plus the full Python, Worker, and Frontend suites automatically on every push via [`.github/workflows/`](../.github/workflows/).)*

---

## 4. Disclosed Anomalies & Scope Notes (Unedited)

- **Raw `sarvam-105b` judge anomalies in [`latest.json`](results/latest.json):** Preserved verbatim from the live run — on `te_sql_dedup`, the judge incorrectly described Telugu-script output as Latin script; on `gu_cache_ttl`, `llm_wer` scored `1.0` and `entity_score` `0.25` despite Gujarati script preserving `60`, Redis, cache, and TTL; and `hi_k8s_probe` (`0.8636`) / `od_backup_check` (`0.8421`) scored high `llm_wer` even though their rationales confirmed key entities were preserved. Human review of raw rationales remains essential.
- **Disclosed sticky-language miss in [`grounding_and_injection.json`](results/grounding_and_injection.json):** `en_full_sentence` (`"Can you compare optimistic locking with pessimistic locking for checkout?"`) remained sticky on `hi-IN` because our conservative guard requires `>= 3` English function words to avoid flipping prematurely during Hinglish/Tanglish code-mixing.
- **Synthetic vs. live data:** `chair_ablation.json` (`n=12`) verifies decision-gate mechanics on synthetic calibration fixtures, and `pilot_template.json` holds **zero fabricated human rows**. Longitudinal real-learner outcomes across `>= 3` languages remain pending.

---

## 5. Collecting Anonymized Real Learner Sessions ([`pilot_template.json`](pilot_template.json))

1. Complete a paired drill (`First attempt → Retry`) in **Skill Studio** (`/learn`).
2. Click **`Export pilot JSON`** — zero PII (random `anon-<8-hex>` ID, scores, `net_improvement`, `regression` flag, language code, and skill name), defaulting `consent_recorded: false` and `human_reviewer_agrees: null`.
3. Only after explicit participant consent and independent human review, update those fields and append to `evals/pilot_template.json`.
