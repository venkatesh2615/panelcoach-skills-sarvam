# Sarvam PanelCoach

[Review the app on laptop and phone](docs/responsive-review.md) · [Responsive test results](docs/responsive-review.md#test-coverage) · [Try the live app](https://sarvam-panelcoach.pages.dev)

**PanelCoach is an AI-native multilingual learning platform that discovers what you don't know, teaches you through your own material, and verifies what you can now explain independently.**

Three connected learning modes — **Mock Panel Interviews**, **Document Coach (PDF / scans / notes)**, and **Video Coach (YouTube lectures / `.srt` / `.vtt`)** — powered by one sticky voice-and-chat coach across **English and 10 Indian voice languages** (`22` languages for translated study notes & reports).

- **Discover what you don't know:** A 3-person AI interview panel finds exact gaps in your reasoning using `Sarvam 105B` + `Sarvam Prism` (`70/30` specialist handoff).
- **Teach through your own material:** Upload any PDF (Sarvam Document AI) or paste any public YouTube link (`Supadata → TranscriptAPI → HF → Gemini`) to study interactively with clickable `[p.#]` / `[MM:SS]` citations, stepper **Quizzes**, and expandable **Mermaid** diagrams.
- **Verify independent understanding:** Explain the concept back in your own language — deterministic non-overlapping span grading checks your concrete action, reasoning, and verification before issuing a **Who ran live** redacted receipt.

[![Interview agent tests](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/agent.yml/badge.svg)](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/agent.yml)
[![Frontend checks](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/frontend.yml/badge.svg)](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/frontend.yml)
[![Worker tests](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/worker.yml/badge.svg)](https://github.com/venkatesh2615/panelcoach-skills-sarvam/actions/workflows/worker.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0d9488.svg)](LICENSE)
![11 Voice Languages](https://img.shields.io/badge/Voice_Languages-11-2dd4bf)
![22 Study Languages](https://img.shields.io/badge/Study_Languages-22-0ea5e9)

[**Open the live app**](https://sarvam-panelcoach.pages.dev) (no login needed) · [**Watch the 2½-minute tour**](https://sarvam-panelcoach.pages.dev/tour#film) · [**Measured Results**](docs/RESULTS.md) · [**Engineering & Firewalls**](docs/ENGINEERING.md) · [**Sarvam Ecosystem Map**](docs/SARVAM_ECOSYSTEM.md)

| 1. Multilingual Home | 2. Calm Document Tutor | 3. Stepper Quiz + Receipt | 4. Expandable Mermaid LR | 5. Tamil YouTube (`5.88s`) |
| :---: | :---: | :---: | :---: | :---: |
| ![Home screen](docs/shots/home.jpg) | ![Document Tutor](docs/shots/doc-tutor.jpg) | ![Quiz and live receipt](docs/shots/quiz-receipt.jpg) | ![Mermaid diagram](docs/shots/mermaid-lr.jpg) | ![Tamil YouTube lecture](docs/shots/youtube-tamil.jpg) |

*Real production screenshots captured from [`sarvam-panelcoach.pages.dev`](https://sarvam-panelcoach.pages.dev) on 27 Dec 2026.*

---

## One coach across three starting points

Choose a panel, document or lecture from the learner dashboard. Start from an interview turn, page, timestamp or untimed segment. Explain the concept in your own words, then retry the same question. The comparison shows which criteria changed and links credited phrases to your answers. The original interview result remains unchanged.

### Where AI helps on each page

[Explore the agent guide](docs/agents.md) · [Page permissions and example prompts](docs/agents.md#ask-ai-page-by-page) · [Tutor tools](docs/agents.md#nine-live-tutor-tools) · [Safety and evaluation](docs/agents.md#guardrails-and-evaluation)

**One Ask AI assistant serves 15 page contexts.** The interview has **three panel personas** directed by a chair. **One tutor** works across interview practice, documents and lectures, with **nine live voice tools**. These counts describe different responsibilities. Each Ask AI context shares the same service and has its own allowed data and actions.

Starter questions rotate across 11 languages on opening the drawer or starting a new chat. Each lesson opens in live voice. Choose **Switch to chat** to type or dictate instead.

```mermaid
flowchart LR
  A["Ask AI · 15 contexts"] --> B["7 guidance contexts<br/>FAQ, roles and device help"]
  A --> C["2 personal contexts<br/>Dashboard and report"]
  A --> D["6 admin contexts<br/>Drafts, reviews and analytics"]
  B --> E["Panel interview<br/>3 personas"]
  E --> F["Report with answer evidence"]
  F --> G["One tutor<br/>Chat, dictation and live voice"]
  C --> G
  H["Document pages or lecture segments"] --> G
  G --> I["Teach back, retry and compare"]
  D --> J["Human reviews and submits changes"]
```

For example, Ask AI can help a learner choose a role and check their microphone. **Lobby help closes when the interview starts.** Afterward the learner can open a missed question, ask for a practice plan and try again with the tutor. An administrator can prepare a panel or invitation and review the fields before saving or sending.

| Ask AI on the dashboard | Tutor with a lecture | Admin audit assistant |
| --- | --- | --- |
| [![Learner assistant](docs/responsive/learner-ask-1366.png)](docs/agents.md#ask-ai-page-by-page) | [![Lecture study guide](docs/responsive/lecture-1366.png)](docs/agents.md#one-tutor-three-modes) | [![Audit assistant](docs/responsive/audit-ask-1366.png)](docs/agents.md#admin-workspace) |

### Context, memory and observability

The server authorizes the role, surface and selected record before preparing a model request. Ask AI includes up to six recent complete exchanges plus the requested reply reference, trimming whole low-priority items when needed. New chat starts fresh. Threads are capped at 40 questions. Signed-in threads expire after 30 inactive days, with 24-hour windows for guests, lobby and report. D1 stores threads, turns, run metrics, saved plans and invitation receipts. Guest learning materials use browser storage.

The tutor uses task-specific instructions and bounded source excerpts. Grading isolates the current answer from prior scores and coaching. A valid anchor confirms that the selected reference exists. It cannot guarantee every model interpretation is correct. Check the original material.

Ask AI exposes per-turn and conversation usage. The tutor receipt reports provider calls, retries, elapsed time and estimated rupees where available. Missing usage remains visible. `COACH_METRICS=1` enables structured tutor summaries with a trace ID and no transcript. The estimates use the rates in `worker/cost.js` and may differ from invoices.

### Temporary reviewer capacity

Production uses ordinary limits by default. A time-boxed review can triple eligible request limits with `REVIEW_UNTIL` (UTC timestamp), `REVIEW_IDS` (comma-separated learner IDs), `REVIEW_DAILY_PAISE` and `REVIEW_RESERVE_PAISE` (positive integers). Configure the reservation conservatively for the most expensive allowed request. It caps reserved capacity and does not enforce an upstream billing limit. Configure provider spending controls separately. Optional guest tickets require a separate `REVIEW_TICKET_SECRET` and a signed, short-lived, secure `__Host-pc-review` cookie. A ticket grants no workspace privileges. Keep `TEST_HIGH_QUOTAS` disabled on public deployments.

### Repeatable release checks

Use the pinned Node version, install both lockfiles and build the frontend. The local preview uses an in-memory database and synthetic identities. It never needs production account credentials. The viewport suite checks 16 routes across 12 sizes, including 1366×620 and 1280×620. Studio, live interview and admin workspaces use bounded panes. Reading and setup pages can grow vertically. Pick System, Light or Dark in the header.

```sh
node --experimental-strip-types --test worker/*.test.mjs frontend/AskStream.test.mjs tests/config.test.mjs
python evals/run_all_offline.py
node tests/coach_preview.mjs
# In another terminal with Playwright and Chromium installed
python tests/coach_viewports.py
python tests/tutor_retry_browser.py http://127.0.0.1:5277
```

The opt-in `node --env-file=.env tests/coach_live.mjs --live` exercises real paid Sarvam calls with synthetic interview answers, a one-page PDF, a timestamped transcript and speech synthesis/transcription. Run the viewport suite first to generate the PDF. Keep local session files and screenshots out of source control.


## 60-Second Judge Walkthrough (No Login, No Microphone)

1. **Try the Home Screen:** Open [sarvam-panelcoach.pages.dev](https://sarvam-panelcoach.pages.dev). Switch the top-center language selector (`EN`) to **தமிழ்**, **हिन्दी**, **ଓଡ଼ିଆ**, or any of **11 languages** — the full UI updates instantly.
2. **Open a Grounded Document Coach (0 setup):** Click [`/learn?source=sample-doc-locks`](https://sarvam-panelcoach.pages.dev/learn?source=sample-doc-locks). Notice the calm full-focus Tutor with the **`Ideas (3)`** compact drawer tucked cleanly in the header.
3. **Run Interactive AGUI Tools:** Click **`Quiz me`** (1-question-at-a-time stepper with Hint, Copy, citation pills, instant feedback & score summary) and **`Draw diagram`** (wide horizontal Mermaid `flowchart LR` with `Code`, `Download SVG`, and fullscreen **Expand** modal).
4. **Inspect What Actually Ran Live:** Expand **`Who ran live`** in the **Skill check** sidebar and click **`Download receipt (.json)`** to export a redacted `panelcoach-receipt/1` log (zero transcripts, prompts, documents, or keys).
5. **Import a Real 39-Min Tamil Lecture:** Open [`/video/new`](https://sarvam-panelcoach.pages.dev/video/new) and paste `https://www.youtube.com/watch?v=xNzuRnFZx9Q` — indexed in ~5.9 s into 64 timestamped chapters with playable YouTube embed (`ERR153 = False`).
6. **Verify Offline (Zero Key, Zero Network):** Run `python checks/verify_offline.py` (`16/16` checks pass in `9.5 ms` with Python sockets & DNS physically blocked).

---

## How It Works

```mermaid
flowchart LR
  U[Learner / Candidate] --> H[Unified Hub<br/>Panel · Document · Video]
  H --> P[Panel Interview<br/>Lead + Supervisor + Prism 70/30]
  H --> D[Document Coach<br/>Sarvam Doc AI + Int8 RAG]
  H --> V[Video Coach<br/>Supadata → TranscriptAPI → HF → Gemini]
  P --> T[Sticky 11-Lang Voice Tutor<br/>LiveKit · saaras:v4 · 105B · bulbul:v4-flash]
  D --> T
  V --> T
  T --> G{{Deterministic Firewalls<br/>Non-overlapping span grade<br/>quoteInChunks · guardrails.py}}
  G --> A[Quiz Stepper · Mermaid LR<br/>Highlighted Drawer · Receipt JSON]
```

**Models suggest; deterministic code checks.**
- **Specialist intervention:** `chair.py` enforces `0.7 × supervisor + 0.3 × prism >= 0.80`, `raise_hand == True`, `N+2` turn spacing, and max 2 interventions per specialist. Guided demo mode is explicitly separated from adaptive mode.
- **Teach-back grading:** `worker/tutor.js` validates **non-overlapping verbatim substring spans** in the learner's answer; reused or hallucinated quotes score `0`.
- **Source citations:** `quoteInChunks()` checks `[p.#]` and `[MM:SS]` references against indexed passages before marking green verified pills.
- **Privacy & safety:** `guardrails.py` redacts email, Indian phone, Aadhaar-shaped 12-digit IDs, PAN, and secrets; flags injection/override attempts non-blockingly; and strips markdown/env names before `bulbul:v4-flash` TTS.

---

## One App, Eleven Languages (Real Live Screenshots)

All **11 locales × 135 UI keys = 100.0% key completeness** ([`evals/results/grounding_and_injection.json`](evals/results/grounding_and_injection.json)). Voice tutors understand all 11 spoken languages and stay sticky on your language (including Tanglish/Hinglish and tech terms) until you switch.

<table>
<tr>
<td align="center" width="25%"><img src="docs/shots/lang-en.jpg" width="200" alt="English"><br><b>English</b> · <code>en-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-hi.jpg" width="200" alt="Hindi"><br><b>हिन्दी</b> · <code>hi-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-ta.jpg" width="200" alt="Tamil"><br><b>தமிழ்</b> · <code>ta-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-te.jpg" width="200" alt="Telugu"><br><b>తెలుగు</b> · <code>te-IN</code></td>
</tr>
<tr>
<td align="center" width="25%"><img src="docs/shots/lang-kn.jpg" width="200" alt="Kannada"><br><b>ಕನ್ನಡ</b> · <code>kn-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-ml.jpg" width="200" alt="Malayalam"><br><b>മലയാളം</b> · <code>ml-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-bn.jpg" width="200" alt="Bengali"><br><b>বাংলা</b> · <code>bn-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-gu.jpg" width="200" alt="Gujarati"><br><b>ગુજરાતી</b> · <code>gu-IN</code></td>
</tr>
<tr>
<td align="center" width="25%"><img src="docs/shots/lang-mr.jpg" width="200" alt="Marathi"><br><b>मराठी</b> · <code>mr-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-pa.jpg" width="200" alt="Punjabi"><br><b>ਪੰਜਾਬੀ</b> · <code>pa-IN</code></td>
<td align="center" width="25%"><img src="docs/shots/lang-od.jpg" width="200" alt="Odia"><br><b>ଓଡ଼ିଆ</b> · <code>od-IN</code></td>
<td align="center" width="25%"><b>+ 22 Translate</b><br><sub>Study notes &amp; reports across all 22 scheduled Indian languages</sub></td>
</tr>
</table>

---

## Sarvam AI Stack (Live Runtime vs. Supporting)

Full table with exact files & endpoints: **[`docs/SARVAM_ECOSYSTEM.md`](docs/SARVAM_ECOSYSTEM.md)**.

- **9 live inside the deployed app:** **Sarvam 105B** (`sarvam-105b`), **Sarvam Prism** (`sarvam-prism`), **Saaras v4** (`saaras:v4`), **Bulbul v4 Flash** (`bulbul:v4-flash`), **Dictate** (`dictate-v1`), **Sarvam Translate / Mayura** (`mayura:v1` / `sarvam-translate:v1`), **Document AI** (`doc-ai/v1/job/parse`), **Token Factory** (`gemma4` & `embeddinggemma-2`), and **MCP Connector** (`POST /api/mcp`).
- **Supporting / optional:** Content Studio dubbing script (demo videos), Voice Agents / Samvaad adapter (honest `501` until dashboard keys are attached).
- **Non-Sarvam ingestion helpers:** Supadata → TranscriptAPI → HF Space (`youtube-transcript-api` / `youtubei` / `yt-dlp`) → Gemini Lite audio (uncaptioned YouTube fallback only). All coaching, quiz, and diagram reasoning runs on Sarvam.

---

## Measured Results (Reproducible, Zero Fabricated Users)

Full tables, failure disclosures & live logs: **[`docs/RESULTS.md`](docs/RESULTS.md)**.

| Check / Evaluation | Result | Evidence |
|---|---|---|
| **Zero-network offline verifier** (sockets & DNS blocked via `sys.addaudithook`) | **`16 / 16` pass (`9.5 ms`)** | [`checks/verify_offline.py`](checks/verify_offline.py) |
| **Prompt-injection & spoof guardrails** (adversarial + benign tech cases) | **`12 / 12` pass** | [`evals/results/grounding_and_injection.json`](evals/results/grounding_and_injection.json) |
| **Multilingual sticky switching** (11 languages + Hinglish/Tanglish) | **`19 / 20`** *(1 disclosed miss)* | [`evals/results/grounding_and_injection.json`](evals/results/grounding_and_injection.json) |
| **11-language UI JSON completeness** | **`11 × 135` keys (`100.0%`)** | [`evals/results/grounding_and_injection.json`](evals/results/grounding_and_injection.json) |
| **11-lang speech eval (WER → `llm_wer` / Intent / Entity)** | **`83.5% → 38.0%` · `100%` / `93.2%`** | [`evals/results/latest.json`](evals/results/latest.json) |
| **22-language translation coverage** (`sarvam-translate:v1`) | **`22 / 22` OK** | [`evals/results/latest.json`](evals/results/latest.json) |
| **Live 39-min Tamil YouTube import** (`xNzuRnFZx9Q` via `Supadata`) | **`HTTP 200`, `5.88 s`, `64` chapters** | [`docs/RESULTS.md`](docs/RESULTS.md) |
| **YouTube embedded playback** (`strict-origin-when-cross-origin`) | **`ERR153 = False`** | [`docs/shots/youtube-tamil.jpg`](docs/shots/youtube-tamil.jpg) |
| **Automated regression suite** (Worker + Frontend + Python + CI) | **3 GitHub Actions workflows green** | [`.github/workflows/`](.github/workflows/) |

---

## Known Limits & What We Have Not Tested Yet

- **No formal longitudinal real-learner study yet:** We deliberately publish zero fabricated user testimonials or synthetic cohort rows. Multi-week retention and unseen-transfer testing with real learners across `>= 3` languages remains future work.
- **50× elevated test quotas:** Daily rate and quota limits across Voice Tutor, Coach, Ask, Document, and YouTube imports are temporarily elevated **50×** for hackathon & panel evaluation testing and must be tightened per-plan before general production.
- **Native-speaker review of all 10 Indic UI locales:** Key completeness is `100%`, with Tamil & Hindi spot-checked; the remaining 8 machine-translated locales need native-speaker copy review.
- **Noisy real-room audio:** Speech evaluations used clean/synthetic audio and desktop Chrome tests; real café/mobile speakerphone noise remains untested.
- **Earlier judge-script anomalies:** [`evals/README.md`](evals/README.md) openly documents `gu_cache_ttl` (25% entity) and `sarvam-105b` judge rationale anomalies in `latest.json`.

---

## Quick Verification & Local Run

```bash
# 1. Zero-network offline gate + ALL offline agent evals (no API key required)
python evals/run_all_offline.py

# 2. Expanded guardrails / multilingual / i18n eval (no API key required)
python evals/grounding_and_injection_eval.py

# 3. Worker unit tests (Node 22+)
node --test worker/sources.test.mjs worker/tutor.test.mjs

# 4. Frontend type-check & production build
cd frontend && npm install && npm run build
```

## Documentation Index

- **[`docs/RESULTS.md`](docs/RESULTS.md)** — Full measured results, live smoke timings & disclosed misses
- **[`docs/ENGINEERING.md`](docs/ENGINEERING.md)** — Deterministic firewalls, YouTube fast→slow waterfall, `panelcoach-receipt/1` schema & privacy
- **[`docs/SARVAM_ECOSYSTEM.md`](docs/SARVAM_ECOSYSTEM.md)** — Live runtime Sarvam APIs vs. supporting/optional integrations
- **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)** — Deep system architecture & deployment guide
- **[`evals/README.md`](evals/README.md)** — Reproducible Sarvam ASR/Translate/Doc AI eval harness

## Media

Meet three learners in the [guided film](https://sarvam-panelcoach.pages.dev/tour#film). Maya practises a skill her panel interview uncovered. Kavya asks about her PDF in Tamil. Arjun checks a YouTube explanation in Hindi against the transcript. See how Ask AI adapts to each workspace and how learners track progress. The walkthrough uses example sessions, synthetic voices and English captions.

[Watch the 2½-minute tour](https://sarvam-panelcoach.pages.dev/tour#film) · [Download the film](frontend/public/panelcoach-150.mp4) · [English captions](frontend/public/panelcoach-150.vtt)

## License

[MIT](LICENSE)
