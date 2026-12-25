# Sarvam PanelCoach

**Learn a new skill through guided practice and a live AI panel** · [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) · Resolution 04

<p align="center">
  <a href="#sarvam-integrations"><img alt="Sarvam AI voice and language models" src="https://img.shields.io/badge/Sarvam_AI-Voice_%26_language-007A70?style=for-the-badge"></a>
  <a href="frontend/package.json"><img alt="React" src="https://img.shields.io/badge/React-164E63?style=for-the-badge&amp;logo=react&amp;logoColor=white"></a>
  <a href="frontend/tsconfig.json"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white"></a>
  <a href="agent-python/requirements.txt"><img alt="Python" src="https://img.shields.io/badge/Python-375A7F?style=for-the-badge&amp;logo=python&amp;logoColor=white"></a>
  <a href="agent-python/agent.py"><img alt="LiveKit" src="https://img.shields.io/badge/LiveKit-344050?style=for-the-badge"></a>
  <a href="agent-python/context.py"><img alt="LangGraph" src="https://img.shields.io/badge/LangGraph-245C48?style=for-the-badge"></a>
  <a href="worker/wrangler.toml"><img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare_Workers-954514?style=for-the-badge&amp;logo=cloudflare&amp;logoColor=white"></a>
</p>

## From interview feedback to a stronger answer

| | |
| --- | --- |
| **Problem** | An interview score can tell a learner they struggled with a skill while leaving them unsure what was missing or how to practise it. |
| **Our solution** | PanelCoach links a gap to the learner’s actual interview answer. A Sarvam voice or chat tutor coaches that skill, asks the learner to explain it in a fresh scenario, and offers a seven-day practice plan. |
| **Expected learner outcome** | The learner can see what they added and what still needs work. For example, someone who first said “remove duplicate orders” might later explain how to keep the newest order **and** how to check that every order ID survived. |
| **How we measure it (KPI)** | Compare the first answer and the teach-back on three criteria: **concrete action**, **why it works**, and **how to verify it**. Count a practice pair once if the teach-back demonstrates at least one previously missing criterion. Divide that count by all completed pairs and multiply by 100. Report the fraction, percentage, and number of distinct learners who completed both attempts. |

Judges can inspect the evidence for each criterion in the [first-attempt and teach-back comparison](docs/learning-progress.jpg). An aggregate KPI result has yet to be published.

[Open PanelCoach](https://sarvam-panelcoach.pages.dev/) and choose Google or guest access. Guests provide a name and email once per tab. The guest profile does not authenticate a learner or unlock saved reports. First-time Google learners can start an interview from the welcome dialog or explore their dashboard.

Open a skill from your report or choose your own. Switch between written practice and a LiveKit voice conversation with a tutor who can retrieve the original turn, display an example, find a course and assess a new explanation.

| Devices | Supported workflow |
| --- | --- |
| Windows and Mac laptops and desktops | Dashboard, voice and chat tutoring, reports, administration and full interviews in a browser supporting entire-monitor capture |
| Tablets and mobile phones | Responsive dashboard, tutoring, reports and administration. Voice requires microphone permission. Use a desktop browser for the proctored interview. |

**Spoken tutoring:** The live Saaras → Sarvam 105B → Bulbul path is configured for English and ten Indian languages: Bengali, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Open **Skill check → Tutor settings** to choose the spoken language, speaker and hints. Bulbul v4 Flash supports those eleven output languages; Saaras v4 can recognize a wider set of 22 Indian languages plus English. Odia uses `or-IN` for realtime recognition and `od-IN` for synthesis. A model's documented coverage does not guarantee equal recognition or voice quality for every accent and code-mixed answer.

**Regional study notes:** For interview reports, `sarvam-translate:v1` can translate the seven-day drills and priority skill steps from English into all **22 scheduled Indian languages**: Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu and Urdu. The interview setup offers these as optional study-note languages. If translation fails or times out, the original English remains available. This 22-language feature is written translation; it does not imply spoken tutor output in all 22 languages. [Sarvam language matrix](https://docs.sarvam.ai/api/getting-started/supported-languages) · [Sarvam Translate](https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate)

Guests can configure an example interview, edit a persona draft, preview a voice and explore an example scorecard. Save opens a Google sign-in dialog. [Explore the persona library](https://sarvam-panelcoach.pages.dev/admin/personas)

[Open Skill Studio](https://sarvam-panelcoach.pages.dev/learn) · [Tutor implementation](worker/tutor.js) · [Browser checks](tests/studio_browser.py)

![First attempt and teach-back comparison](docs/learning-progress.jpg)

[Start practice](https://sarvam-panelcoach.pages.dev/practice) · [Set up a panel](https://sarvam-panelcoach.pages.dev/admin/interviews/new) · [Review sessions](https://sarvam-panelcoach.pages.dev/admin/reviews) · [Agent status](https://sarvam-panelcoach.pages.dev/api/agent-health) · [Demo video (6m 37s)](demo_sarvam_panelcoach_5min.mp4) · [MIT](LICENSE)

Practise a technical interview out loud. A panel asks questions grounded in your experience and a job description, brings in a specialist to probe a decision, then turns your answers into a seven-day practice plan. Each diagnosed gap links back to a question.

![Learner entry](docs/home.jpg)

[Watch the full narrated demo walkthrough (6m 37s)](demo_sarvam_panelcoach_5min.mp4). Recorded end-to-end against the deployed Cloudflare and LiveKit stack with multi-voice Sarvam Bulbul narration (`kalpit_en_edtech` and `ishita_en_customer`), covering vision and spoken tutoring in English plus ten Indian languages, Admin persona setup (including Tamil voice preview), Document AI JD/resume parsing and Resend invite, Usage & Logs cost telemetry, the live 3-panel interview with mute/unmute, async Supervisor handoff and language hot-swap, evidence scorecard with YouTube/Coursera resources and PDF roadmap, and the LiveKit voice-to-voice Sarvam Tutor with concept cards, teach-back reassessment, and updated 3-skill Skills Radar.

[Watch the 63-second interview-to-practice walkthrough](docs/interview-to-practice.mp4). This captioned screen recording follows a synthetic guest through the deployed panel, an explicit answer submission, early completion, feedback and a first tutor exercise. The recording is silent. The interview used a Sarvam-generated learner voice with a three-second thinking pause.

### Walk through the application

| Screen | What to try |
| --- | --- |
| Learner entry and dashboard | Start as a guest, or use Google to revisit saved reports and drills across devices. [Dashboard](docs/learner.jpg) |
| Persona library | Open a regional interviewer, adjust the specialty and strictness, and preview the speaker. Saving asks guests to sign in. [Persona studio screenshot](docs/personas.jpg) |
| Interview builder | Choose an existing panel or configure roles, question quotas, scoring anchors and the invitation. [Builder](docs/builder.jpg) |
| Device lobby | Preview the camera and entire monitor, measure network latency and review consent. [Device checks](docs/devices.jpg) |
| Live interview | Pause to think, submit an answer explicitly and watch for a specialist’s raised hand. [Intervention](docs/specialist.jpg) |
| Feedback and study plan | Inspect the evidence behind a score and open a course or a tutor session for a priority gap. [Roadmap](docs/roadmap.jpg) |
| Skill Studio | Pick a skill, switch to voice, interrupt for clarification and teach the concept back. [Tutor conversation](docs/studio.jpg) |
| Reviews and audits | Filter interviews and inspect model usage, estimated costs and chair decisions. [Audit example](docs/observability.jpg) |

## Google access for judges

Open the admin workspace to explore sample data. When saving a draft, choose **Continue with Google** in the popup, finish sign-in, then return to the draft and continue. Existing signed-in learners use the same session. The owner can use **Open reviewer access** to let Google users inspect masked records, scores and activity. Access defaults to closed on new installations. **Close reviewer access** blocks subsequent reviewer requests, including requests from existing sessions. [Admin workspace](https://sarvam-panelcoach.pages.dev/admin)

Choose **Reviews & audits**, open a record and select **Usage & logs** to inspect live usage estimates, model timings and token counts. Reviewer responses omit names, email addresses, free text, raw event fields, media and downloads of candidate reports. Dates and scores may still be identifying in small groups. Select **Explore sample report** for a fictional transcript, study plan and simulated timeline. Reviewer edits to roles and personas are scoped to their Google account. New sample interviews never send mail, call paid services or change production records.

## A learner workspace that travels with you

[Continue with Google](https://sarvam-panelcoach.pages.dev/learner) or [try a guest exercise](https://sarvam-panelcoach.pages.dev/learn). Sign in on a second device with the same Google account to resume a saved first attempt. The workspace works on mobile. A full interview still needs desktop display capture.

![Guest profile form](docs/login.jpg)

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

Google OpenID Connect uses an authorization code with PKCE, state, nonce and signed ID token validation. The Worker checks issuer, audience and verified email, keys accounts by Google subject, and stores a digest of the seven-day session cookie. The cookie is Secure, HttpOnly and SameSite=Lax. Dashboard mutations check the requesting origin and active account. The [Learners admin view](https://sarvam-panelcoach.pages.dev/admin/learners) requires Google administrator or authorized reviewer access and displays aggregate engagement, score changes and estimated interview costs. Tutor drafts are excluded.

1. Create a [Google web client](https://console.cloud.google.com/auth/clients). Configure the callback as `https://sarvam-panelcoach.pages.dev/api/auth/google/callback` for this deployment. For a fork, use its exact `SITE` origin plus `/api/auth/google/callback`. Serve frontend and API on the same origin. Add test users or configure public access in Google Auth Platform.
2. With the base schema already applied, run these commands in `worker/`. Enter the values at the secret prompts. Keep both credentials out of Vite variables.

```sh
wrangler d1 execute sarvam-interview-db --remote --file learners.sql
wrangler d1 execute sarvam-interview-db --remote --file reviewers.sql
wrangler secret put SUPER_ADMIN_EMAIL
wrangler secret put GOOGLE_CLIENT_ID
wrangler secret put GOOGLE_CLIENT_SECRET
wrangler deploy
```

3. Deploy Pages with its existing Worker service binding. Log in, save a drill and open the same account on a second browser to verify synchronization. The Google button uses the [official Google branding assets](https://developers.google.com/identity/branding-guidelines).

From the repository root, run `node --test worker/learners.test.mjs` with Node 22.24 or newer. The suite uses local SQLite and synthetic signed Google tokens to exercise callback validation, ownership checks, cross-session reads, logout and deletion. With Chrome and Python Playwright installed, run `python tests/learner_browser.py https://sarvam-panelcoach.pages.dev` to reach Google's account selector and test the UI with synthetic dashboard responses. This test refreshes the screenshots without storing personal accounts or credentials.

## Try the learning loop in about 90 seconds

Open **Skill Studio** on a phone or computer. No sign-in, camera or screen share is needed for the guided exercise. Full interviews retain their separate desktop device checks.

1. Choose an interview and one of its gaps, type any new skill, or choose independent practice. Select **SQL · Deduplication** for the optional SQLite exercise. Open **+ → SQL lab** to run a read-only query on five example rows. Other topics have **+ → Workpad** for code or notes and tutor review without execution. Select **Check my answer**. You can pause as long as needed while drafting.
2. Expand **Evidence and example**. Ask the tutor why ordering matters. Try explaining how a tie could change the result.
3. Work through a new situation targeting your missing evidence. Describe the action, explain why it works and give a check for success in separate sentences. Select **Reassess** and compare both answers. Print the comparison or save it as PDF through the browser.
4. After a panel interview, select **Learn with AI tutor** on a priority or start a day from the seven-day plan. Each drill has two examples. A check mark means the pair was completed with local saving enabled. It makes no claim about mastery.

After a teach-back, **Your learning progress** compares the first and second attempts for concrete action, reasoning and verification. It highlights newly evidenced criteria and names any that remain missing. An unchanged score is shown as an unfinished practice step, not a claim of improvement; **Practise this skill again** starts another scenario.

![Choose a skill and interview](docs/skills.jpg)

![Guided tutor conversation](docs/studio.jpg)

![Live voice coaching with synthetic learner input](docs/voice-studio.jpg)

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
  A --> W[Worker checks ownership and issues room token]
  W --> L[LiveKit room]
  L --> S[Saaras streaming recognition]
  S --> T[Sarvam 105B voice tutor]
  T --> B4[Bulbul streaming synthesis]
  B4 --> L
  T --> E2[Evidence and D1 reassessment]
  T --> Cards[Concept cards and verified links over room data]
```

The [Worker](worker/tutor.js) calls `sarvam-105b` for hints and assessment. The tutor receives the selected skill, goal, dialogue and previous attempt. When an interview is selected, the Worker checks account ownership or candidate session proof before fetching the JD, panel, rubric, interview turns, answers and gap analysis from D1. The tutor can use the interview for coaching, but only passages from the new answer count for scoring. Editable dictation feeds the written draft. Live voice displays the current conversation in the same workspace. Hint and replay actions sit under the latest response. Use the microphone to dictate and the square to stop and review. The up arrow asks the tutor without scoring. Select **Check my answer** to score. Enter asks for help, while Ctrl/Command + Enter submits for scoring. The model selects numbered passages for action, reasoning and verification. Server code checks the passage references and counts distinct evidence, with one third of the score per criterion. This small coaching rubric is separate from the weighted interview rubric. A single sentence covering multiple ideas can undercount evidence. AI judgments vary and require human review.

![Example comparison from a synthetic SQL exercise](docs/retry.jpg)

**Live voice.** The Worker checks interview ownership or the candidate session before issuing a short-lived microphone-only room credential. The voice tutor streams Saaras recognition, Sarvam 105B conversation and Bulbul synthesis over LiveKit. The tutor can retrieve original turn evidence, show visual cards, look up verified courses and assess an oral teach-back. Signed-in learners can revisit the result in their dashboard. Written practice also supports editable microphone clips.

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

### Sarvam 105B

**Plan the interview, then teach from the answer.** Before the first question, PanelCoach gives `sarvam-105b` the job requirements, résumé, scoring rubric and panel configuration. The planner assigns objectives to each persona’s question slots. As the interview progresses, LangGraph gives each stage its own prompt plus the plan and conversation history. Before a panelist speaks, the workflow screens the proposed question against earlier turns. That lets a specialist probe a missing detail without asking the learner to tell the same story again. [Stage prompts](agent-python/prompts.py) · [Context and question screening](agent-python/context.py)

The evaluator ties coaching priorities to interview turns. When the learner opens a gap in Skill Studio, the voice tutor can retrieve the authorized turn, show a worked example, find a learning resource or request a reassessment. For example, a tutor can revisit *how the learner chose the newest order* and ask how they would verify the result on a different dataset. The learner gets a second chance to demonstrate the specific reasoning missing from the interview. Voice tutor tools in the deployed agent (source scheduled for the public sync)

### Saaras v4

**Give the learner time to think out loud.** LiveKit sends microphone audio to `saaras:v4` with automatic language detection and up to ten key terms from the interview plan. Those terms give recognition context for the technical vocabulary the panel expects. The agent collects interim and final transcript fragments into the draft for the current question. A three-second thinking pause can finish a fragment while the answer stays open. Saying “submit answer” or pressing **Submit answer** hands the turn back to the panel. [Live listener](agent-python/agent.py) · [Draft and spoken commands](agent-python/answers.py)

Skill Studio also supports short dictation through the speech-to-text REST endpoint. It returns editable text, so a learner can correct a misheard technical term before asking for feedback. [Studio dictation](worker/tutor.js)

### Bulbul v4 Flash

**Make a panel handoff audible.** Once the chair selects the next speaker, the interview agent updates the `bulbul:v4-flash` synthesizer with that persona’s voice ID and output language. A specialist can ask a follow-up in their configured voice, then the original interviewer can resume in theirs, all in the same LiveKit room. An admin can preview a voice while configuring a persona. [Speaker handoffs](agent-python/agent.py) · [Regional voice catalog](worker/catalog.js)

In Skill Studio, the learner chooses the tutor language and speaker in **Skill Check**. The live tutor uses that pair to speak its explanations and follow-ups. A learner can hear the exercise in Tamil, for example, and still use the chat transcript to inspect a technical term.

### Document AI

**Turn an existing résumé or job description into interview context.** A PDF upload starts a Document AI Parse job requesting Markdown. The Worker polls its status at five-second intervals, retrieves the result and collects the extracted text. The résumé supplies candidate background; the JD supplies role expectations. Together they let the planner ask about a project the learner actually described and connect it to a requirement for the selected role. [Document processing](worker/sarvam.js) · [Planner inputs](agent-python/context.py)

Learners and admins can also type or paste the same information. That path skips the parsing charge and the wait for extraction. For uploads, the Worker captures the job ID and processed-page count when available for usage review. [Intake and usage tracking](worker/index.js)

### Prism

**Decide when a second interviewer would add value.** After a submitted answer, the supervisor proposes a follow-up topic and specialist. At the same time, `sarvam-prism` estimates whether that answer left an important evidence gap another specialist could probe. PanelCoach combines the supervisor’s criticality score (70%) with Prism’s probability (30%) when both are available. If Prism times out, the chair can still use the supervisor’s recommendation. [Prism decision request](agent-python/coaching.py) · [Recommendation and tracing](agent-python/agent.py)

Timing belongs to the chair. For a gap identified on question one, an eligible specialist can raise a hand during question two and take question three. The learner can finish the current answer, and the admin trace records the source turn, reason and scheduled handoff. Prism’s probability informs that intervention only; it contributes no points to the learner’s score. [Chair timing and quotas](agent-python/chair.py)

### Sarvam Translate

**Make the study plan usable in the learner’s preferred reading language.** After evaluation, PanelCoach sends the priority action steps and seven daily drills to `sarvam-translate:v1` for the selected study-note language. A learner can interview in English and take home Tamil practice instructions, for example. The original answer, rubric evidence and score stay attached to the assessment. [Translation scope and supported languages](agent-python/coaching.py)

The scorecard and downloadable PDF display the translated guidance alongside the English source. If translation is unavailable, the English plan remains usable, so a temporary service failure does not hold up the learner’s next exercise. [Scorecard rendering](frontend/learning.tsx) · [PDF rendering](agent-python/report.py)

## Public release history

This repository starts with a snapshot of the existing PanelCoach application (source revision 6762853, December 25, 2026). The interview agent, learner login, skill drills and live deployment predate this repository. Subsequent commits document changes to that baseline. See the [five-day release plan](docs/five-day-sync.md) for the staged source sync.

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
* **Access boundaries.** The Worker checks signed invitations, session nonces, separate admin authorization and agent callback secrets. Keep invitations, signed PDF URLs and exported logs private. The Worker checks the Google session on every admin request. Only the verified email configured in the Worker secret SUPER_ADMIN_EMAIL can change live settings or view raw data.
* **Model boundaries.** Prompts treat documents and transcript content as untrusted evidence. Schema checks, bounded retries, repeat screening and deterministic scoring reduce failure impact. Prompt injection and semantic repetition remain possible. Search providers receive vocabulary-filtered terms. They never receive a full candidate record.
* **Operational review.** Confirm data retention, deletion, access logging, accessibility and applicable consent requirements before onboarding real candidates. No regulatory certification or independent security audit is claimed.

## Context, cost and debugging

Sarvam throttles per account and API. Check the account dashboard for the active plan's limits. The Worker and Python REST clients allow at most three attempts for transient 429, 500, 502 and 503 responses. They apply exponential backoff with jitter and respect `Retry-After`. When the requested delay exceeds five seconds, the operation returns control to the caller. Authentication, invalid input, depleted credits and exhausted seat budgets require corrective action. The Worker passes a retry delay to the client when supplied. [Rate limits](https://docs.sarvam.ai/api/getting-started/rate-limits) · [Error codes](https://docs.sarvam.ai/api/getting-started/errors-troubleshooting)

Document AI status polling runs at five-second intervals. Ambiguous submission failures do not automatically create a second job. Translation keeps English feedback when capacity is unavailable. LiveKit manages speech WebSocket reconnects separately, with two retries configured. Run `node --test worker/sarvam.test.mjs` and `python tests/test_provider.py` to simulate these REST failure cases without consuming credits.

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

**1. Prepare Python on your platform.** On Windows PowerShell run `py -3.12 -m venv .venv`, then `.venv/Scripts/python.exe -m pip install -r agent-python/requirements.txt`. On macOS run `python3.12 -m venv .venv`, then `source .venv/bin/activate` and `python -m pip install -r agent-python/requirements.txt`. Run the npm install commands above on both platforms. PowerShell also accepts `npm.cmd` and `npx.cmd`.

**2. Configure local services.** Set `SITE=http://localhost:5173` in ignored `worker/.dev.vars` along with the Worker credentials below. Use the same development LiveKit project and agent key in the ignored root `.env`. Set `CF_WORKER_URL=http://localhost:8787` there. For local Google login register `http://localhost:5173/api/auth/google/callback` as a development callback.

**3. Start the API.** From `worker/`, run these commands in either shell.

```sh
npx wrangler d1 execute sarvam-interview-db --local --file schema.sql
npx wrangler d1 execute sarvam-interview-db --local --file learners.sql
npx wrangler d1 execute sarvam-interview-db --local --file reviewers.sql
npx wrangler d1 execute sarvam-interview-db --local --file tutor-rooms.sql
npx wrangler dev --port 8787
```

**4. Start the frontend and voice worker.** Open two terminals at the repository root. In the first run `npm run dev --prefix frontend -- --port 5173`. Vite proxies API requests to the local Worker. In the second run `.venv/Scripts/python.exe agent-python/agent.py dev` on Windows or `.venv/bin/python agent-python/agent.py dev` on macOS. Visit [the local app](http://localhost:5173).

## Cloud deployment and secrets

Use separate credentials for each environment. Keep `.env`, `.dev.vars` and deployment tokens out of Git. Browser-visible Vite variables must contain only public settings.

| Where | Configuration |
| --- | --- |
| Worker and agent | `SARVAM_API_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `AGENT_KEY` |
| Worker | `SUPER_ADMIN_EMAIL`, `JWT_SECRET`, optional `RESEND_API_KEY` |
| Agent search | `TAVILY_API_KEY` and `serper_api_key` in local `.env` and Space secrets. The Serper adapter also accepts `SERPER_API_KEY`. |
| Gradio Space | `CF_WORKER_URL` set to the Worker origin. Callbacks authenticate with `AGENT_KEY`. |
| Pages | The `API` service binding in [frontend/wrangler.toml](frontend/wrangler.toml) points to the deployed Worker. |

Generate independent random values for the admin, signing and agent keys. Set Worker secrets with `wrangler secret put NAME` in `worker/` and configure corresponding Space secrets. Sign in to Wrangler before deployment.

1. Set the D1 ID, `SITE`, `FROM` and `HF_PYTHON_BACKEND_URL` in [worker/wrangler.toml](worker/wrangler.toml). Use your own D1 database for a separate environment. From `worker/`, apply the schema and deploy.
   ```sh
   wrangler d1 execute sarvam-interview-db --remote --file schema.sql
   wrangler d1 execute sarvam-interview-db --remote --file learners.sql
   wrangler d1 execute sarvam-interview-db --remote --file reviewers.sql
   wrangler d1 execute sarvam-interview-db --remote --file tutor-rooms.sql
   wrangler deploy
   ```
2. Publish the contents of [agent-python](agent-python/) to the Gradio Space root. Preserve the Space README frontmatter, `packages.txt` and `requirements.txt`. The dashboard on port 7860 supervises the named LiveKit agent. The optional ZeroGPU diagnostic measures speech-band energy, clipping and level on up to twelve seconds of separate test audio.
3. From `frontend/`, run `npm run build` and `wrangler pages deploy dist --project-name sarvam-panelcoach --branch main`. The Pages Worker proxies `/api` to the backend.
4. Check [agent readiness](https://sarvam-panelcoach.pages.dev/api/agent-health). This calls the Gradio status function to verify registration. The public Space proxy can return an HTML shell for `/health`.

### Recording and retention

Recording defaults to disabled. Once R2 is enabled, run [enable-recording.ps1](worker/enable-recording.ps1) from `worker/` to create the private bucket, bind it and apply the five-day lifecycle rule to `recordings/`. Admins can then opt in per scheduled interview. The client sends 30-second composite WebM chunks via signed Worker URLs. PDFs fall back to D1 without R2.

The recording lifecycle does not delete transcripts, extracted text, PDFs, traces or proctoring events. Define a separate retention and access policy before handling real learner data. Service quotas and Sarvam credits apply.

## Verification

### Language coverage check

The interview setup and Worker accept English plus all 22 study-note languages listed above. A short live Sarvam smoke check returned synthesized audio for each of the 11 offered Bulbul output languages and nonempty translated text for each of the 22 regional `sarvam-translate:v1` targets. These checks verify API acceptance of the configured language codes and speaker pairs; they do not establish equal pronunciation quality, transcript accuracy, or a complete two-way voice conversation in every language. The automated language-catalog check is `node --test worker/languages.test.mjs`.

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
