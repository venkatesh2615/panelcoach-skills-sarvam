import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { SignJWT } from "jose";
import worker from "./index.js";
import { price } from "./cost.js";

test("costs use uncached and cached input separately, and missing usage stays unknown", () => {
  assert.equal(
    price({ model: "sarvam-105b", input: 1000, cached: 200, output: 20 }).inr,
    0.00855,
  );
  assert.equal(price({ model: "sarvam-105b" }).inr, null);
  assert.equal(price({ model: "bulbul:v4-flash", characters: 500 }).inr, 1);
  assert.equal(price({ model: "Document AI", pages: 2 }).inr, 1);
  assert.equal(price({ model: "saaras:v4", seconds: 60 }).inr, 0.49);
  assert.equal(price({ model: "sarvam-prism", input: 1000, cached: 0 }).inr, 0.004);
  assert.equal(price({ model: "sarvam-translate:v1", characters: 500 }).inr, 1);
  assert.equal(price({ model: "gemma4", input: 1000, output: 1000 }).inr, 0.125);
  assert.equal(price({ model: "embeddinggemma-2", input: 1000 }).inr, 0.002);
  assert.equal(price({ model: "dictate-v1", seconds: 60 }).inr, 0.49);
});
test("only the agent writes events, retries are idempotent and only admin sees them", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  db.exec(
    "INSERT INTO interviews(id,config,scheduled,nonce) VALUES('a','{}',0,'n')",
  );
  const env = {
    AGENT_KEY: crypto.randomUUID(),
    JWT_SECRET: crypto.randomUUID(),
    SITE: "https://example.test",
    DB: {
      prepare: (q) => ({
        bind: (...args) => ({
          run: () => db.prepare(q).run(...args),
          first: () => db.prepare(q).get(...args),
          all: () => ({ results: db.prepare(q).all(...args) }),
        }),
      }),
      batch: (stmts) => stmts.map((s) => s.run()),
    },
  };
  const sign = (kind) =>
    new SignJWT({ kind, id: "a", nonce: "n" })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(env.JWT_SECRET));
  const call = (path, key, body) =>
    worker.fetch(
      new Request(env.SITE + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { Authorization: "Bearer " + key },
        body: JSON.stringify(body),
      }),
      env,
      {},
    );
  const data = {
    events: [
      {
        id: "x",
        stage: "supervisor",
        model: "sarvam-105b",
        input: 100,
        cached: 0,
        output: 30,
        at: 1234,
      },
    ],
  };
  for(const f of ["learners.sql","reviewers.sql"])db.exec(readFileSync(new URL(f,import.meta.url),"utf8"))
  const candidate = await sign("session");
  assert.equal((await call("agent/a/events", candidate, data)).status, 403);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await call("agent/a/events", env.AGENT_KEY, data)).status,
      200,
    );
  assert.equal(
    (await call("admin/interviews/a/review", candidate)).status,
    403,
  );
  assert.equal(
    (await (await call("candidate/report/a", candidate)).json()).trace,
    undefined,
  );
  assert.equal((await call("admin/interviews/a/review",await sign("admin"))).status,403)

  env.SUPER_ADMIN_EMAIL="owner@example.org"
  db.exec("INSERT INTO learners(id,subject,name,email,joined,last_login) VALUES('owner','test','test','owner@example.org',1,1)")
  const digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("test"))).toString("base64url")
  db.prepare("insert into learner_sessions values(?,?,?)").run(digest,"owner",Date.now()+60000)
  const review = await (
    await worker.fetch(new Request(env.SITE+"/api/admin/interviews/a/review",{headers:{Cookie:"__Host-learner=test"}}),env,{})
  ).json();
  assert.equal(review.trace.length, 1);
  assert.equal(review.trace[0].inr, 0.00175);
  db.close();
});

test("tutor-agent events accept safe-integer timestamps, price tutor_agent LLM keys, and reject invalid timestamps", async () => {
  const db = new DatabaseSync(":memory:");
  for (const f of ["schema.sql", "learners.sql", "reviewers.sql", "tutor-rooms.sql"]) {
    db.exec(readFileSync(new URL(f, import.meta.url), "utf8"));
  }
  const roomId = "tutor-12345678-1234-1234-1234-1234567890ab";
  const now = Date.now();
  db.prepare("INSERT INTO tutor_rooms(id,owner,expires,config) VALUES(?,NULL,?,?)").run(
    roomId,
    now + 600000,
    JSON.stringify({ interview: null, skill: "Database Failover", lang: "en-IN" }),
  );
  const env = {
    AGENT_KEY: crypto.randomUUID(),
    JWT_SECRET: crypto.randomUUID(),
    SITE: "https://example.test",
    DB: {
      prepare: (q) => ({
        bind: (...args) => ({
          run: () => db.prepare(q).run(...args),
          first: () => db.prepare(q).get(...args),
          all: () => ({ results: db.prepare(q).all(...args) }),
        }),
      }),
      batch: (stmts) => stmts.map((s) => s.run()),
    },
  };
  const postEvents = (events) =>
    worker.fetch(
      new Request(`${env.SITE}/api/tutor-agent/${roomId}/events`, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.AGENT_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ events }),
      }),
      env,
      {},
    );

  // Reject float, string, missing, and unsafe integer timestamps
  for (const badAt of [123.45, "123456", undefined, Number.MAX_SAFE_INTEGER + 10]) {
    const res = await postEvents([
      { id: "bad-" + String(badAt), stage: "llm", model: "sarvam-105b", input: 100, output: 20, cached: 0, at: badAt },
    ]);
    assert.equal(res.status, 400, `Expected 400 for bad timestamp ${String(badAt)}`);
  }

  // Accept exact tutor_agent.py payload keys (input/cached/output) + voice STT/TTS events
  const okRes = await postEvents([
    { id: "t-llm-1", stage: "llm", model: "sarvam-105b", input: 1000, cached: 200, output: 20, at: now },
    { id: "t-stt-1", stage: "stt", model: "saaras:v4", seconds: 60, at: now + 1 },
    { id: "t-tts-1", stage: "tts", model: "bulbul:v4-flash", characters: 500, at: now + 2 },
  ]);
  assert.equal(okRes.status, 200);

  const rows = db.prepare("SELECT id, details, inr FROM agent_events ORDER BY at ASC").all();
  assert.equal(rows.length, 3);
  assert.equal(rows[0].inr, 0.00855);
  assert.equal(JSON.parse(rows[0].details).source, "tutor_room");
  assert.equal(JSON.parse(rows[0].details).tutorRoom, roomId);
  assert.equal(rows[1].inr, 0.49);
  assert.equal(rows[2].inr, 1);
  db.close();
});
