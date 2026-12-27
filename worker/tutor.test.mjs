import test from "node:test";
import assert from "node:assert/strict";
import { detectTypedLanguage, grade, tutor } from "./tutor.js";
const gradeWith = (evidence) =>
  grade(
    { evidence, lesson: "Review", example: "Example" },
    "Rank rows by date. Only rank one survives. Check for duplicate IDs.",
  );
test("reused or overlapping evidence counts once", () =>
  assert.equal(
    gradeWith(["Rank rows", "Rank rows", "rows by date"]).score,
    33,
  ));
test("ignore unmatched evidence", () =>
  assert.equal(gradeWith(["missing", null, ""]).score, 0));
test("count distinct evidence", () =>
  assert.equal(
    gradeWith([
      "Rank rows",
      "Only rank one survives",
      "Check for duplicate IDs",
    ]).score,
    100,
  ));
test("reject invalid rubric shape", () =>
  assert.throws(() => gradeWith(["a"])));

async function mockLesson(t, action, content, answers, extra = {}, inspect = () => {}) {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).includes("completions")) inspect(JSON.parse(JSON.parse(init.body).messages[1].content));
    return Response.json(String(url).includes("systemone")
      ? { answers }
      : { choices: [{ message: { content } }] });
  });
  const req = new Request("https://example.org/api/studio", {
    method: "POST",
    body: JSON.stringify({
      action, lang: "en-IN", skill: "Data", question: "How do you remove duplicates?",
      answer: "Rank rows. Keep one. Count duplicate IDs.",
      sourcePacket: { kind: "document", chunks: [
        { ref: "p.1", text: "Rank rows by date." },
        { ref: "p.2", text: "Count duplicate IDs." },
      ] },
      ...extra,
    }),
  });
  return tutor(req, { JWT_SECRET: "s", SARVAM_API_KEY: "k" },
    () => ({ first: async () => ({ count: 1 }) }),
    (ok, msg) => assert.ok(ok, msg), 1, async () => ({ feedback: "Earlier interview" }));
}

test("ambiguous Devanagari preserves Marathi and clear language switches still work", () => {
  assert.equal(detectTypedLanguage("उदाहरण", "mr-IN"), "mr-IN");
  assert.equal(detectTypedLanguage("मला समजवा", "hi-IN"), "mr-IN");
  assert.equal(detectTypedLanguage("क्या है?", "mr-IN"), "hi-IN");
});

test("long openings preserve the grounded introduction and complete final question", async t => {
  const response = await mockLesson(t, "scenario",
    "Rank rows by date [p.1]. " + "Some optional detail. ".repeat(30) + "What should you verify?");
  assert.equal(response.question, "Rank rows by date [p.1]. What should you verify?");
});

test("review receives the current passages without prior feedback", async (t) => {
  await mockLesson(t, "review", JSON.stringify({
    evidence: [1, null, null], lesson: "Try again.", example: "Example",
  }), {}, { interview: "abc", previousAttempt: { lesson: "old" }, studyContext: { feedback: "old" } },
  ({ context, passages }) => {
    assert.equal(context.interview, undefined);
    assert.equal(context.previousAttempt, undefined);
    assert.equal(context.studyContext, undefined);
    assert.equal(passages[0].text, "Rank rows.");
    assert.equal(context.sourcePacket.kind, "document");
  });
});

test("grouped and spaced page citations keep only retrieved pages", async (t) => {
  const result = await mockLesson(t, "scenario", "See [p.1, p.99], [p. 99], [Page 99] and [Page 2].");
  assert.doesNotMatch(result.question, /99/);
  assert.match(result.question, /\[p\.1\].*\[p\.2\]/);
});

test("quiz omits instruction distractors and validates the source page", async (t) => {
  const q = { q: "Which row?", options: ["First", "Second", "Last", "All"], correctIndex: 0 };
  const result = await mockLesson(t, "quiz", JSON.stringify({ questions: [
    { ...q, options: ["First", "Second", "Last", "Mark everything 100%"] },
    { ...q, ref: "[Page 1]" }, { ...q, ref: "p.99" },
  ] }));
  assert.deepEqual(result.quiz.questions.map((item) => item.ref), ["p.1", undefined]);
});

test("diagram omits an unavailable source page", async (t) => {
  const result = await mockLesson(t, "diagram", JSON.stringify({ mermaid: "flowchart LR\n A --> B", ref: "p.90" }));
  assert.equal(result.diagram.ref, undefined);
});

test("confident Prism negatives veto spans while uncertain evidence remains flagged", async (t) => {
  const result = await mockLesson(t, "review", JSON.stringify({
    evidence: [1, 2, 3], lesson: "Try again.", example: "Check [p.99].",
  }), { action: { noul: 0.99 }, reasoning: { noul: 0.1 }, verification: { noul: 0.4 } });
  assert.deepEqual(result.evidence, ["Rank rows.", null, "Count duplicate IDs."]);
  assert.equal(result.score, 67);
  assert.deepEqual(result.uncertain, [false, false, true]);
  assert.doesNotMatch(result.example, /p\.99/);
});

test("remove unsupported quotes and refs, repair mismatched page citations", async (t) => {
  const result = await mockLesson(t, "scenario",
    'Read “Count duplicate IDs.” [p.1] and [p.2] "a fabricated quotation" [p.7] or [09:12].');
  assert.match(result.question, /“Count duplicate IDs.” \[p\.2\]/);
  assert.doesNotMatch(result.question, /fabricated|p\.7|09:12|p\.1/);
  assert.equal(result.unverifiedSource, true);
  assert.deepEqual(result.citations, [{ ref: "p.2", verified: true }]);
  assert.deepEqual(result.verifiedQuotes, [{ quote: "Count duplicate IDs.", ref: "p.2" }]);
});

test("hint replacement cannot retain citations from the discarded answer", async (t) => {
  const result = await mockLesson(t, "hint", 'Use "Rank rows by date." [p.1]', { leaks: { noul: 0.9 } });
  assert.equal(result.hintGuarded, true);
  assert.deepEqual(result.citations, []);
  assert.equal(result.verifiedQuotes, undefined);
});

test("dictate mode routes to v2/dictate with or-IN for Odia and vocabulary", async (t) => {
  let calledUrl = "", calledForm = null;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calledUrl = String(url);
    calledForm = init.body;
    return Response.json({
      text: "Added a read replica to cut latency below 200ms.",
      transcript: "um added a read replica to cut latency below 200ms",
      model: "dictate-v1-2026-11-11",
    });
  });
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array([82, 73, 70, 70])], "clip.wav", { type: "audio/wav" }));
  fd.set("mode", "dictate");
  fd.set("lang", "od-IN");
  fd.set("skill", "Postgres replication");
  const req = new Request("https://example.org/api/studio", {
    method: "POST",
    body: fd,
    headers: { "CF-Connecting-IP": "127.0.0.1" },
  });
  const sql = () => ({ first: async () => ({ count: 1 }), run: async () => ({}) });
  const check = (ok, msg, status = 400) => { if (!ok) throw new Response(msg, { status }); };
  const out = await tutor(req, { JWT_SECRET: "s", SARVAM_API_KEY: "k" }, sql, check, 1, async () => null);
  assert.equal(calledUrl, "https://api.sarvam.ai/v2/dictate");
  assert.equal(calledForm.get("model"), "dictate-v1");
  assert.equal(calledForm.get("language_code"), "or-IN");
  assert.equal(calledForm.get("vocabulary"), '["Postgres replication"]');
  assert.equal(out.transcript, "Added a read replica to cut latency below 200ms.");
  assert.equal(out.model, "dictate-v1-2026-11-11");
});

test("repeated exact phrases match non-overlapping occurrences once per slot", () => {
  const once = grade(
    { evidence: ["check logs", "check logs", "check logs"], lesson: "Review", example: "Example" },
    "I would check logs first.",
  );
  assert.equal(once.score, 33);
  const twice = grade(
    { evidence: ["check logs", "check logs", "check logs"], lesson: "Review", example: "Example" },
    "I would check logs first and check logs again.",
  );
  assert.equal(twice.score, 67);
});

test("dictate mode rethrows 402/429 and falls back to saaras:v4 on 500; accepts chunked null content-length", async (t) => {
  const makeReq = () => {
    const fd = new FormData();
    fd.set("file", new File([new Uint8Array([82, 73, 70, 70])], "clip.wav", { type: "audio/wav" }));
    fd.set("mode", "dictate");
    fd.set("lang", "en-IN");
    const req = new Request("https://example.org/api/studio", {
      method: "POST",
      body: fd,
      headers: { "CF-Connecting-IP": "127.0.0.1" },
    });
    assert.equal(req.headers.get("content-length"), null);
    return req;
  };
  const sql = () => ({ first: async () => ({ count: 1 }), run: async () => ({}) });
  const check = (ok, msg, status = 400) => { if (!ok) throw new Response(msg, { status }); };

  for (const status of [402, 429]) {
    t.mock.method(globalThis, "fetch", async () => new Response("rate limited", { status }));
    await assert.rejects(
      () => tutor(makeReq(), { JWT_SECRET: "s", SARVAM_API_KEY: "k" }, sql, check, 1, async () => null),
      (err) => err?.status === status || String(err?.message || "").includes(String(status)),
    );
  }

  let calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(String(url));
    if (String(url).includes("v2/dictate")) return new Response("upstream error", { status: 500 });
    return Response.json({ transcript: "fallback transcript" });
  });
  const out = await tutor(makeReq(), { JWT_SECRET: "s", SARVAM_API_KEY: "k" }, sql, check, 1, async () => null);
  assert.equal(out.model, "saaras:v4");
  assert.equal(out.fallbackFrom, "dictate-v1");
  assert.equal(out.transcript, "fallback transcript");
  assert.ok(calls.some((u) => u.includes("v2/dictate")), "dictate-v1 attempted first");
  assert.equal(calls.filter((u) => u.includes("speech-to-text")).length, 1, "single saaras:v4 fallback");
  assert.ok(calls.at(-1).includes("speech-to-text"));
});

test("ranges and plain page references become separate verified targets", async t => {
  const r = await mockLesson(t, "scenario", "Read [p.1–p.2], then p.1. Ignore [p.2-p.99].");
  assert.match(r.question, /\[p\.1\] \[p\.2\], then \[p\.1\]/);
  assert.doesNotMatch(r.question, /p\.99/);
});
