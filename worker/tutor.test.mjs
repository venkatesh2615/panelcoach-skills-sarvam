import test from "node:test";
import assert from "node:assert/strict";
import { grade, tutor } from "./tutor.js";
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
test("ignore fabricated evidence", () =>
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
