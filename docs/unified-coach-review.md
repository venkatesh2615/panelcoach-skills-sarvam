# PanelCoach · three ways into one learning loop

## The story

A customer paid. The order is missing. A junior engineer can describe failover in Tamil and English, yet misses one question in the interview. How do we know it is safe to promote the standby?

Start with the actual answer and the panel's follow-up. Bring up a lecture moment about replication lag and a page about fencing stale writers. Ask the learner to explain safe promotion in their own words. Test the same skill in a different failure. Put the two attempts side by side with evidence for action, reasoning and verification.

This is a demo storyboard. Today the learner chooses the material. Automatic cross-source matching and a unified evidence timeline are future work. Show actual scores, including flat results. One practice score cannot establish mastery or hiring readiness.

| Mode | Entry | Tutor tools | Evidence of progress |
| --- | --- | --- | --- |
| Interview | Role, consent and a live panel | Specialist handoff, turn feedback, targeted retry | The learner supplies a missing check on a new problem |
| Document | Sample, notes, dictation or consented upload | Page buttons, excerpts, quiz, diagram | Explain one idea, find the passage and apply it |
| Video | Lecture, sample or transcript | Chapters, timestamp buttons and replay where available | Predict the next step before replay, then explain the decision |

Use the learner's preferred language for explanations. Preserve source wording for quotations. Interface language, voice language and external course language are separate settings and claims.

## Stateless tools and stateful agents

| Boundary | Scope | Failure behavior |
| --- | --- | --- |
| Page guide | Stateless FAQ search, role catalogue and page links with bounded chat memory | Ask for clarification. Guest guide cannot read learner history |
| Admin assistant | Current role and workspace checked on each request | Draft fields for the existing form. Keep save, consent and sending under human control |
| Dashboard | Signed-in learner's recent attempts, report and saved plan | Label missing evidence, show when a template is used, send only a controlled topic and language to search |
| Source retrieval | Stateless selection from the current source | Identify missing coverage. Guest search can be lexical only |
| Tutor | Active lesson, attempts, dialogue and optional learner history | Clear old cards and voice log on a topic change. Evaluate an explicit attempt, never a navigation event |
| Verifier | Current answer, its evidence spans and retrieved passages | Remove unmatched explicit citations and unsupported quotations. Flag uncertainty. Prism may veto credit, never add unsupported credit |
| Voice room | Bounded excerpts and dialogue | Retain a text route when speech is unavailable. Full-source live retrieval remains a priority |

Ask AI helps with setup and support. A single tutor owns the active lesson, voice and assessment. Keep assistance out of a live graded interview. Show observed tool actions, elapsed time and metered cost. Avoid exposing private reasoning, contact details or source text in operational logs.

## Interface rules

Keep the page intact behind the right-hand dialog. On phones use full width. Keep close, new chat, history, the composer and the AI caution reachable. Long conversations and long pages scroll inside their reading areas.

Use charcoal text on white, indigo actions and labeled status chips. Move focus to a new quiz or diagram, then respect manual scrolling. A citation opens a passage or seeks to a chapter. A matching reference confirms that the location exists. It cannot prove every paraphrase is correct.

## Next delivery sequence

1. **Connect the modes.** Assign stable skill IDs. Let a learner attach selected pages and timestamps to one report gap. Track source revision, account and permission. Test returning from a chapter to the same retry and revoking access after source deletion.
2. **Bring voice to parity.** Retrieve authorized passages on demand beyond the initial excerpt window. Test interruption, resume, language switching, noisy microphones and source jumps on physical phones and laptops.
3. **Make cards measurable.** Track tool request, validation, render and learner action separately. Add keyboard and screen-reader tests for quiz choices, explanations, diagram expansion and restored focus. Offer text alternatives when rendering fails.
4. **Evaluate learning.** Use reviewed tasks across all three modes and 11 interface languages. Include unanswerable questions, invented citations, injected instructions, translation drift and disputed scores. Compare first attempt, retry and a delayed unseen problem. Report denominators and human review disagreements.
5. **Release gates.** Require zero unauthorized reads or writes and no duplicate invitation on retry. Measure source lookup success, missing cost coverage, latency and tool failures. Keep TEST_HIGH_QUOTAS disabled on public environments. Verify D1 includes learners.sql and sources.sql. Meter speech, search, embeddings, transcription and files separately from text tokens.

Local synthetic tests cannot demonstrate production concurrency, physical-device compatibility, live voice quality, public YouTube availability or educational outcomes.
