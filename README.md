# Sarvam PanelCoach

**Learn a new skill through guided practice and a live AI panel** · [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) · Resolution 04

This repository starts with a snapshot of the existing PanelCoach application (source revision 6762853, December 25, 2026). The interview agent, learner login, skill drills and live deployment predate this repository. Subsequent commits document changes to that baseline.

[Enter as a guest or with Google](https://sarvam-panelcoach.pages.dev/) · [Open Skill Studio](https://sarvam-panelcoach.pages.dev/learn) · [Read the tutor implementation](worker/tutor.js) · [Run the browser checks](tests/studio_browser.py)

[Start practice](https://sarvam-panelcoach.pages.dev/practice) · [Set up a panel](https://sarvam-panelcoach.pages.dev/admin/interviews/new) · [Review sessions](https://sarvam-panelcoach.pages.dev/admin/reviews) · [Agent status](https://sarvam-panelcoach.pages.dev/api/agent-health) · [MIT](LICENSE)

Practise a technical interview out loud. A panel asks questions grounded in your experience and a job description, brings in a specialist to probe a decision, then turns your answers into a seven-day practice plan. Each diagnosed gap links back to a question.

![PanelCoach learner entry with Google and guest options](docs/home.jpg)

[Watch the captioned walkthrough (63 seconds)](docs/interview-to-practice.mp4). A synthetic guest answers a live panel question, pauses before submitting, ends the interview early and opens a reported gap for tutor practice. This silent recording shows the deployed app.

## Verify a clean checkout

These checks use local fixtures. No Google sign-in, cloud credentials or billable model requests are required. Use the Node and Python versions declared at the repo root. Activate an isolated Python environment before installing the test dependencies. Install Noto fonts on Linux for Indic PDF coverage.

```sh
npm ci --prefix frontend
npm ci --prefix worker
npm run build --prefix frontend
node --test tests/config.test.mjs worker/schema.test.mjs worker/learners.test.mjs worker/invites.test.mjs worker/window.test.mjs worker/cost.test.mjs worker/tutor.test.mjs
python -m pip install -r tests/agent-requirements.txt
python agent-python/test_answers.py
python agent-python/test_chair.py
python tests/test_context.py
python tests/test_report.py
python tests/test_resources.py
```

For the optional browser suite, install Chrome and run `python -m pip install -r tests/requirements.txt`. Then run `python tests/studio_keyboard.py https://sarvam-panelcoach.pages.dev` to check a keyboard-only drill against the hosted interface. The script intercepts API calls and leaves the response unsubmitted.

Before configuring a service, run `node --env-file=.env scripts/check-config.mjs worker` or replace `worker` with `agent`. These checks validate local settings by name and format. They cannot confirm provider access. Keep your environment file outside Git.

See the [release checklist](docs/release.md) for review, deployment and rollback and the [security guide](SECURITY.md) for data boundaries and incident reporting.

## A learner workspace that travels with you

[Continue with Google](https://sarvam-panelcoach.pages.dev/learner) or [try a guest exercise](https://sarvam-panelcoach.pages.dev/learn). Sign in on a second device with the same Google account to resume a saved first attempt. The workspace works on mobile. A full interview still needs desktop display capture.

![Google sign-in screen](docs/login.jpg)

![Learner dashboard with synthetic progress and interview data](docs/learner.jpg)

| Workspace | What you can do |
| --- | --- |
| Overview | Resume a reassessment, start the next drill, see seven days of activity and earn practice milestones. |
| Skills | Compare attempt pairs. After three different skills, compare their latest pairs on a radar chart. Print a personal practice certificate. These records are self-reported and carry no accreditation. |
| Interviews | Access linked reports and download PDFs. New signed-in self-practice sessions are linked at creation. For an invited session, select **Link to learner account** from the completion page while the session proof remains valid. The verified Google email must also match. Old records cannot be claimed by email alone. |
| Resources | Reopen references from saved drills and reports. |
| Settings | Set a target role and feedback language. Opt in to hints informed by previous same-skill practice. Export your JSON data, clear drill history, sign out on every device or delete the account. |

Guest history stays in the browser until you choose to import it. Import moves saved study entries into the signed-in account and clears that browser's guest list. Only import your own exercises. Account deletion removes the profile, sessions, saved drills and linked self-practice records in D1. Assigned records remain with the organizer. Device downloads and unrelated guest data are separate.

### Authentication and deployment

Google OpenID Connect uses an authorization code with PKCE, state, nonce and signed ID token validation. The Worker checks issuer, audience and verified email, keys accounts by Google subject, and stores a digest of the seven-day session cookie. The cookie is Secure, HttpOnly and SameSite=Lax. Dashboard mutations check the requesting origin and active account. The [Learners admin view](https://sarvam-panelcoach.pages.dev/admin/learners) requires the separate admin token and displays aggregate engagement, score changes and estimated interview costs. Tutor drafts are excluded.

1. Create a [Google web client](https://console.cloud.google.com/auth/clients). Configure the callback as `https://sarvam-panelcoach.pages.dev/api/auth/google/callback` for this deployment. For a fork, use its exact `SITE` origin plus `/api/auth/google/callback`. Serve frontend and API on the same origin. Add test users or configure public access in Google Auth Platform.
2. With the base schema already applied, run these commands in `worker/`. Enter the values at the secret prompts. Keep both credentials out of Vite variables.

```sh
wrangler d1 execute sarvam-interview-db --remote --file learners.sql
wrangler secret put GOOGLE_CLIENT_ID
wrangler secret put GOOGLE_CLIENT_SECRET
wrangler deploy
```

3. Deploy Pages with its existing Worker service binding. Log in, save a drill and open the same account on a second browser to verify synchronization. The Google button uses the [official Google branding assets](https://developers.google.com/identity/branding-guidelines).

From the repository root, run `node --test worker/learners.test.mjs` with Node 22.24 or newer. The suite uses local SQLite and synthetic signed Google tokens to exercise callback validation, ownership checks, cross-session reads, logout and deletion. With Chrome and Python Playwright installed, run `python tests/learner_browser.py https://sarvam-panelcoach.pages.dev` to reach Google's account selector and test the UI with synthetic dashboard responses. This test refreshes the screenshots without storing personal accounts or credentials.

## Try the learning loop in about 90 seconds

Open **Skill Studio** on a phone or computer. No sign-in, camera or screen share is needed for the guided exercise. Full interviews retain their separate desktop device checks.

1. Try the SQL sample answer or describe your own approach to duplicate orders. Select **Check my answer**. You can pause as long as needed while drafting.
2. Read the highlighted evidence and expand **See a stronger answer**. Ask the tutor why ordering matters. Try explaining how a tie could change the result.
3. Apply the idea to customer addresses. Describe the action, explain why it works and give a check for success in separate sentences. Select **Reassess** and compare both answers. Print the comparison or save it as PDF through the browser.
4. After a panel interview, select **Learn with AI tutor** on a priority or start a day from the seven-day plan. Each drill has two examples. A check mark means the pair was completed with local saving enabled. It makes no claim about mastery.

On desktop keyboards, **Ctrl+Enter** (or **Command+Enter** on macOS) submits the current draft. The check or reassess button stays available for touch and pointer users. The current question and response status use polite screen-reader announcements.

![Guided SQL drill and learner workspace](docs/studio.jpg)

**Laptop and mobile checks.** In the Python test environment with Playwright and Chrome installed, run `python tests/responsive.py https://sarvam-panelcoach.pages.dev`. This loads the deployed UI with synthetic API responses. It checks 12 routes at eight viewport sizes, including 1247 × 585 CSS pixels. The initial exercise, landing page, learner sign-in, practice setup and device lobby should fit at the tested laptop sizes. Reports, expanded feedback, administrative forms and stacked phone layouts can scroll vertically. The script checks horizontal fit for every route. It does not start a live voice session.

### How Skill Studio works

```mermaid
flowchart LR
  A[Sample skill or panel feedback] --> B[Editable draft]
  V[Saaras v4 voice clip] --> B
  B --> C[Worker /api/studio]
  C --> D[Sarvam 105B tutor]
  D --> E[Hint or numbered evidence]
  E --> F[Compare independent attempts]
  E --> G[Bulbul read aloud]
  F --> H[Optional browser history]
  C --> I[D1 daily activity counters]
```

The [Worker](worker/tutor.js) calls `sarvam-105b` for hints and assessment. The tutor sees the current exercise and answer. A hint can use the latest exchange and feedback. The second assessment omits the first score to reduce anchoring. The model selects numbered passages for action, reasoning and verification. Server code checks the passage references and counts distinct evidence, with one third of the score per criterion. This small coaching rubric is separate from the weighted interview rubric. A single sentence covering multiple ideas can undercount evidence. AI judgments vary and require human review.

![Example comparison from a synthetic SQL exercise](docs/retry.jpg)

**Voice and language.** Choose English, Hindi, Tamil, Telugu, Kannada or Malayalam for tutor feedback. Prompts and navigation remain in English. [Saaras REST](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api) uses `saaras:v4` for editable 25-second clips. Stop a clip or add another without submitting. Read aloud uses `bulbul:v4-flash` for up to 480 characters in English, Hindi or Tamil. Stop playback before resuming, or start dictation to interrupt playback. This interaction is separate from the live LiveKit panel.

**Storage and operations.** Studio sends submitted content to Sarvam. Panel handoff uses session storage. Guests can opt into local storage for up to 100 study entries. Signed-in learners can sync tasks, scores, tutor feedback and references through D1. Answer drafts stay in the current page. Clear guest history on shared devices. Streaks count consecutive UTC activity days including today.

**Reviews & audits** shows daily counts of successful tutor requests independently of interview filters. The Worker limits Studio to 45 requests per IP per UTC day. It stores aggregate counts and daily rate-limit keys in the existing D1 limits table. Tutor counts are operational metrics and are excluded from interview cost estimates.

### How to evaluate a practice session

Try Senior Cloud Architect. Describe a project with replicas and queues. Explain how you handle a traffic spike, pause for a few seconds, then submit. If your answer leaves recovery untested, look for a question about what happens during an outage. End after a few questions and check which competencies have evidence. Open a recommended resource, make a recovery checklist and try explaining the improved design in your next session.

| What to inspect | Where to find it |
| --- | --- |
| Full job brief, expertise and scoring weights | [Practice setup](https://sarvam-panelcoach.pages.dev/practice) |
| Reason for a specialist handoff and per-model usage | Admin → Reviews & audits → Usage & logs |
| Question evidence, three mastery steps per priority and verified links | Learner report, admin Learning plan and downloaded PDF |
| Repeatable agent evaluations | [Context](tests/test_context.py), [scoring](tests/test_report.py), [resource fallback](tests/test_resources.py) and [chair timing](agent-python/test_chair.py) |

![Practice setup and role preview](docs/practice.jpg)

## Try the learning loop

1. Open [self practice](https://sarvam-panelcoach.pages.dev/practice) in desktop Chrome or Edge. Choose a target role, enter your name and email, and paste your background or upload a résumé PDF up to 8 MB. Preview the three interviewers and scoring weights, then continue to device checks. Self practice delivers the report in the browser.
2. Enable camera and microphone, share **Entire Screen**, pass the network check and accept the rules. Use headphones. Recording is disabled on the demo. Camera and monitor previews stay local. Microphone audio goes to LiveKit and Sarvam.
3. Answer aloud and take thinking pauses. When the transcript is ready, say **“Submit my answer”** as a separate phrase or press **Submit answer**. Say **“Please repeat the question”** or **“Please clarify”** to keep the same panelist, draft and question. **“Skip this question”** discards the draft for that question. Five minutes of inactivity ends the interview. During Q2, look for the approved hand on a specialist’s card.
4. Answer the specialist, then hear the lead return. Select **End interview** for feedback on available answers, or finish the panel and closing reflection. Keep the tab open until the PDF arrives.
5. Pick a drill. If you mentioned replicas without explaining failover, sketch a region outage and explain how you would verify recovery. Repeat the exercise and compare your evidence against the same anchors.

The demo allows twelve starts per IP per UTC day. A sleeping Space may need time to register. Check [agent readiness](https://sarvam-panelcoach.pages.dev/api/agent-health) if the panel is slow to appear.

## Why this fits Resolution 04

The learner gets a chance to improve an explanation during the session. The supervisor reviews answer **N** while the lead continues. The chair can approve a specialist for **N+2**, reserving one question from that specialist’s quota. The lead resumes with the same rationale and full conversation. Demo mode proactively invites coaching. Scheduled interviews require a supervisor request with criticality of at least 0.80. Both paths enforce remaining quotas, at most two interventions per specialist, and no consecutive interventions. Skips do not trigger a review.

| Approval during Q2 | Specialist coaching during Q3 |
| --- | --- |
| ![Approved raised hand](docs/hand.jpg) | ![Live coaching intervention](docs/specialist.jpg) |

### Read a score with its evidence

Each scored answer maps to one rubric criterion. Its anchor from 1 through 5 maps to 0, 25, 50, 75 or 100 percent. The application averages ratings within each criterion and computes a weighted mean across assessed criteria. **Coverage** is the sum of assessed weights. A 75 on a criterion weighted at 35% with no other evidence produces a partial score of 75 and coverage of 35%.

Skips, unanswered prompts, unavailable reviews and the closing reflection do not count. No scored evidence produces an unrated roadmap. The evaluator recommends skills and measurable drills. If its response fails validation after retries, a practice template uses available feedback and role criteria. The admin timeline records this fallback. These ratings are practice feedback for human review.

![Learner practice resources and skill steps](docs/roadmap.jpg)

Find **Learning references** on the learner and admin scorecards or jump there from the first page of the PDF. Select a red **Watch video** card or a blue course or reading card. Video previews load from YouTube’s thumbnail service. The link still works when the preview is unavailable.

[See the PDF learning references](docs/learning.png) · [Device checks](docs/devices.jpg)

### Set up a custom session

In [Practice panels](https://sarvam-panelcoach.pages.dev/admin/panels), admins can publish or hide any of 22 role templates, edit requirements, change interviewer specialties and adjust scoring weights. New sessions capture the selected settings and learner background together. Earlier interviews retain their original settings.

The **Reviews & audits** dashboard shows interview volume, completions, the mean of available scores, estimated pre-tax usage, role mix and status counts. Search by name, email or role. Both date boundaries include the entire scheduled day in your browser’s time zone. Open a row for the scorecard, conversation, learning plan, profile, audit events and usage. The browser Back button restores the filters.

Filter **Reviews & audits** by **Self** for learner-initiated practice or **Assigned** for invitations. Each review includes the learner’s contact details and available cost estimates. A résumé upload adds a Document AI event to that session. Pasting text skips that charge.

In **Persona library**, preview a voice and set expertise, strictness and language. In **New interview**, choose **Use existing role** for a snapshot of an enabled practice panel. Enter the candidate and time, then choose email delivery or a link to share yourself. Background is optional for this path. For **Create custom role**, paste the JD and background or upload either as a PDF up to 8 MB. Pasting skips Document AI for that input. The optional profile can describe experience and goals. Choose one to three panelists with five to eight questions each. Adjust five scoring anchors and weights totaling 100%.

Choose **Link only** for a copyable link. Sending to external recipients requires a verified Resend sender. Invitations open ten minutes before the scheduled time and close fifteen minutes after. A single atomic D1 update claims the session. The client logs tab and fullscreen changes and checks active tracks. Browser checks cannot attest to physical hardware.

![Admin builder with text and PDF options, panel order and weights](docs/builder.jpg)

## Role briefs and invitations

Each [practice brief](worker/requirements.js) gives the panel a scenario, responsibilities, skill requirements and examples of evidence. Expand **Full job description** before joining. The briefs are original training scenarios informed by public role descriptions, including [OpenAI forward deployment](https://openai.com/careers/forward-deployed-engineer-%28fde%29-nyc-new-york-city/), [AWS solutions architecture](https://amazon.jobs/en/jobs/10459606/solutions-architect-isv), [Airbnb ML engineering](https://careers.airbnb.com/positions/8351417/), [Stripe product management](https://stripe.com/careers/listing/product-manager-connected-account-onboarding-experiences/8186541) and [Flyte QA automation](https://jobs.smartrecruiters.com/FlyteSolutionsLtd/744000153379799-qa-automation-engineer-mid-senior). Existing invitations retain their saved requirements.

Email invitations display the scheduler’s time zone, join window, panel roles and equipment requirements. The [example invitation](docs/invitation.png) uses sample data. Keep real invitation links private.

## Sarvam integrations

| Product and exact identifier | Input → output | Implementation |
| --- | --- | --- |
| Document AI · `doc-ai/v1/job/parse` | Optional résumé or JD PDF → Markdown text. Poll job status and collect results. Pasted text bypasses parsing. | [Worker](worker/sarvam.js) |
| Saaras · `saaras:v4` | LiveKit microphone stream → interim and final transcripts with plan vocabulary. Silence commits a fragment. Explicit submission advances the question. | [Live listener](agent-python/agent.py) and [draft](agent-python/answers.py) |
| Sarvam 105B · `sarvam-105b` | Complete session snapshot → structured plan, question, screening decision, coaching, rubric review or final learning plan. LangGraph routes each stage to its own prompt. | [Workflow](agent-python/context.py) and [contracts](agent-python/prompts.py) |
| Bulbul · `bulbul:v4-flash` | Active persona’s question → speech. The agent changes speaker and language in the same room. Admin voice preview uses the Worker. | [Agent](agent-python/agent.py) and [voice catalog](worker/catalog.js) |
| [Prism Decisions API](https://docs.sarvam.ai/api/token-factory/decisions-api) · `sarvam-prism` | Full answer context → probability of an unresolved evidence gap via `POST /v2/systemone`. Runs concurrently with the supervisor. | [Classifier](agent-python/coaching.py) |
| [Sarvam Translate](https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate) · `sarvam-translate:v1` | English mastery steps and daily drills → optional regional study notes via `POST /translate`. The original English remains available. | [Translation](agent-python/coaching.py) and [PDF](agent-python/report.py) |

**Language coverage.** Select English alone or add Hindi, Tamil, Telugu, Kannada or Malayalam under **Study notes**. This preference applies to the practice tasks in the browser and PDF. Scores, source titles, interview evidence and navigation remain unchanged. Admin voice profiles support English, Tamil and Hindi. Recognition uses the first interviewer’s language for the room. Spoken control phrases are English. Translation and real-time speech are separate settings.

## System architecture

```mermaid
flowchart TD
  A[Admin workspace] --> P[React on Cloudflare Pages]
  B[Learner studio] --> P
  P -->|Service binding| W[Cloudflare Worker]
  W -->|Invites, sessions, reports and events| DB[(D1)]
  W -. Optional media .-> R[(R2)]
  W -. Optional invitations .-> E[Resend]
  W -->|PDF input only| D[Sarvam Document AI]
  W -->|Room token| B
  B <-->|Audio and control events| L[LiveKit room]
  L <--> G[Python agent on Gradio Space]
  G <-->|Authenticated context and results| W
  G --> STT[Saaras v4]
  G --> F[LangGraph and deterministic chair]
  F --> M[Sarvam 105B]
  F --> P[Prism evidence classifier]
  G --> T[Bulbul v4 Flash]
  F --> PDF[Scoring and fpdf2 roadmap]
  PDF --> S[Tavily and Serper]
  PDF --> R[Sarvam Translate]
  PDF --> W
```

| Component | Responsibility |
| --- | --- |
| [Frontend](frontend/) | React 18, TypeScript, Vite, Tailwind, LiveKit, readiness checks, coaching cards and feedback |
| [Worker](worker/index.js) | JWTs, D1, optional R2, signed media access, invitations, document parsing and preview |
| [Agent](agent-python/agent.py) | LiveKit registration, streaming `saaras:v4` with `vad=None` and `turn_detection="stt"`, plus `bulbul:v4-flash` voice changes |
| [Prompts](agent-python/prompts.py) and [chair](agent-python/chair.py) | Planner, primary speaker, clarification, supervisor, intervention, hand-back, answer review and evaluator using `sarvam-105b`. A local reserve question keeps the panel moving after invalid model responses. |
| [Scoring](agent-python/skill_gap_recommender.py) and [PDF](agent-python/report.py) | Coverage, weighted score, gaps, daily drills, panel feedback and question evidence |

### From an answer to a learning resource

```mermaid
sequenceDiagram
  participant L as Learner
  participant A as Panel agent
  participant C as Local chair
  participant E as Evaluator
  participant S as Course discovery
  L->>A: Submit answer N
  par Review evidence
    A->>E: Score with one rubric anchor
  and Supervise
    A->>C: 105B recommendation and Prism probability
  and Continue
    A->>L: Next lead question
  end
  C-->>L: Optional raised hand for N+2
  L->>A: End interview
  A->>E: Scored turns and full session
  E->>S: Public skill vocabulary only
  S-->>E: Verified destinations or labelled search links
  E-->>L: Scorecard, regional drills and PDF
```

The chair blends 70% supervisor criticality with 30% Prism probability when both succeed. If Prism is unavailable, the supervisor’s original score stands. The chair enforces the threshold on assigned interviews. Self practice deliberately favours interventions for teaching. Neither classifier determines a learner's score.

The [recommender](agent-python/skill_gap_recommender.py) selects up to three low-scoring turns, one per criterion. The evaluator links each priority to a turn, explains what to study and supplies three actions with a success check. With insufficient evidence, the roadmap offers role practice without attributing a weakness.

[Course discovery](agent-python/resources.py) reduces each skill to an allowlist of technical terms. Tavily searches YouTube, Coursera, freeCodeCamp and NPTEL. Serper searches for missing resource types. The agent checks YouTube metadata through oEmbed and requests course pages over HTTPS. Search results never instruct the evaluator. If verification fails, clearly labelled YouTube and Coursera searches keep the report usable. Verification checks availability at generation time. It cannot guarantee teaching quality, future access or free enrollment.

## Responsible AI, privacy and security

* **Use for coaching.** Scores describe observed responses. A partial result is not a hiring recommendation. Review the answer, scoring anchor and coverage with a human before drawing conclusions. Accents, translation errors and incomplete transcripts can affect feedback.
* **Consent and data flow.** The learner sees device and storage disclosures. Microphone audio passes through LiveKit to Sarvam. The Worker stores profiles, extracted documents, transcripts, reports, events and usage. Use synthetic examples for public demos. Keep confidential employer or client information out of answers.
* **Access boundaries.** The Worker checks signed invitations, session nonces, separate admin authorization and agent callback secrets. Keep invitations, signed PDF URLs and exported logs private. A shared admin key needs replacement with managed identities and role-based access for a multi-tenant deployment.
* **Model boundaries.** Prompts treat documents and transcript content as untrusted evidence. Schema checks, bounded retries, repeat screening and deterministic scoring reduce failure impact. Prompt injection and semantic repetition remain possible. Search providers receive vocabulary-filtered terms. They never receive a full candidate record.
* **Operational review.** Confirm data retention, deletion, access logging, accessibility and applicable consent requirements before onboarding real candidates. No regulatory certification or independent security audit is claimed.

## Context, cost and debugging

Before speaking a primary, intervention or hand-back question, the agent checks the draft against the full panel history and the active persona. The **Repetition & persona check** event records the model usage and decision. This additional Sarvam call adds latency and token cost. Rejections trigger a new draft within a three-attempt limit. If generation fails, the chair uses a local question based on the panelist’s skills. Explicit requests for a repeat or clarification stay on the same turn.

`agent-python/context.py` builds a fresh snapshot for every model attempt. Each request includes the full extracted JD and resume, candidate profile, weighted criteria, anchors, all persona settings, the plan, quota counters and conversation up to that call. The planner starts with a null plan and empty history. Background tasks identify the answer being assessed by turn number. No summarization or character cutoff is applied to extracted text. Provider context limits and D1 row limits still apply.

![Admin cost breakdown, token counts and event timeline](docs/observability.jpg)

Open **Reviews & audits**, select an interview, open **Usage & logs** and expand **Show agent timeline**. Refresh during a session to see new events. Filter by stage or search by turn, request ID, persona or model. The JSON export may contain sensitive plan and supervisor feedback. Restrict it to authorized reviewers. The candidate report endpoint never returns the trace. Earlier sessions have no reconstructed usage.

The Worker stores events once by event ID, including failed attempts with reported usage. Each priced event contains its own rate snapshot and INR estimate. The [Sarvam pay-as-you-go price list](https://docs.sarvam.ai/api/getting-started/pricing) is the reference for `worker/cost.js`. Update those rates when plans or pricing change. Prompt token counts include cached tokens, which are subtracted before applying the regular input rate. Speech counts use LiveKit metrics when available and otherwise elapsed time or submitted text. Document AI charges are attributed when an uploaded document is first attached to a scheduled interview. Unattached parses and standalone previews are outside interview totals. Missing counts remain unpriced. Estimates exclude GST, other providers, credits and plan-specific billing adjustments. Reconcile against provider billing for actual charges.

Screenshots use synthetic learner data and simulated devices. The study-plan examples replay a completed session with resources refreshed after the search relevance check. Questions, scores, resources and usage vary by session.

### What one practice session cost

In the [illustrated session](docs/observability.jpg) the learner submitted one answer, skipped two questions and ended on the fourth. The app estimated ₹4.45 before taxes, including approximately ₹2.58 for Tamil study notes. This is one short run, not a forecast for a complete interview. See [Sarvam pricing](https://www.sarvam.ai/pricing) for current rates. Search provider credits are outside this total.

| Failure mode | Behaviour to verify |
| --- | --- |
| Three seconds of silence mid-answer | Draft survives and the chair waits for an explicit command |
| Specialist rephrases a prior question | The history check rejects the draft and requests a new objective |
| No scored evidence | No numeric score or invented question reference. Starter exercises remain available |
| Seven versions of the same drill with different day numbers | Validation removes day prefixes before checking uniqueness |
| Translation is slow or unavailable | The report retains the original English task |
| A search result redirects off the allowlist or returns an error page | The agent discards it, tries a provider fallback or presents a labelled search |

## Local setup

Use Node 22, Git, Wrangler and Python 3.11 or 3.12. The Gradio Space uses Python 3.12. Install Noto fonts on Linux for multilingual PDFs. Windows can use Arial for English.

```sh
git clone https://github.com/venkatesh2615/panelcoach-skills-sarvam.git
cd panelcoach-skills-sarvam
npm ci --prefix worker
npm ci --prefix frontend
python -m venv .venv
# Activate .venv in your shell before continuing.
python -m pip install -r agent-python/requirements.txt
npm run build --prefix frontend
```

For a development Worker, set `SITE` to the Vite origin and set the frontend’s `VITE_API_BASE_URL` to the development Worker origin. Store local Worker secrets in ignored `worker/.dev.vars`. Run `wrangler d1 execute sarvam-interview-db --local --file schema.sql` and `wrangler dev` from `worker/`. Put Python settings in an ignored root `.env` and run `python agent-python/agent.py dev` with a separate LiveKit development project and the matching Worker origin. Start the UI with `npm run dev --prefix frontend`. Use the Gradio Space for the optional GPU diagnostic.

## Cloud deployment and secrets

Use separate credentials for each environment. Keep `.env`, `.dev.vars` and deployment tokens out of Git. Browser-visible Vite variables must contain only public settings.

| Where | Configuration |
| --- | --- |
| Worker and agent | `SARVAM_API_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `AGENT_KEY` |
| Worker | `ADMIN_KEY`, `JWT_SECRET`, optional `RESEND_API_KEY` |
| Agent search | `TAVILY_API_KEY` and `serper_api_key` in local `.env` and Space secrets. The Serper adapter also accepts `SERPER_API_KEY`. |
| Gradio Space | `CF_WORKER_URL` set to the Worker origin. Callbacks authenticate with `AGENT_KEY`. |
| Pages | The `API` service binding in [frontend/wrangler.toml](frontend/wrangler.toml) points to the deployed Worker. |

Generate independent random values for the admin, signing and agent keys. Set Worker secrets with `wrangler secret put NAME` in `worker/` and configure corresponding Space secrets. Sign in to Wrangler before deployment.

1. Set the D1 ID, `SITE`, `FROM` and `HF_PYTHON_BACKEND_URL` in [worker/wrangler.toml](worker/wrangler.toml). Use your own D1 database for a separate environment. From `worker/`, apply the schema and deploy.
   ```sh
   wrangler d1 execute sarvam-interview-db --remote --file schema.sql
   wrangler deploy
   ```
2. Publish the contents of [agent-python](agent-python/) to the Gradio Space root. Preserve the Space README frontmatter, `packages.txt` and `requirements.txt`. The dashboard on port 7860 supervises the named LiveKit agent. The optional ZeroGPU diagnostic measures speech-band energy, clipping and level on up to twelve seconds of separate test audio.
3. From `frontend/`, run `npm run build` and `wrangler pages deploy dist --project-name sarvam-panelcoach --branch main`. The Pages Worker proxies `/api` to the backend.
4. Check [agent readiness](https://sarvam-panelcoach.pages.dev/api/agent-health). This calls the Gradio status function to verify registration. The public Space proxy can return an HTML shell for `/health`.

### Recording and retention

Recording defaults to disabled. Once R2 is enabled, run [enable-recording.ps1](worker/enable-recording.ps1) from `worker/` to create the private bucket, bind it and apply the five-day lifecycle rule to `recordings/`. Admins can then opt in per scheduled interview. The client sends 30-second composite WebM chunks via signed Worker URLs. PDFs fall back to D1 without R2.

The recording lifecycle does not delete transcripts, extracted text, PDFs, traces or proctoring events. Define a separate retention and access policy before handling real learner data. Service quotas and Sarvam credits apply.

## Verification

Run from the repository root with the Python environment active. The PDF test uses PyMuPDF to inspect annotations and Tamil glyphs. Install the system fonts in [packages.txt](agent-python/packages.txt) on Debian or use Windows with Nirmala UI.

```sh
python -m pip install pymupdf
python agent-python/test_chair.py
python agent-python/test_answers.py
python tests/test_context.py
python tests/test_report.py
python tests/test_resources.py
node --test worker/tutor.test.mjs
node --test worker/window.test.mjs worker/cost.test.mjs worker/invites.test.mjs
npm run build --prefix frontend
```

For the isolated Studio UI test, install Python Playwright and Chrome and run `python tests/studio_browser.py https://sarvam-panelcoach.pages.dev`. The test intercepts tutor traffic, checks horizontal fit at six widths from 320 to 1440 pixels and exercises hints, retry, persistence and deletion. For a live model check, separately follow the SQL walkthrough above with synthetic examples. Compare the quoted evidence with the draft before interpreting any score.

These checks cover intervention timing, hand-back, context completeness, partial scoring, PDF generation, invite windows, atomic claims, pricing and admin-only traces.

Live checks consume provider credits or create records. Use synthetic data.

| Command | What it exercises |
| --- | --- |
| `python tests/test_context.py --live` | Nine LLM stages including screening and a forced specialist handoff |
| `python tests/test_resources.py --live` | Real Tavily search followed by simulated primary outage and live Serper verification |
| `node --env-file=.env worker/check.mjs` | Document AI extraction, Bulbul synthesis, Saaras transcription and a 105B response |
| `node --env-file=.env worker/test.mjs` | Admin authorization and concurrent invitation redemption against the configured site |

## License

[MIT](LICENSE) for the project code. Provider services, model weights and linked course materials remain subject to their own terms.
