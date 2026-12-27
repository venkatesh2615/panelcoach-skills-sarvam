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
