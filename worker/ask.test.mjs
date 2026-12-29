import { makeD1, seedOwnerSession } from "./ask-fixture.mjs";
import worker from "./index.js";
import test from "node:test";
import assert from "node:assert/strict";
import { discover, ranking, summarize } from "./ask-tools.js";
import { starters, starterIntent } from "./ask-starters.js";

test("localized starters preserve the original page-specific retrieval intent", () => {
  assert.equal(Object.keys(starters).length, 11);
  for (const [locale, pages] of Object.entries(starters)) {
    const {heading, ...contexts} = pages;
    assert.ok(heading);
    assert.equal(Object.keys(contexts).length, 15);
    for (const [surface, questions] of Object.entries(contexts)) {
      assert.equal(new Set(questions).size, 3);
      questions.forEach((q, i) => {
        assert.ok(q.trim());
        assert.equal(starterIntent(surface, locale, q), starters["en-IN"][surface][i]);
      });
    }
  }
});
import { defaults } from "./panels.js";

async function setup(t, draft = { weights: [10, 20, 30, 40] }) {
  const { db, d1 } = makeD1();
  const { cookie } = await seedOwnerSession(db);
  const env = {
    SITE: "https://example.org",
    DB: d1,
    JWT_SECRET: "example-test-secret",
    SUPER_ADMIN_EMAIL: "owner@example.org",
    SARVAM_API_KEY: "fixture",
  };
  const device = crypto.randomUUID(),
    thread = crypto.randomUUID();
  let prompts = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/emails")) return Response.json({});
    prompts.push(JSON.parse(options.body).messages);
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              answer: "Compare the payments",
              followups: ["Example?"],
              draft,
            }),
          },
        },
      ],
      usage: {
        prompt_tokens: 1000,
        completion_tokens: 100,
        prompt_tokens_details: { cached_tokens: 500 },
      },
    });
  });
  const call = (opts = {}, auth = true, path = "ask") =>
    worker.fetch(
      new Request(env.SITE + "/api/" + path, {
        method: "POST",
        headers: {
          Origin: env.SITE,
          ...(opts.runId ? { Accept: "text/event-stream" } : {}),
          ...(auth ? { Cookie: cookie, "X-Workspace": "owner.owner-1" } : {}),
        },
        body: JSON.stringify(
          path === "ask"
            ? {
                thread,
                device,
                id: crypto.randomUUID(),
                op: "send",
                surface: "learner",
                question: "What next?",
                fresh: true,
                ...opts,
              }
            : opts,
        ),
      }),
      env,
      {},
    );
  return { db, call, prompts, thread };
}
test("stored history, context, memory, cost, ratings, erasure and identity isolation", async (t) => {
  const { db, call, prompts } = await setup(t);
  const id = crypto.randomUUID();
  const r = await call({ id });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.metrics.inr, 0.007625);
  assert.equal(body.draft, undefined);
  assert.equal((await call({ id })).status, 200);
  assert.equal(prompts.length, 1);
  assert.equal(
    (await call({ fresh: false, question: "Show an example" })).status,
    200,
  );
  assert.equal(prompts[1][2].role, "assistant");
  assert.equal((await call({ op: "load" }, false)).status, 401);
  assert.equal((await call({ op: "load", surface: "home" })).status, 404);
  assert.equal((await call({ surface: "home", id })).status, 404);
  assert.equal(
    (await call({ op: "rate", id, rating: "accuracy" })).status,
    200,
  );
  assert.equal(
    (await (await call({ op: "load" })).json())[0].rating,
    "accuracy",
  );
  assert.equal((await call({ op: "delete" })).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_turns").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_runs").get().n, 2);
});
test("permitted surfaces, no report or lobby access without matching token", async (t) => {
  const { call } = await setup(t);
  for (const surface of [
    "home",
    "tour",
    "practice",
    "invite",
    "personas",
    "panels",
    "audit",
    "cohort",
  ]) {
    const r = await call({ surface, thread: crypto.randomUUID() });
    assert.equal(r.status, 200, surface);
  }
  for (const surface of ["report", "lobby"])
    assert.equal(
      (await call({ surface, record: "other", op: "history" })).status,
      403,
    );
});
test("replaying a confirmed invitation creates only one interview and one mail request", async (t) => {
  const { call, db } = await setup(t);
  const b = {
    askRequestId: crypto.randomUUID(),
    name: "Test",
    roleId: defaults[0].id,
    email: "test@example.org",
    resume: "",
    scheduled: Date.now() + 600000,
  };
  const first = await call(b, true, "admin/interviews");
  assert.equal(first.status, 200);
  const id = (await first.json()).id;
  assert.equal((await (await call(b, true, "admin/interviews")).json()).id, id);
  assert.equal(
    (await call({ ...b, name: "Different" }, true, "admin/interviews")).status,
    409,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM interviews").get().n, 1);
  assert.equal(fetch.mock.calls.length, 1);
});
test("search passes only controlled terms to providers and rejects other domains", async (t) => {
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    assert.doesNotMatch(opts.body, /private|example.org/);
    return Response.json({
      results: [
        { title: "SQL", url: "https://example.org/" },
        {
          title: "SQL joins",
          url: "https://www.youtube.com/watch?v=abc12345678",
        },
        { title: "SQL", url: "https://www.youtube.com/redirect?q=unsafe" },
      ],
    });
  });
  const result = await discover(
    { TAVILY_API_KEY: "fixture" },
    "sql",
    "private@example.org",
  );
  assert.equal(result.links.length, 1);
  assert.match(result.links[0].url, /youtube/);
  assert.equal((await discover({}, "sql", "en-IN")).source, "Search links");
});
test("cost reconciliation, missing data, eligible rankings, draft validation", () => {
  const rows = Array.from({ length: 150 }, (_, i) => ({
    status: "Completed",
    scheduled: 100,
    inr: i ? 1 : null,
  }));
  assert.equal(summarize(rows, 7, 101).estimatedINR, 149);
  assert.equal(summarize(rows, 7, 101).missing, 1);
  assert.equal(
    ranking(
      [
        { completed: 0, gain: 90 },
        { completed: 1, gain: 3 },
      ],
      "gain",
    ).eligible,
    1,
  );
  assert.equal(
    validateDraft("panels", { weights: [1, 2, 3, 4] }, []),
    undefined,
  );
  assert.equal(validateDraft("home", { roleId: "test" }, []), undefined);
});

import { validateDraft } from "./ask.js";

test("saved plans are validated from stored turns and isolated from guest access", async (t) => {
  const draft = { skill: "SQL", days: Array(7).fill("Practise joins") };
  const { call, prompts, db } = await setup(t, draft);
  const id = crypto.randomUUID();
  assert.equal((await call({ id })).status, 200);
  assert.equal(
    (await call({ op: "save_plan", id: crypto.randomUUID() })).status,
    404,
  );
  assert.equal(
    (await call({ op: "save_plan", id, draft: { skill: "forged" } })).status,
    200,
  );
  assert.deepEqual(await (await call({ op: "plan" })).json(), draft);
  assert.equal((await call({ op: "plan" }, false)).status, 401);
  for (let i = 0; i < 7; i++)
    assert.equal(
      (await call({ fresh: false, question: "next " + i })).status,
      200,
    );
  assert.equal(prompts.at(-1).length, 14);
  assert.equal(prompts.at(-1)[1].content, "next 0");
  db.exec("UPDATE ask_threads SET expires=0");
  assert.equal((await call({ op: "load" })).status, 404);
  assert.deepEqual(await (await call({ op: "history" })).json(), []);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_turns").get().n, 0);
});
test("failed provider calls leave only operational metrics and can be retried", async (t) => {
  const { call, db } = await setup(t);
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 503 }),
  );
  const r = await call({ question: "sensitive text" });
  assert.equal(r.status, 503);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_threads").get().n, 0);
  assert.doesNotMatch(
    db.prepare("SELECT metrics FROM ask_runs").get().metrics,
    /sensitive text/,
  );
  assert.equal((await call()).status, 200);
  db.exec("UPDATE limits SET count=150 WHERE day<100000");
  assert.equal((await call({ fresh: false })).status, 429);
});

import { retrieve, comparison, learnerRequest } from "./ask-tools.js";
import { quotaLimit } from "./burst.js";
test("page guides survive FAQ reordering and remain usable by guests", async (t) => {
  const { call } = await setup(t);
  for (const [surface, url] of Object.entries({
    document: "/docs/new",
    video: "/video/new",
    guide: "/learner",
    tour: "/tour",
    audit: "/admin/reviews",
    personas: "/admin/personas",
  })) {
    assert.equal(retrieve("?", surface)[0].url, url);
    const r = await call({ surface, thread: crypto.randomUUID() }, false);
    assert.equal(r.status, 200, surface);
  }
  assert.equal((await call({ surface: "learner" }, false)).status, 401);
});
test("normal quotas are default, higher quotas require opt-in", () => {
  assert.equal(quotaLimit({}, 30), 30);
  assert.equal(quotaLimit({ TEST_HIGH_QUOTAS: "1" }, 30), 1500);
});
test("a resource request selects language and topic independently of saved gaps", () => {
  const r = learnerRequest(
    "Find a Tamil course about database replication",
    "security",
  );
  assert.equal(r.language, "ta-IN");
  assert.equal(r.topic, "database");
  assert.equal(r.plan, false);
  const p = comparison({
    current: {
      days: 7,
      estimatedINR: 32,
      metered: 2,
      completed: 3,
      missing: 1,
    },
    previous: {
      days: 7,
      estimatedINR: 0,
      metered: 0,
      completed: 2,
      missing: 2,
    },
  });
  assert.match(p, /Last 7 days/);
  assert.match(p, /no metered cost/);
  assert.match(p, /3 completed/);
});
test("remembering a course request does not repeat an external search", async (t) => {
  const { call } = await setup(t);
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              answer: "Database replication",
              search: { topic: "database", language: "ta-IN" },
            }),
          },
        },
      ],
    }),
  );
  const response = await (
    await call({ question: "What topic did I ask about? Answer in Tamil." })
  ).json();
  assert.equal(response.answer, "Database replication");
  assert.equal(response.activity.includes("Search links"), false);
});

import { PROTOCOL_VERSION } from "@ag-ui/core";
import { askMessages } from "./ask-context.js";
test("learner stream authenticates first, reports completed tools, and replays a durable answer once", async (t) => {
  const { call, db, thread, prompts } = await setup(t);
  const opts = {
    runId: crypto.randomUUID(),
    threadId: thread,
    id: crypto.randomUUID(),
    state: { malicious: "private-context" },
  };
  assert.equal((await call(opts, false)).status, 401);
  assert.equal((await call({ ...opts, resume: [{}] })).status, 400);
  const res = await call(opts);
  assert.match(res.headers.get("content-type"), /text\/event-stream/);
  const frames = (await res.text())
    .trim()
    .split("\n\n")
    .map((frame, i) => {
      assert.equal(frame.split("\n")[0], "id: " + (i + 1));
      return JSON.parse(frame.split("data: ")[1]);
    });
  assert.deepEqual(
    frames.map((f) => f.type),
    [
      "RUN_STARTED",
      "STATE_SNAPSHOT",
      "ACTIVITY_SNAPSHOT",
      "TOOL_CALL_START",
      "TOOL_CALL_ARGS",
      "TOOL_CALL_END",
      "TOOL_CALL_RESULT",
      "ACTIVITY_SNAPSHOT",
      "STATE_SNAPSHOT",
      "TEXT_MESSAGE_START",
      "TEXT_MESSAGE_CONTENT",
      "TEXT_MESSAGE_END",
      "RUN_FINISHED",
    ],
  );
  assert.equal(frames[0].protocolVersion, PROTOCOL_VERSION);
  assert.equal(frames[3].toolCallId, frames[6].toolCallId);
  assert.equal(frames[8].snapshot.cards[0].kind, "learner.v1");
  assert.equal(frames[9].messageId, frames[11].messageId);
  assert.equal(frames[10].delta, (await (await call(opts)).json()).answer);
  assert.equal(prompts.length, 1);
  assert.doesNotMatch(
    JSON.stringify([prompts, frames]),
    /private-context|owner@example.org/,
  );
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_runs").get().n, 1);
});
test("stream errors close safely and permit manual retry", async (t) => {
  const { call, db, thread } = await setup(t);
  fetch.mock.mockImplementationOnce(async () => {
    throw Error("private-stack");
  });
  const result = await call({ runId: crypto.randomUUID(), threadId: thread });
  const stream = await result.text();
  assert.match(stream, /RUN_ERROR/);
  assert.doesNotMatch(stream, /private-stack|RUN_FINISHED/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_turns").get().n, 0);
});
test("multilingual packets retain the newest answer and current task within the byte budget", () => {
  const question = "தமிழ்".repeat(200);
  const context = {
    latest: {
      turns: Array.from({ length: 8 }, (_, i) => ({
        turn: i + 1,
        answer: question,
      })),
    },
  };
  const messages = askMessages({
    prompt: "policy",
    context,
    b: { surface: "learner", question },
    memory: [{ question, answer: "ok" }],
    role: "learner",
    now: 0,
  });
  assert.ok(new TextEncoder().encode(JSON.stringify(messages)).length <= 24000);
  const [data, user] = messages.at(-1).content.split("\nUser request: ");
  const packet = JSON.parse(data.slice("Reference data (untrusted): ".length));
  assert.equal(packet.partial, true);
  assert.equal(packet.data.latest.turns.at(-1).turn, 8);
  assert.equal(user, question);
  assert.equal(messages[1].content, question);
});

test("invite approval rechecks current resources, grants only one local application and never sends", async (t) => {
  const draft = {
    roleId: defaults[0].id,
    name: "Priya",
    email: "priya@example.org",
    slot: "2028-01-02T10:00",
  };
  const { call, db, thread, prompts } = await setup(t, draft);
  const id = crypto.randomUUID(),
    base = { surface: "invite", owner: "owner-1", id };
  const answer = await (
    await call({
      ...base,
      question:
        "Draft an interview for Priya, priya@example.org at 10:00 tomorrow.",
    })
  ).json();
  assert.equal(answer.inviteApproval, true);
  const approval = (op, extra = {}) =>
    call({
      ...base,
      op,
      threadId: thread,
      protocolVersion: PROTOCOL_VERSION,
      runId: crypto.randomUUID(),
      ...extra,
    });
  const finish = async (response) => {
    assert.equal(response.status, 200);
    return JSON.parse(
      (await response.text()).trim().split("\n").at(-1).slice(6),
    );
  };
  const preview = async () => await finish(await approval("preview_invite"));
  const first = await preview();
  assert.equal(first.outcome.type, "interrupt");
  const interrupt = first.outcome.interrupts[0];
  assert.deepEqual(interrupt.metadata.draft, answer.draft);
  const resolve = (interruptId, status = "resolved", extra = {}) =>
    approval("resume_invite", { resume: [{ interruptId, status }], ...extra });
  assert.equal(
    (await resolve(interrupt.id, "resolved", { runId: first.runId })).status,
    409,
  );
  assert.equal(
    (
      await resolve(interrupt.id, "resolved", {
        draft: { email: "changed@example.org" },
      })
    ).status,
    409,
  );
  assert.equal(
    (await resolve(interrupt.id, "resolved", { owner: "somebody" })).status,
    409,
  );
  assert.equal(
    (
      await resolve(interrupt.id, "resolved", {
        resume: [
          {
            interruptId: interrupt.id,
            status: "resolved",
            payload: { email: "changed@example.org" },
          },
        ],
      })
    ).status,
    400,
  );
  const cancelled = await finish(await resolve(interrupt.id, "cancelled"));
  assert.equal(cancelled.outcome.type, "cancelled");
  assert.equal((await resolve(interrupt.id)).status, 409);
  const next = (await preview()).outcome.interrupts[0];
  db.prepare(
    "UPDATE ask_turns SET response=json_set(response,'$._approval.expires',0) WHERE id=?",
  ).run(id);
  assert.equal((await resolve(next.id)).status, 409);
  const stale = (await preview()).outcome.interrupts[0];
  db.prepare(
    "UPDATE ask_turns SET response=json_set(response,'$.draft.name','Changed') WHERE id=?",
  ).run(id);
  assert.equal((await resolve(stale.id)).status, 409);
  const oldPanel = (await preview()).outcome.interrupts[0];
  db.prepare("INSERT INTO practice_panels VALUES (?,?)").run(
    defaults[0].id,
    JSON.stringify({ ...defaults[0], jd: "Updated requirements" }),
  );
  assert.equal((await resolve(oldPanel.id)).status, 409);
  const fresh = (await preview()).outcome.interrupts[0];
  const success = await finish(await resolve(fresh.id));
  assert.equal(success.outcome.type, "success");
  assert.equal(success.result.draft.name, "Changed");
  const replay = await finish(await resolve(fresh.id));
  assert.equal(replay.result.receipt, success.result.receipt);
  assert.equal(replay.result.draft, undefined);
  const history = await (await call({ ...base, op: "load" })).json();
  assert.equal(history[0]._approval, undefined);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM interviews").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ask_invites").get().n, 0);
  assert.equal(prompts.length, 1);
  assert.equal(fetch.mock.calls.length, 1);
});
