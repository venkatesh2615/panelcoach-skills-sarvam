import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import worker from "./index.js";
const db = new DatabaseSync(":memory:");
for (const f of ["schema.sql", "learners.sql", "reviewers.sql","tutor-rooms.sql"])
  db.exec(readFileSync(new URL(f, import.meta.url), "utf8"));
const env = {
  SITE: "https://example.org",
  JWT_SECRET: crypto.randomUUID(),
  GOOGLE_CLIENT_ID: "test",
  DB: {
    prepare(text) {
      return {
        all: () => ({results:db.prepare(text).all()}),
        bind(...args) {
          const stmt = db.prepare(text);
          return {
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
            run: () => stmt.run(...args),
          };
        },
      };
    },
    batch: (ops) => ops.map((o) => o.run()),
  },
};
const request = (route, cookie = "", body, origin = env.SITE, scope = "") =>
  worker.fetch(
    new Request(env.SITE + "/api/" + route, {
      headers: {
        Cookie: cookie,
        Origin: origin,
        "X-Workspace": scope,
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    }),
    env,
    {},
  );
const token = (r) => r.headers.get("set-cookie").split(";")[0];
const { privateKey, publicKey } = await generateKeyPair("RS256");
async function signIn(subject, invalid = false, admin = false) {
  const start = await request(
    admin ? "auth/google?workspace=admin" : "auth/google",
  );
  assert.match(start.headers.get("set-cookie"), /HttpOnly/);
  const params = new URL(start.headers.get("location")).searchParams;
  const id_token = await new SignJWT({
    name: "Test",
    email: subject + "@example.org",
    email_verified: true,
    nonce: invalid ? "wrong" : params.get("nonce"),
  })
    .setSubject(subject)
    .setAudience("test")
    .setIssuer("https://accounts.google.com")
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(privateKey);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url) =>
      String(url).includes("certs")
        ? Response.json({
            keys: [{ ...(await exportJWK(publicKey)), kid: "test" }],
          })
        : Response.json({ id_token });
    const r = await request(
      "auth/google/callback?code=fake&state=" + params.get("state"),
      token(start),
    );
    if (invalid) {
      assert.match(r.headers.get("location"), /failed/);
      return;
    }
    assert.equal(
      r.headers.get("location"),
      env.SITE + (admin ? "/admin/reviews" : "/learner"),
    );
    return token(r);
  } finally {
    globalThis.fetch = original;
  }
}
test("reject anonymous access, state mismatch and invalid ID token nonce", async () => {
  assert.equal((await request("learner/dashboard")).status, 401);
  assert.deepEqual(await (await request("admin/learners")).json(), []);
  assert.equal((await request("admin/interviews/real-record/review")).status, 403);
  assert.equal((await request("admin/personas", "", {name:"Guest"})).status, 403);
  assert.match(
    (await request("auth/google/callback?state=wrong&code=fake")).headers.get(
      "location",
    ),
    /failed/,
  );
  await signIn("bad", true);
});
test("isolate sessions, sync, reports, export and deletion", async () => {
  const a = await signIn("first"),
    other = await signIn("second"),
    a2 = await signIn("first");
  const profile = await (await request("learner/me", a)).json(),
    owner = profile.id;
  const data = {
    owner,
    entries: [{ skill: "SQL", id: "s", scores: [33, 100] }],
  };
  assert.equal(
    (await request("learner/save", a, data, "https://evil.invalid")).status,
    403,
  );
  assert.equal((await request("learner/save", other, data)).status, 409);
  assert.equal((await request("learner/save", a, data)).status, 200);
  const dashboard = async (c) => (await request("learner/dashboard", c)).json();
  assert.equal((await dashboard(a2)).history.length, 1);
  assert.equal((await dashboard(other)).history.length, 0);
  for (const id of ["self", "assigned"]) {
    db.prepare(
      "INSERT INTO interviews(id,scheduled,config,pdf) VALUES(?,0,?,?)",
    ).run(id, JSON.stringify({ demo: id === "self" }), new Uint8Array([65]));
    db.prepare("INSERT INTO learner_interviews VALUES(?,?)").run(id, owner);
  }
  assert.equal((await dashboard(a)).interviews.length, 2);
  assert.equal((await dashboard(other)).interviews.length, 0);
  assert.equal((await request("learner/pdf/self", other)).status, 404);
  assert.equal((await request("learner/pdf/self", a)).status, 200);
  assert.equal(
    (
      await request("learner/preferences", a, {
        owner,
        role: "Analyst",
        memory: true,
      })
    ).status,
    200,
  );
  assert.equal(
    JSON.parse((await dashboard(a2)).profile.preferences).memory,
    true,
  );
  assert.equal(
    (await request("learner/logout", a, { owner, all: true })).status,
    200,
  );
  assert.equal((await request("learner/dashboard", a2)).status, 401);
  const again = await signIn("first");
  assert.equal(
    (await request("learner/delete", again, { owner, confirm: "DELETE" }))
      .status,
    200,
  );
  assert.equal((await request("learner/dashboard", again)).status, 401);
  assert.equal(
    db.prepare("SELECT count(*) n FROM learner_activity").get().n,
    0,
  );
  assert.equal(db.prepare("SELECT id FROM interviews").get().id, "assigned");
  assert.equal((await request("learner/dashboard", other)).status, 200);
});

test("Google roles, shared panel edits, live metrics, redaction and immediate closure", async () => {
  env.SUPER_ADMIN_EMAIL = "boss@example.org";
  const boss = await signIn("boss", false, true),
    a = await signIn("judge"),
    b = await signIn("otherjudge");
  const session = async (cookie) =>
    (await request("admin/session", cookie)).json();
  const owner = await session(boss);
  assert.equal(owner.role, "owner");
  assert.equal((await session(a)).role, "closed");
  const change = async (enabled) =>
    request("admin/access", boss, { enabled }, env.SITE, "owner." + owner.id);
  assert.equal((await change(true)).status, 200);
  const judge = await session(a);
  assert.equal(judge.role, "reviewer");
  const write = (route, body) =>
    request("admin/" + route, a, body, env.SITE, "reviewer." + judge.id);
  assert.equal((await write("access", { enabled: false })).status, 403);
  assert.equal((await write("voice-preview", {})).status, 400);
  assert.equal(
    (
      await request(
        "admin/personas",
        boss,
        {},
        "https://bad.test",
        "owner." + owner.id,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        "admin/personas",
        boss,
        {},
        env.SITE,
        "reviewer." + judge.id,
      )
    ).status,
    409,
  );
  const get = async (route, cookie = a) =>
    (await request("admin/" + route, cookie)).json();
  const role = (await get("panels"))[0];
  assert.equal(
    (await write("panels", { ...role, title: "Private draft" })).status,
    200,
  );
  assert.equal((await get("panels"))[0].title, "Private draft");
  assert.notEqual((await get("panels", b))[0].title, "Private draft");
  assert.notEqual((await get("panels", ""))[0].title, "Private draft");
  assert.equal((await write("personas/delete", { id: "custom" })).status, 403);
  assert.equal((await write("parse", {})).status, 403);
  assert.equal((await request("admin/panels","",role)).status,403);
  db.prepare(
    "insert into interviews(id,scheduled,config,report) values(?,?,?,?)",
  ).run(
    "live-record",
    Date.now(),
    JSON.stringify({ email: "SECRET", name: "SECRET", resume: "SECRET" }),
    JSON.stringify({ score: 70, turns: [{ answer: "SECRET" }] }),
  );
  db.prepare("insert into agent_events values(?,?,?,?,?)").run(
    "evt",
    "live-record",
    1,
    JSON.stringify({
      stage: "planner",
      model: "sarvam-105b",
      inr: 0.03,
      reason: "SECRET",
      request_id: "SECRET",
    }),
    0.03,
  );
  const review = await get("interviews/live-record/review");
  assert.equal(review.trace[0].inr, 0.03);
  assert.equal((await write("interviews/live-record/review", {})).status,405);
  assert.equal((await request("candidate/livekit-token")).status,405);
  assert.doesNotMatch(JSON.stringify(await get("interviews/live-record/review","")), /SECRET/);
  assert.doesNotMatch(
    JSON.stringify([review, await get("interviews"), await get("learners")]),
    /SECRET|@example.org/,
  );
  assert.match(JSON.stringify(await get("interviews", boss)), /SECRET/);
  assert.equal((await change(false)).status, 200);
  assert.equal((await request("admin/interviews", a)).status, 403);
  assert.equal((await write("panels", role)).status, 403);
  assert.equal((await request("admin/interviews", boss)).status, 200);
});

test("only the linked learner can initialise a Python lesson from interview evidence", async (t) => {
  const cookie = await signIn("python"),
    stranger = await signIn("unlinked");
  const { id } = await (await request("learner/me", cookie)).json();
  const report = {
    turns: [{ question: "Why use generators?", answer: "To save memory" }],
    priorities: [{ skill: "Python generators" }],
  };
  db.prepare(
    "INSERT INTO interviews(id,scheduled,config,report) VALUES(?,?,?,?)",
  ).run(
    "py",
    1,
    JSON.stringify({
      rubric: [["Python", 100]],
      email: "never-share@example.org",
      jd: "Data pipelines",
      name: "Example Learner",
      panel: [{name:"Example Interviewer"}],
    }),
    JSON.stringify(report),
  );
  db.prepare("INSERT INTO learner_interviews VALUES(?,?)").run("py", id);
  const body = {
    interview: "py",
    skill: "Python",
    question: "First exercise",
    answer: "Generators",
    lang: "en-IN",
    action: "scenario",
  };
  let received;
  t.mock.method(globalThis, "fetch", async (_, args) => {
    received = JSON.parse(JSON.parse(args.body).messages[1].content);
    return Response.json({
      choices: [{ message: { content: "How do you stream a file?" } }],
    });
  });
  assert.equal((await request("studio", stranger, body)).status, 403);
  assert.equal(received, undefined);
  assert.equal((await request("studio", cookie, body)).status, 200);
  assert.deepEqual(received.context.interview.turns, report.turns);
  assert.equal(received.context.interview.jd, "Data pipelines");
  assert.equal(received.context.interview.candidate_name, "Example Learner");
  assert.equal(received.context.interview.panel[0].name, "Example Interviewer");
  assert.equal(received.context.interview.rubric[0][0], "Python");
  assert.doesNotMatch(JSON.stringify(received), /never-share/);
});

test("voice rooms require interview proof and only the agent can access room evidence or save a teach-back",async t=>{
  env.LIVEKIT_API_KEY="test"; env.LIVEKIT_API_SECRET=crypto.randomUUID(); env.AGENT_KEY=crypto.randomUUID();
  const cookie=await signIn("voice-learner");
  const config={skill:"Python generators",lang:"te-IN",question:"How do you process a large file?"};
  assert.equal((await request("studio/room",cookie,{...config,interview:"py"})).status,403);
  assert.equal((await request("studio/room",cookie,config,"https://unrelated.example")).status,403);
  assert.equal((await request("studio/room",cookie,config)).status,200);
  const id=db.prepare("SELECT id FROM tutor_rooms ORDER BY rowid DESC").get().id;
  assert.equal((await request("tutor-agent/"+id,cookie)).status,403);
  const agent=(answer)=>worker.fetch(new Request(env.SITE+"/api/tutor-agent/"+id,{
    headers:{Authorization:"Bearer "+env.AGENT_KEY},method:answer?"POST":"GET",
    body:answer && JSON.stringify({answer,question:config.question})
  }),env,{});
  assert.equal((await (await agent()).json()).lang,"te-IN");
  t.mock.method(globalThis,"fetch",async()=>Response.json({choices:[{message:{
    content:JSON.stringify({evidence:[1,2,3],lesson:"Use streaming",example:"Read line by line."})
  }}]}));
  const result=await agent("Read one line. Bound peak memory. Measure RSS.");
  assert.equal((await result.json()).score,100);
  assert.equal(JSON.parse(db.prepare("SELECT payload FROM learner_activity WHERE id=?").get(id).payload).scores[0],100);
});

test("owner uses separate higher studio and voice-room quotas while guest IP caps stay strict", async t => {
  env.SUPER_ADMIN_EMAIL = "boss@example.org";
  env.LIVEKIT_API_KEY = "test";
  env.LIVEKIT_API_SECRET = crypto.randomUUID();
  const boss = await signIn("boss", false, true);
  const ip = "203.0.113.99";
  const postAs = (route, cookie, body) =>
    worker.fetch(
      new Request(env.SITE + "/api/" + route, {
        headers: {
          Cookie: cookie,
          Origin: env.SITE,
          "CF-Connecting-IP": ip,
          "Content-Type": "application/json",
        },
        method: "POST",
        body: JSON.stringify(body),
      }),
      env,
      {},
    );
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content: "Short question?" } }] }),
  );
  for (let i = 0; i < 8; i++)
    assert.equal((await postAs("studio/room", "", { skill: "Python", lang: "en-IN" })).status, 200);
  assert.equal((await postAs("studio/room", "", { skill: "Python", lang: "en-IN" })).status, 429);
  assert.equal((await postAs("studio/room", boss, { skill: "Python", lang: "en-IN" })).status, 200);
  for (let i = 0; i < 45; i++) {
    if(i%10===0) db.exec("DELETE FROM limits WHERE ip LIKE 'burst:%'");
    assert.equal((await postAs("studio", "", { action: "scenario", skill: "Python", question: "q", answer: "a", lang: "en-IN" })).status, 200);
  }
  assert.equal((await postAs("studio", "", { action: "scenario", skill: "Python", question: "q", answer: "a", lang: "en-IN" })).status, 429);
  assert.equal((await postAs("studio", boss, { action: "scenario", skill: "Python", question: "q", answer: "a", lang: "en-IN" })).status, 200);
});
