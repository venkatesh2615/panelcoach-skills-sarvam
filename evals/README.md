# Sarvam PanelCoach Evaluation Suite (`evals/`)

Reproducible evaluation harness following [Sarvam's Evaluating Indian Language ASR guide](https://www.sarvam.ai/blogs/evaluating-indian-language-asr) and Resolution 04's evidence-based learning KPI.

## Coverage (All 11 Voice + All 22 Translation Languages)
1. **`llm_wer` (All 11 Spoken Voice Languages):** Synthesizes technical answers across `en-IN`, `bn-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, and `te-IN` using pinned `bulbul:v4-flash`, transcribes with pinned `saaras:v4` (note: REST `/speech-to-text` uses `od-IN` for Odia while the LiveKit realtime plugin uses `or-IN`), applies **Unicode NFC normalization**, computes hallucination-capped baseline WER/CER (`max 1.0`), and runs a `temperature=0` `sarvam-105b` JSON judge (`reasoning_effort=None`).
2. **`llm_intent_entity` (Voice-Agent Task Fidelity):** Binary **Intent Score (`0/1`)** verifying action & polarity (including negation), plus **Entity Preservation (`0.0–1.0`)** on technical identifiers and numeric thresholds.
3. **`sarvam-translate:v1` (All 22 Scheduled Indian Study-Note Languages):** Translates from `en-IN` into all 22 targets (`as-IN`, `bn-IN`, `brx-IN`, `doi-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ks-IN`, `kok-IN`, `mai-IN`, `ml-IN`, `mni-IN`, `mr-IN`, `ne-IN`, `od-IN`, `pa-IN`, `sa-IN`, `sat-IN`, `sd-IN`, `ta-IN`, `te-IN`, `ur-IN`), checking non-empty Unicode NFC output, numeric preservation (`200`), and latency.
4. **`doc_ai_bench` (olmOCR-style Document AI Check):** Runs live `doc-ai/v1/job/parse` → `/status` → `/results` on synthetic JD & Resume PDFs with line-break hyphen joining, NFC normalization, key-fact recall, and job latency.
5. **`tutor_kpi_eval` (Resolution 04 Paired Teach-Back KPI — Synthetic Pilot):** Executes non-overlapping passage grading across 5 scripted `First Attempt → Teach-Back` pairs (*concrete action*, *why it works*, *how to verify it*).
6. **`guardrails` (Non-Blocking Safety Verification):** Exercises `agent-python/guardrails.py` for PII redaction while keeping technical metrics intact, prompt-injection/score-spoof detection, and secret/markdown scrubbing prior to Bulbul TTS.

## Run Locally
```powershell
.venv\Scripts\python evals\run_sarvam_evals.py
# Bypass SHA-256 disk cache:
.venv\Scripts\python evals\run_sarvam_evals.py --no-cache
```

Outputs:
- [`evals/results/latest.json`](results/latest.json) — structured metrics and per-row judge rationales.
- [`evals/results/report.html`](results/report.html) — standalone HTML dashboard report.

> **Honesty & judge-noise note:** `dataset.json` is a synthetic pilot (`11` voice/intent cases, `22` translation targets, `2` PDFs, `5` paired drills, `3` guardrail checks) for reproducible engineering verification—not a population-scale accuracy or real-user KPI claim. Known raw judge anomalies observed in `latest.json` (kept unedited for transparency): on `te_sql_dedup`, `sarvam-105b` incorrectly described Telugu-script output as Latin script; on `gu_cache_ttl`, `llm_wer` scored `1.0` and `entity_score` `0.25` despite Gujarati script preserving `60`, Redis, cache, and TTL; and `hi_k8s_probe` (`0.8636`) / `od_backup_check` (`0.8421`) scored high `llm_wer` even though their rationales confirmed key entities were preserved. Human review of raw rationales remains essential.

## Collecting Real Learner Pilot Sessions ([`pilot_template.json`](pilot_template.json))

No fabricated or synthetic human rows are stored in `pilot_template.json` (`"sessions": []`). To collect real, consent-based learner evidence across `>= 3` languages and `>= 5` skills:

1. Complete a paired drill (`First attempt → Retry`) in **Skill Studio** (`/learn`).
2. Click **`Export pilot JSON`** next to **Download Skill Card (PNG)**. The exported file contains zero PII (random `anon-<8-hex>` ID, scores, `net_improvement`, `regression` flag, language code, and skill name) with `consent_recorded: false` and `human_reviewer_agrees: null` until explicitly reviewed.
3. Only after obtaining explicit participant consent and independent human review, set `consent_recorded: true` (and optional `unseen_transfer_score` / `human_reviewer_agrees`) and append the entry to `evals/pilot_template.json`.
