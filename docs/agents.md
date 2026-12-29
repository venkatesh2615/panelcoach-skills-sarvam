# How PanelCoach uses AI

[Project overview](../README.md) · [Page gallery](responsive-review.md) · [Ask AI](#ask-ai-page-by-page) · [Interview](#the-live-interview) · [Tutor](#one-tutor-three-modes) · [Guardrails](#guardrails-and-evaluation)

**What happens when a learner misses a question?** Imagine a developer who proposes promoting a database replica but never checks replication lag. The panel records the answer. The learner can inspect the feedback, ask for a practice plan, bring a lecture into the tutor and explain the decision again. The practice result stays separate from the interview score.

## What we count

| Component | Count | Responsibility |
| --- | --- | --- |
| Ask AI | 1 shared assistant, 15 page contexts | Seven guidance contexts, two personal contexts and six admin contexts. The Worker selects the instructions, data and permitted outputs. |
| Interview | 3 panel personas per panel | A chair coordinates speakers, follow-ups and handoffs in one interview room. The personas share the session. |
| Tutor | 1 tutor, 3 learning modes | Chat, dictation and live voice support interview practice, document study and lecture study. The live tutor registers nine tools. |

There is no separate autonomous process for each page, language, persona or tool. [LiveKit dispatch](../agent-python/agent.py) routes interview and tutor rooms through the registered `panelcoach` service. The [Worker](../worker/index.js) handles web requests, session checks and records.

## Ask AI page by page

[Starter questions](../worker/ask-starters.js) cover all 15 contexts in 11 languages. The first follows the interface language. Two more rotate when you open the drawer or start a new chat. Selecting a starter requests a response in its language. The server matches its original intent for guide retrieval and learner tools.

Each row names the page, the server's context key, a request to try, and the boundary of the response. The [assistant UI](../frontend/AskAI.tsx) supplies starter prompts, new chat, history, reply references and feedback. The [server](../worker/ask.js) checks access again on each request.

### Getting started and setup

| Page and key | Ask in your own language | Grounding and permitted action |
| --- | --- | --- |
| [Home](responsive/home-1366.png) · `home` | “Can I practise a backend interview in Tamil?” | Product guide and enabled role names. Explains how to start. Cannot infer sign-in status or eligibility. |
| [Tour](responsive/tour-1366.png) · `tour` | “How does a retry work?” | Guide excerpts about the walkthrough. No learner record is needed. |
| [Guest dashboard](responsive/guest-1366.png) · `guide` | “What will I keep if I sign in?” | Explains product behavior from the guide. No private dashboard lookup. |
| [Document setup](responsive/document-1366.png) · `document` | “How do I study a scanned page?” | Explains input options and consent. The upload form handles the file. Passage questions belong in the tutor after import. |
| [Video setup](responsive/video-1366.png) · `video` | “What can I do if captions are unavailable?” | Explains lecture links and transcript options. The assistant does not fetch a video on the user's behalf. |
| [Practice](responsive/practice-ask-1366.png) · `practice` | “Which published role suits a Python developer?” | Guide and enabled panels. A validated role suggestion can populate the form. The learner supplies background, consent and submission. |
| [Device check](responsive/lobby-1366.png) · `lobby` | “My microphone is blocked. How can I join?” | A lobby token selects the invitation and limited session settings. Setup help only. The Worker checks that the interview has not started both before and after generation. |

### Personal learning

| Page and key | Ask | Grounding and permitted action |
| --- | --- | --- |
| [Signed-in dashboard](responsive/learner-ask-1366.png) · `learner` | “Use my latest feedback to build a seven-day plan.” | Up to eight saved practice summaries and evidence from the latest linked report. Review the plan, save it explicitly or open it in Skill Studio. Course discovery requires a resource request. |
| [Candidate report](responsive/report-1366.png) · `report` | “What did I miss in answer two?” | The session token must match the record and current nonce. Uses authorized feedback and answer evidence to suggest one practice goal. It cannot change the original mark. |

**Resource search.** Try “Find Tamil SQL courses.” The [search helper](../worker/ask-tools.js) builds a query from a supported topic and language. Depending on configuration it can use Tavily or Serper. It filters result URLs and can fall back to search links. A link does not establish the teaching language or quality of a course. The search query does not include a résumé or the full conversation.

### Admin workspace

| Page and key | Ask | Grounding and permitted action |
| --- | --- | --- |
| [Personas](responsive/personas-1366.png) · `personas` | “Draft a Hindi-speaking database interviewer.” | Role and language catalogue. Suggests name, role, skills and a supported language. Review the voice, image and fields in the editor. |
| [Panels](responsive/panels-1366.png) · `panels` | “Change just the rubric weights to 35, 30, 20 and 15.” | Selected panel, rubric and persona catalogue. Four positive integer weights must total 100. A replacement panel must contain three valid role and skill entries. |
| [New interview](responsive/invite-1366.png) · `invite` | “Prepare a backend invitation and tell me what is missing.” | Enabled roles, user-provided fields and local scheduling context. A draft can populate the editor. Only the normal form can send an invitation. |
| [Reviews and audits](responsive/audit-ask-1366.png) · `audit` | “Compare this week's cost with last week's. How much usage is missing?” | Worker-calculated rolling 7- and 30-day windows and prior periods. Guests get guidance only. The owner can inspect seven-day assistant usage by page. Missing usage is unknown. |
| [Interview review](responsive/review-1366.png) · `review` | “Which answer supports this feedback?” | The selected authorized review and available trace events. Redaction follows the review API. No score updates. |
| [Learners](responsive/cohort-1366.png) · `cohort` | “Show the largest practice gains and the number eligible.” | Server-calculated gain, completed pairs, interviews and cost. Up to five results per metric, only with at least three eligible records. These metrics do not determine hiring suitability. |

The admin session determines whether an owner, reviewer or guest can see the underlying data. A draft does not grant edit rights. For owner invitation previews, [approval](../worker/ask-approval.js) binds the saved fields, panel version, principal and thread to a single-use, five-minute decision. Acceptance releases fields to the editor. The administrator still checks and sends the form.

## What happens on each turn

1. **Authorize.** The Worker checks the session, page, role and relevant record. Threads are scoped by principal, page and record. Changing a URL or passing an owner ID cannot grant access.
2. **Retrieve.** The server chooses guide excerpts, permitted record summaries or calculated aggregates according to the page. It reuses product APIs and controlled database queries. The model receives no arbitrary SQL or general browser tool.
3. **Build context.** [Ask AI messages](../worker/ask-context.js) combine scoped instructions, recent complete exchanges, an optional reply reference, dated evidence and the latest request. Evidence and history are untrusted. Whole items are trimmed to fit the request budget. Oversized requests may require a shorter reference.
4. **Validate and present.** Sarvam 105B proposes text, short follow-ups and optional structured fields. Server validation checks role IDs, weights, language choices, plan shape and allowed links. Activity labels report operations such as reading a report. They reveal no private reasoning.
5. **Keep the user in control.** The signed-in learner can use an [AG-UI event stream](../worker/ask-stream.js) for progress, answers and cards. A saved turn can be reloaded after interruption. Invitation approval uses a separate interrupt. `ASK_STREAM=0` on the Worker or `VITE_ASK_STREAM=0` at build time restores JSON and manual form paths.

**Memory.** Ask AI sends up to six recent complete exchanges plus a requested reply reference. New chat starts a separate thread. A thread accepts up to 40 questions. Signed-in threads expire after 30 inactive days, with 24-hour windows for guests, lobby and report. D1 holds threads, turns, feedback, run records and explicitly saved plans. Browser-local guest study material has a separate lifecycle. Thread expiry does not imply deletion of an interview, plan or recording.

## The live interview

The [chair](../agent-python/chair.py) sequences the three interviewers. The [room agent](../agent-python/agent.py) manages spoken turns and interruptions. The active interview hides Ask AI, and the lobby authorization closes at interview start. Afterward the report can explain a turn score out of five separately from the overall score out of 100. A skipped answer supplies no evidence of a mistake.

## One tutor, three modes

| Mode | Evidence | Learner action |
| --- | --- | --- |
| [Interview practice](responsive/interview-1366.png) | Selected question, actual answer and feedback when available | Explain a decision, give a reason and describe a check. Compare a retry with the first attempt. |
| [Document](responsive/pdf-1366.png) | Page or numbered note segment | Reopen a passage in the Study guide, ask for an example or take a quiz on it. |
| [Lecture](responsive/lecture-1366.png) | Timestamped transcript or untimed segment | Jump to a verified moment, revisit the excerpt and practise explaining it. Untimed text has no invented seek target. |

**Conversation example.** After an explanation at `04:37`, a learner says “Thanks”, then “Hi”, then “Can you give me a simpler example of that?” The tutor should acknowledge the social turns briefly, keep the earlier passage available and give a fresh example. A request combined with thanks still needs an answer. Recent citations help select excerpts. A citation confirms that the reference exists. Check the explanation against the passage.

[Skill Studio](../frontend/studio.tsx) starts live voice once a lesson is ready. A tab-local list of recent lesson identifiers lets the tutor welcome returning learners. This marker stores neither audio nor a transcript and does not restore a full conversation after reload. Choose **Enable audio** if the browser blocks playback or **Switch to chat** to type or dictate. The [chat context](../worker/tutor-context.js) uses up to six recent pairs and eight excerpts. The [voice context](../agent-python/tutor_context.py) starts with up to four prior pairs and four initial excerpts, with additional room passages available through lookup. These limits can shrink to fit the context budget. The [assessment path](../worker/tutor.js) isolates the current answer from prior coaching and scores. Independent topic practice is also available without a linked interview.

### Nine live tutor tools

The [voice agent](../agent-python/tutor_agent.py) registers the following functions. Availability of useful results depends on the room's authorized material.

| Tool | Purpose and limit |
| --- | --- |
| `fetch_interview_turn_context` | Read the authorized interview turn for targeted practice. |
| `fetch_source_chunk` | Find a passage by reference or words in the room's source excerpts. |
| `jump_to_document_page_and_highlight` | Open a document page only when the supplied quote matches its text. |
| `seek_youtube_and_capture_moment` | Check the timestamp label and seconds against the source before requesting a seek. |
| `show_visual_concept_card` | Display a structured explanation with key points. |
| `generate_quiz` | Request a three-question quiz for the current material. |
| `generate_diagram` | Request a diagram to explain a relationship or process. |
| `search_verified_learning_resources` | Look up resources for the active skill on request. External content still needs review. |
| `evaluate_and_save_reassessment` | Check the skill and match the explanation to the latest spoken turn before requesting assessment. The voice prompt asks for permission first. This does not rewrite the interview. |

## Guardrails and evaluation

**Enforcement.** Authentication, record scope, source ownership and version checks, draft validation and invitation approvals run in code. Conversational behavior, teaching style and requests for consent in speech also depend on model instructions. Treat generated explanations as reviewable suggestions. Check important details against the source.

**Operations.** Default Ask AI daily model budgets are 30 for the guest bucket and 150 for a signed-in user, with a separate burst limit. [Review quota controls](../worker/burst.js) can raise eligible limits temporarily. Per-turn and conversation usage, latency, tool activity and estimated rupees help explain cost. The [pricing helper](../worker/cost.js) uses estimates. Missing usage must remain visible. Tutor logs can emit redacted summaries with `COACH_METRICS=1`.

**Reproduce focused checks** from the repository root with Node 22, installed Worker dependencies and the Python test environment.

```sh
node --test worker/ask.test.mjs worker/tutor.test.mjs worker/review-quota.test.mjs
python -m unittest discover -s tests -p "test_tutor*.py"
```

[Ask AI tests](../worker/ask.test.mjs) cover access and action boundaries. [Tutor tests](../worker/tutor.test.mjs) check evidence, context and scoring. [Voice context tests](../tests/test_tutor_context.py) check limits and mode-specific instructions. The [responsive review](responsive-review.md) covers layout. None of these checks establishes learning outcomes, hiring validity or end-to-end availability of third-party services.
