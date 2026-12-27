# PanelCoach Architecture, Deployment & Governance

Deep technical reference separated from the top-level [README](../README.md) so judges get the product story in 60 seconds and engineers get full operational clarity here.

## System Architecture

```mermaid
flowchart TD
  A[Admin & Learner React App] -->|Service binding| W[Cloudflare Worker]
  W --> DB[(D1 SQLite)]
  W -. Optional .-> R[(R2 Media)]
  W -. Optional .-> E[Resend Email]
  W -->|PDF upload| D[Sarvam Document AI]
  W -->|Clean dictation| DT[Sarvam Dictate v1]
  W -->|JSON-RPC 2.0| MCP[/api/mcp Cowork Connector/]
  W -. Optional X-API-Key .-> VA[Samvaad Voice Agents]
  W -->|Room JWT| B[Browser WebRTC]
  B <--> L[LiveKit Room]
  L <--> G[Python LangGraph Agent]
  G --> STT[Saaras v4 Streaming]
  G --> LLM[Sarvam 105B]
  G --> PR[Sarvam Prism]
  G --> TF[Token Factory: gemma4 + embeddinggemma-2]
  G --> TTS[Bulbul v4 Flash]
  G --> TR[Sarvam Translate v1]
  G --> PDF[fpdf2 Roadmap · 12 Noto Scripts]
```

## Multi-Layer Real-Time Guardrails

| Layer | Mechanism | Code |
| --- | --- | --- |
| **`saaras:v4` transcripts** | Non-blocking PII & secret redaction (email, `+91`/10-digit phones, Aadhaar-shaped IDs, PAN, tokens) preserving engineering numbers (`200ms`, `12k RPS`, `10s`). | [guardrails.py](../agent-python/guardrails.py) |
| **`sarvam-105b` & `sarvam-prism`** | Prompt-injection & score-spoof flagging (`guardrail` audit event without killing sessions), untrusted-data framing, `N+2` chair quotas, max 2 interventions per specialist, repetition screen + English-safe reserve questions. | [agent.py](../agent-python/agent.py), [chair.py](../agent-python/chair.py) |
| **Token Factory audit** | Independent `gemma4` second-opinion rubric check + `embeddinggemma-2` (768-d) JD clause citation matching on the weakest scored turn, rendered in both the web scorecard and PDF roadmap. | [token_factory.py](../agent-python/token_factory.py), [report.py](../agent-python/report.py) |
| **`bulbul:v4-flash` output** | Pre-TTS scrubbing of config/secret names, stray markdown/code fences, spoken length capping, empty-response recovery. | [guardrails.py](../agent-python/guardrails.py) |
| **Teach-back grading** | Requires exact captured STT match + learner permission; server verifies non-overlapping verbatim evidence spans (overlapping/unmatched spans score `0`). | [tutor.js](../worker/tutor.js), [tutor_agent.py](../agent-python/tutor_agent.py) |
| **Document & avatar uploads** | Magic-byte `%PDF-` + 8 MB cap, no blind retry on ambiguous `doc-ai/v1/job/parse` failures, 12,000-char JD+PDF cap, strict avatar allowlist (`<=120 KB`). | [index.js](../worker/index.js), [sarvam.js](../worker/sarvam.js) |
| **Edge API & RBAC** | Atomic D1 `20 req/min/IP` rotating HMAC burst cap (`Retry-After`) covering `paidPost`, `admin/interviews`, and `sources/*`, `40/min` rolling per-room LLM cap, short-lived HMAC-SHA256 tokens (`ts:hex`, 2-min TTL) for HF ZeroGPU `/gradio_api/call/ingest_video`, Google OIDC (`PKCE`, state, nonce, hashed 7-day sessions), owner/reviewer redaction (including `guardrail`, `verification`, `jd_grounding`, `dictate`, `language_switch`). | [burst.js](../worker/burst.js), [sources.js](../worker/sources.js), [reviewer.js](../worker/reviewer.js), [learners.js](../worker/learners.js) |

## Cost Telemetry & Pricing Snapshots

`worker/cost.js` prices every Sarvam event idempotently by event ID and stores the applied rate snapshot on each row in `agent_events`:

- `sarvam-105b`: ₹10 / 1M input · ₹0.25 / 1M cached · ₹25 / 1M output
- `sarvam-prism`: ₹4 / 1M input
- `gemma4`: ₹35 / 1M input · ₹90 / 1M output
- `embeddinggemma-2`: ₹2 / 1M input (estimated)
- `saaras:v4` / `dictate-v1`: ₹0.49 / 60s
- `bulbul:v4-flash` / `sarvam-translate:v1`: ₹2 / 1,000 chars
- `Document AI`: ₹0.50 / page

Estimates exclude GST, credits, and standalone voice previews. Skill Studio requests (`review`, `hint`, `retry`, `dictation`, `dictate`, `scenario`, `read`) are tracked as daily UTC operational counts inside D1 `limits` and are excluded from per-interview `agent_events` INR totals.

## Reviewer Sandbox Isolation

The `SUPER_ADMIN_EMAIL` account owns production D1 tables and controls `Open / Close reviewer access`. When reviewer access is open, unauthenticated guests can browse redacted interview lists/timelines (read-only, zero PII), and signed-in non-owner reviewers are strictly routed into per-reviewer sandbox storage (`reviewer_items` via `worker/reviewer.js`) for `POST`/`GET` on personas, panels, and sample interviews (`admin/samples`). `admin/personas/delete` and paid `admin/parse` return `403` for non-owners. Redacted review timelines expose metrics/cost events only (`document_parse`, `guardrail`, `verification`, `jd_grounding`, `dictate`, `llm`, `tutor_connected`, `tutor_ended`, `language_switch`) and omit candidate PII, free text, PDFs, and recordings.

## Local Setup

Requires Node 22+, Python 3.11/3.12, Wrangler, and `fonts-noto-core` on Linux for all 12 Noto Indic script families (`Tamil`, `Devanagari`, `Telugu`, `Malayalam`, `Kannada`, `Bengali`, `Gujarati`, `Gurmukhi`, `Oriya`, `MeeteiMayek`, `OlChiki`, `Arabic`/`Naskh`).

```sh
npm ci --prefix worker
npm ci --prefix frontend
python -m venv .venv
python -m pip install -r agent-python/requirements.txt
npm run build --prefix frontend
```

Configure `worker/.dev.vars` (`SITE=http://localhost:5173`, `JWT_SECRET`, `AGENT_KEY`, `SARVAM_API_KEY`, `LIVEKIT_*`, `GOOGLE_CLIENT_ID/SECRET`, `SUPER_ADMIN_EMAIL`) and root `.env` (`CF_WORKER_URL=http://localhost:8787`, matching `AGENT_KEY`, `SARVAM_API_KEY`, `LIVEKIT_*`, optional `TAVILY_API_KEY` / `SERPER_API_KEY`, optional `SARVAM_VOICE_AGENT_API_KEY` / `SARVAM_VOICE_AGENT_APP_ID`).

Apply D1 schemas inside `worker/`:
```sh
npx wrangler d1 execute sarvam-interview-db --local --file schema.sql
npx wrangler d1 execute sarvam-interview-db --local --file learners.sql
npx wrangler d1 execute sarvam-interview-db --local --file reviewers.sql
npx wrangler d1 execute sarvam-interview-db --local --file tutor-rooms.sql
npx wrangler d1 execute sarvam-interview-db --local --file sources.sql
npx wrangler dev --port 8787
```

Seed the synthetic Admin review dataset (30 custom personas across 11 languages, 10 custom panels, 18 learners, 30 end-to-end interviews, 188 telemetry events):
```sh
node scripts/seed_admin_demo.mjs --db .local/admin_demo.sqlite
# Remove only demo-* rows:
node scripts/seed_admin_demo.mjs --db .local/admin_demo.sqlite --clean
```

Run frontend & Python agent in separate terminals:
```sh
npm run dev --prefix frontend -- --port 5173
.venv/Scripts/python.exe agent-python/agent.py dev   # Windows (or .venv/bin/python on macOS/Linux)
```

## Verification Suite

```sh
npm run build --prefix frontend
node --test worker/schema.test.mjs worker/learners.test.mjs worker/invites.test.mjs \
  worker/window.test.mjs worker/cost.test.mjs worker/tutor.test.mjs \
  worker/sarvam.test.mjs worker/burst.test.mjs worker/languages.test.mjs \
  worker/admin-crud.test.mjs worker/mcp.test.mjs worker/ask.test.mjs worker/sources.test.mjs tests/config.test.mjs
python agent-python/test_answers.py
python agent-python/test_chair.py
python tests/test_context.py
python tests/test_report.py
python tests/test_resources.py
python tests/test_provider.py
python tests/test_guardrails.py
python tests/test_token_factory.py
python tests/test_kpi_metrics.py
python tests/test_tutor_lang.py
python tests/test_video_ingest.py
python evals/run_sarvam_evals.py
```

## Dubbing & Voice Cloning Workflow

Every narration segment is stored in `scripts/narration_90s.json` and `scripts/narration_5min.json`. Re-dub the video into any of Sarvam's voice languages or swap in your own Content Studio cloned voice ID:

```sh
python scripts/dub_demo_video.py \
  --manifest scripts/narration_90s.json \
  --video docs/demo-90s.mp4 \
  --lang ta-IN \
  --voice <your_cloned_or_bulbul_voice_id> \
  --out docs/demo-90s-ta.mp4
```

## Cloud Deployment

1. Set D1 database ID, `SITE`, `FROM`, and `HF_PYTHON_BACKEND_URL` in `worker/wrangler.toml`, apply all 5 `.sql` schemas (`schema.sql`, `learners.sql`, `reviewers.sql`, `tutor-rooms.sql`, `sources.sql`) with `--remote`, configure secrets via `wrangler secret put`, and run `wrangler deploy`.
2. Deploy `agent-python/` to your Hugging Face Gradio Space root (preserving `packages.txt`, `requirements.txt`, `app.py`, `video_ingest.py`, and `tutor_lang.py`), and set optional `GEMINI_API_KEY` in Space Secrets for Tier 2 YouTube Lite audio fallback via `/gradio_api/call/ingest_video`.
3. Run `npm run build && wrangler pages deploy dist --project-name sarvam-panelcoach --branch main` inside `frontend/`.
4. Verify `/api/agent-health` returns `200`.

## Google Access for Reviewers

See **Reviewer Sandbox Isolation** above for exact owner vs. reviewer boundaries and redacted telemetry rules.
