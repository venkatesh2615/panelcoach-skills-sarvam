# Sarvam PanelCoach

**Start with an interview, a document or a lecture. Practise with one multilingual coach, then explain what you learned in your own words.**

Sarvam Year-End Hackathon 2026 · Resolution 04 · Learn a New Skill

[**Try the Live App**](https://sarvam-panelcoach.pages.dev) · [**Meet the sample panel**](https://sarvam-panelcoach.pages.dev/tour) · [**Watch 60s story (EN)**](https://sarvam-panelcoach.pages.dev/tour#film) · [**Hindi (HI)**](frontend/public/coach-story-hi.mp4) · [Start a practice interview](https://sarvam-panelcoach.pages.dev/practice) · [Admin workspace](https://sarvam-panelcoach.pages.dev/admin)

![PanelCoach interactive tour](frontend/public/coach-poster.jpg)

## A customer paid. Where’s the order?

Priya is practising for a backend engineering interview. Her placement officer has set the role, picked three interviewers and defined the rubric. The primary database fails. Priya says, **“I’d switch to the backup.”**

The backup is 850 milliseconds behind. The specialist follows up in Tamil, asking how Priya would verify that the last order arrived. Priya has named an action. She still needs to explain how she would check the result.

In Skill Studio, she can revisit her own words, inspect a failover diagram and practise a stronger explanation. In a new scenario, she checks that every paid railway booking has a confirmed seat. The skill she is practising is **choosing evidence that a system worked**.

The interactive tour (`/tour`) follows a clean 3-zone flow (**Watch** 60s EN/HI story → **Try It Now** live `/api/mcp` exercise → collapsible **Backstage** traces). Its free English exercise matches phrases for action, reasoning and verification. For question-aware feedback, use [Skill Studio](https://sarvam-panelcoach.pages.dev/learn).

## Follow one learner through the unified hub

Google sign-in and guest mode (`name + email` in this browser) both open the **same coaching dashboard** (`/learner`) with a **global 11-language UI picker** (`EN` default → native-script modal switching menus, buttons, and default voice/study language) and three 1-click ways into one grounded voice + chat tutor:

- **Panel Interview (`/practice`):** Three AI interviewers run a live panel with `Prism 70/30` specialist handoff (`N+2` chair rule) and hand your weakest turn (`Q#`) straight to coaching.
- **Document Coach (`/docs/new`):** Upload a PDF/scan/image (Sarvam Document AI, up to 12 pages), paste notes, or dictate via `dictate-v1` — indexed into page citations (`p.#`) with batched `Int8` `embeddinggemma-2` hybrid search (`POST /api/sources/retrieve`, up to 64 chunks).
- **Video Coach (`/video/new`):** Paste a public YouTube link (public captions first, live `GEMINI_API_KEY` Tier 2 Lite audio fallback via HMAC-protected HF ZeroGPU Gradio API, instant `.srt`/`.vtt`/transcript/audio fallback) — indexed into clickable `MM:SS` timestamped passages.
- **Sticky Auto-Language Voice Tutor (`/learn`):** Speak in any of the 11 voice languages; the tutor detects your language, hot-swaps Bulbul TTS + instructions with an `asyncio.Lock()`, and stays in that language until you switch.

1. **Configure a panel.** College placement teams, startups and IT teams can define a role, add a job description, choose interviewers and weight a rubric. [See the editor](docs/admin-panels.jpg).
2. **Run the interview.** In adaptive mode, a supervisor reviews an earlier answer as the lead continues. With a Prism result, the system combines 70% supervisor score and 30% Prism probability. The chair checks the 0.80 threshold, hand request, timing and quotas before assigning a follow-up two turns later. Without Prism, the supervisor score stands alone. Guided mode lets a visitor experience a planned handoff. [See a handoff](docs/specialist.jpg).
3. **Find the gap.** The report connects feedback to an interview turn. A learner can practise by voice or text, ask for a hint, and explain the reasoning again in a different situation.
4. **Review the evidence.** Compare the action, reason and check across attempts. A seven-day plan gives the learner a way to return to the skill. [View a comparison](docs/learning-progress.jpg).

Voice practice supports English and ten Indian languages. Written study notes support 22 Indian languages. The saved language checks measure sample responses. Scoring equivalence across languages and long-term learner outcomes remain open questions.

[60s story (EN)](frontend/public/coach-story.mp4) · [60s story (HI)](frontend/public/coach-story-hi.mp4) · [Narrated 90s overview](docs/demo-90s.mp4) · [Hindi 90s overview](docs/demo-90s-hi.mp4) · [Extended 5m walkthrough](docs/demo-5min.mp4) · [Architecture and local setup](docs/ARCHITECTURE.md)

## Reproducible Sarvam Evaluations ([`evals/`](evals/README.md))

Following [Sarvam’s Evaluating Indian Language ASR guide](https://www.sarvam.ai/blogs/evaluating-indian-language-asr), [`evals/run_sarvam_evals.py`](evals/run_sarvam_evals.py) pins exact models with Unicode **NFC** normalization, `temperature=0` JSON judging, and SHA-256 caching ([`latest.json`](evals/results/latest.json) · [`report.html`](evals/results/report.html)):

| Evaluation (`2026-12-26` live pilot) | Result | Key Finding |
| --- | :---: | --- |
| **All 11 Voice Languages — WER → `llm_wer`** | **`83.5%` → `38.0%`** | Standard WER over-penalizes Indic transliteration (`bn`, `ml`, `mr`, `pa` drop to **`0.0%` `llm_wer`**; `te` `28.6%`; `ta` `55.2%`). |
| **`llm_intent_entity` — Intent / Entity** (`11` voice langs) | **`100%` / `93.2%`** | `11/11` preserved action & polarity; `10/11` hit `100%` entities (`gu-IN`: `0.25` under cross-lingual speaker reuse). |
| **All 22 Study-Note Languages (`sarvam-translate:v1`)** | **`22 / 22` OK** | Every scheduled Indian language returned non-empty NFC text preserving `"200"`. |
| **Document AI (`doc-ai/v1`, JD + Resume PDFs)** | **`100%` recall** | JD `3,922 ms` (`497` chars) · Resume `3,764 ms` (`371` chars). |
| **Resolution 04 Paired Teach-Back KPI** *(5 scripted pairs)* | **`5 / 5` (`100%`)** | Verbatim non-overlapping passage grading moves pairs from `0–33%` → `100%`. |
| **Dictate (`dictate-v1`), Token Factory (`gemma4`, `embeddinggemma-2`) & Guardrails** | **All `200 OK` / `3/3`** | `dictate-v1` (`484 ms`), `embeddinggemma-2` (`125 ms`, `768`-d JD match), `gemma4` audit (`688 ms`) persisted in [`latest.json`](evals/results/latest.json); PII/injection/TTS guardrails `3/3`. |
| **Automated Regression Suite** (`worker/*.test.mjs` + `tests/config.test.mjs` + Python) | **`43 / 43` Worker + `4 / 4` config + `11 / 11` Python** | All 13 JS + 11 Python test files wired in GitHub Actions: D1 CRUD, reviewer sandbox (`admin/samples`), `tutor_agent` cost telemetry, sticky 11-language auto-switch (`tutor_lang.py`), Document/Video chunking & `Int8` hybrid retrieval, Gradio SSE parser, YouTube ingest validation, non-overlapping repeated-phrase grading, `dictate-v1` fallback, and MCP JSON-RPC 2.0. |

> **Cohort Evaluation Export:** After completing a paired drill in **Skill Studio** (`/learn`), click **`Export pilot JSON`** to download an anonymized entry matching [`evals/pilot_template.json`](evals/pilot_template.json) for consent-based learner studies — see [`evals/README.md`](evals/README.md).

---

## Sarvam AI Stack (9 Live Runtime APIs + Dubbing Script + Optional Samvaad)

| Sarvam Product | Exact Model / Endpoint | Role in PanelCoach | Code |
| --- | --- | --- | --- |
| **Sarvam 105B** | `sarvam-105b` | LangGraph planner, interviewer, supervisor, screening, evaluator & tutor | [context.py](agent-python/context.py), [tutor.js](worker/tutor.js) |
| **Token Factory (LLM + Emb)** | `gemma4`, `embeddinggemma-2` | Independent second-opinion score audit + `768`-d JD clause citations | [token_factory.py](agent-python/token_factory.py) |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Concurrent gap probability blended 30% with 105B to trigger `N+2` handoff | [coaching.py](agent-python/coaching.py), [chair.py](agent-python/chair.py) |
| **Saaras v4** | `saaras:v4` | LiveKit streaming STT with plan keyterms & auto language detection | [agent.py](agent-python/agent.py), [tutor_agent.py](agent-python/tutor_agent.py) |
| **Bulbul v4 Flash** | `bulbul:v4-flash` | Mid-room specialist voice & language hot-swap + tutor TTS across 11 langs | [catalog.js](worker/catalog.js), [agent.py](agent-python/agent.py) |
| **Sarvam Dictate** | `dictate-v1` (`/v2/dictate`) | Filler-free technical answer dictation (`or-IN` for Odia) with custom vocabulary | [tutor.js](worker/tutor.js), [studio.tsx](frontend/studio.tsx) |
| **Sarvam Translate** | `sarvam-translate:v1` | Study notes across **22 scheduled Indian languages** + 12 Noto PDF fonts | [languages.js](worker/languages.js), [report.py](agent-python/report.py) |
| **Document AI** | `doc-ai/v1/job/parse` | Async PDF resume & Job Description extraction to Markdown (optional alongside text) | [sarvam.js](worker/sarvam.js), [practice.tsx](frontend/practice.tsx) |
| **Cowork MCP Connector** | JSON-RPC 2.0 `/api/mcp` | 4 live tools (`list_practice_roles`, `get_language_catalog`, `get_skill_gap_rubric`, `grade_teachback`) | [mcp.js](worker/mcp.js) |
| **Content Studio / Dubbing** | `translate` + `bulbul` script | Re-dubs the 90s & 5m demo videos into Hindi, Tamil, Telugu or any cloned voice | [dub_demo_video.py](scripts/dub_demo_video.py) |
| **Voice Agents (Samvaad)** | `/api/voice-agent/call` *(optional)* | Outbound phone-viva adapter (`X-API-Key`); cleanly falls back to LiveKit WebRTC | [voice_agent.js](worker/voice_agent.js) |

**Language coverage:** **11 spoken voice languages** (`en`, `bn`, `gu`, `hi`, `kn`, `ml`, `mr`, `od`, `pa`, `ta`, `te`) + **22 Indian translation targets** (`as` through `ur`, verified in [docs/language-results.md](docs/language-results.md)). Odia uses `or-IN` on LiveKit realtime STT / Dictate v1 and `od-IN` on REST STT/TTS/Translate.

---

## How It Works

```mermaid
flowchart LR
  Setup["JD + Resume<br/>(Text or Document AI)"] --> Plan["Sarvam 105B Planner<br/>+ Keyterms"]
  Plan --> Room["LiveKit Voice Panel<br/>(Saaras v4 + Bulbul v4 Flash)"]
  Room --> Prism["Prism + Chair<br/>(N+2 Specialist Handoff)"]
  Prism --> Audit["gemma4 Audit +<br/>embeddinggemma-2 JD Match"]
  Audit --> PDF["22-Lang Translate +<br/>12-Script PDF Roadmap"]
  PDF --> Tutor["Voice/Chat Tutor<br/>(Dictate v1 + Teach-Back KPI)"]
  Tutor --> MCP["Cowork MCP<br/>/api/mcp"]
```

### Production-Grade Admin Workspace (Zero-Scroll Studio)

Built as a full `100dvh` master-detail platform across Cloudflare Pages, Workers, D1, LiveKit, and Python LangGraph—not a single-prompt POC:

| Persona Library (30+ seeded) | Avatar Studio (Crop / Zoom / Fit) | Practice Panels (Brief + PDF) | Reviews & Audits (Telemetry) |
| --- | --- | --- | --- |
| ![Persona Library](docs/admin-personas.jpg) | ![Avatar Editor](docs/admin-avatar-editor.jpg) | ![Practice Panels](docs/admin-panels.jpg) | ![Reviews and Audits](docs/admin-reviews.jpg) |

---

## Ask AI across the interview and learning journey

Open **Ask AI** in the page controls. Each screen starts with three suggested questions. Ask in your preferred language, follow up, or reply to a particular answer. **New chat** starts with empty conversational memory. **History** reopens or deletes a thread on this screen. On laptops and desktops a right-side dialog dims the current page and keeps its layout intact. On phones it fills the screen. Close it to return to the same form. Long conversations scroll inside the dialog. See the [three-mode coaching plan](docs/unified-coach-review.md). The live assessment has no Ask AI control. Skill Studio keeps its existing tutor.

| Where | Try asking | Tools and limits |
| --- | --- | --- |
| Guest dashboard | Which coach should I start with? | Product guidance without account data |
| Document setup | How do page references work? | File consent, paste and dictation guidance |
| Video setup | What if captions are missing? | Transcript and audio alternatives |
| Home | Can I practise in Tamil? | Product guide, supported languages and published panels |
| Coach tour | Explain the specialist handoff | Tour guide and next steps |
| Practice | Suggest a panel for a junior developer | Select an available role for review |
| Lobby | Will this interview be recorded? | Check invite settings and recording availability before joining |
| Report | How could I improve turn 1? | Read your session's report and expand excerpts |
| Learner dashboard | Make a seven-day plan for SQL | Read recent attempts and the latest linked report, save a plan and open a day in Skill Studio |
| Learner dashboard | Find a Tamil course on replication | Search selected education sites or open a curated search link. Check the teaching language on the destination page |
| Interview setup | Draft a backend interview for Priya | Apply an editable draft. Verify contact details and timing before sending through the existing form |
| Panels | Suggest rubric weights for this panel | Prepare a description, panel roles and four weights totaling 100 |
| Personas | Draft a Tamil database specialist named Kavitha | Check available languages, open the editor and use its portrait and voice controls |
| Reviews | Which turn needs coaching? | Read permitted report evidence and trace details, respecting reviewer masking |
| Audit | Compare costs over the last two weeks | Compare rolling 7- and 30-day scheduled cohorts with preceding periods. Owners can also ask for seven days of assistant usage |
| Learners | Top five learners by mean gain | Compare eligible learners using server-calculated rankings |

### How the assistant works

The [chat component](frontend/AskAI.tsx) calls `POST /api/ask`. A [shared Worker](worker/ask.js) selects tools by screen, checks the current session and reuses existing read endpoints. The [tool library](worker/ask-tools.js) ranks a curated FAQ by keyword and screen, extracts up to eight recent interview turns or one requested turn, and computes analytics. Each answer uses one Sarvam 105B request with a 650-token output limit, or 1,200 in Detailed mode. Responses arrive together. Activity lists tool actions.

- **Control.** The model can propose structured drafts. The Worker checks allowed fields and the user decides whether to apply them. Normal save, invite and consent controls remain in place. Assisted sends reuse the originating reply ID to avoid duplicate invitations on retry. Review the existing interview if delivery is uncertain.
- **Data.** Questions, recent exchanges and selected page data go to Sarvam. Avoid secrets and unnecessary personal details. Optional Tavily or Serper search receives a predefined topic and language. Search results are restricted to approved HTTPS destinations. No arbitrary model-provided URL is fetched.
- **Memory.** [D1 schema](worker/learners.sql) stores scoped titles and expiry in `ask_threads`, questions, replies, excerpts and ratings in `ask_turns`, one current plan per learner in `ask_plans`, and invitation deduplication records in `ask_invites`. Threads are scoped by identity, role, screen and applicable interview. Guests use a random tab session ID. History lists the latest 40 threads. Each holds up to 40 exchanges. Only the last six exchanges with bounded text, plus an explicitly referenced reply, return to the model with freshly read context.
- **Retention.** Signed-in chats expire after 30 days of inactivity. Guest, lobby and candidate report chats expire after 24 hours. History requests clean up expired threads in batches of 100. Deleting a thread removes its turns. Saved plans, invitation records and operational metrics are independent.
- **Cost and feedback.** Open the gauge on a reply or chat for token counts, reported cache reads, elapsed time and estimated INR. Search fees are excluded and partial estimates flagged. `ask_runs` records run ID, time, surface, tool activity, model, usage when available, duration, status and cost without message text. Match a reply's trace ID to a run. Rate answers with thumbs up or a reason for thumbs down. Ask AI defaults to 30 sends per guest network bucket or 150 per signed-in account daily. The Worker setting `TEST_HIGH_QUOTAS=1` enables 50× limits for isolated load testing across Ask AI, tutoring, source imports and other metered routes. Leave it unset for public traffic.

### Local setup and checks

Use the existing Worker secrets including `SARVAM_API_KEY` and `JWT_SECRET`. Optionally configure `TAVILY_API_KEY` or `SERPER_API_KEY` on the Worker. For an existing local D1 database run the following from the project root after the base schema is installed.

```sh
cd worker
npx wrangler d1 execute sarvam-interview-db --local --file=learners.sql
cd ..
node --test worker/ask.test.mjs
npm run build --prefix frontend
```

The [assistant tests](worker/ask.test.mjs) use SQLite fixtures and simulated providers to check access, history, memory limits, expiry, feedback, cost arithmetic, search filtering, drafts, saved plans, retry handling and quotas. They exercise application behavior. Model answer quality and language accuracy still need review against real examples.

For an optional [live evaluation](evals/ask-live.mjs), run `node --env-file=.env evals/ask-live.mjs --live` from the repository root. This makes seven paid model requests using synthetic data and can call a configured search provider. It checks response structure, expected fields and metering. It prints latency and estimated model cost and exits with an error if a check fails. No invitation is sent.

## Quick Local Run

```sh
git clone https://github.com/venkatesh2615/panelcoach-skills-sarvam.git
cd panelcoach-skills-sarvam
npm ci --prefix worker && npm ci --prefix frontend
python -m pip install -r agent-python/requirements.txt
npm run build --prefix frontend
```

Full environment keys, D1 schema setup, seed data (`30` personas / `10` panels / `18` learners / `30` audits), CI workflows, cost telemetry, guardrails, and dubbing instructions live in [**docs/ARCHITECTURE.md**](docs/ARCHITECTURE.md).

---

## Deployment and access

The admin workspace includes role-based access, reviewer isolation, cost tracking and guardrails. The public preview exposes the sample tour, guest practice, Skill Studio and a read-only panel preview. Sign-in enables saved progress. Teams evaluating a rollout should review access, recording policies and assessment quality for their own use case.

### Known Limits

- **Cross-lingual speakers & judge noise:** Eight regional voice codes (`te`, `kn`, `ml`, `mr`, `bn`, `gu`, `pa`, `od`) reuse cross-lingual Bulbul speakers. Raw `latest.json` preserves observed `sarvam-105b` judge anomalies (`te_sql_dedup` script rationale, `gu_cache_ttl` `entity_score: 0.25`, `hi_k8s_probe` / `od_backup_check` `llm_wer`) transparently — see [`evals/README.md`](evals/README.md).
- **Localized reserve phrases:** Hand-written intervention intros and reserve prompts cover `en-IN`, `hi-IN`, and `ta-IN` with safe English fallback for the other 8 voice languages.
- **Pilot scale:** `evals/dataset.json` is a benchmark suite (`11` voice, `22` translate, `2` PDFs, `5` paired drills, `3` guardrails). Use Skill Studio's anonymized `Export pilot JSON` button with [`evals/pilot_template.json`](evals/pilot_template.json) to log cohort sessions over time.
- **Optional Samvaad & R2:** Outbound phone-viva calls require `SARVAM_VOICE_AGENT_API_KEY` + `APP_ID`; browser LiveKit voice runs without them. Composite recording defaults off unless R2 is bound.
- **Coaching scope:** Practice scores support guided learning and human review—they are not accredited qualifications or automated hiring decisions.

<div align="center">
  MIT License · Built with Sarvam AI, LiveKit, LangGraph, React & Cloudflare Workers · <a href="SECURITY.md">Security</a> · <a href="docs/ARCHITECTURE.md">Architecture</a>
</div>
