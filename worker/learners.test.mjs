import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import worker from "./index.js";
import { clean } from "./learners.js";
const db = new DatabaseSync(":memory:");
for (const f of ["schema.sql", "learners.sql"])
  db.exec(readFileSync(new URL(f, import.meta.url), "utf8"));
const env = {
  SITE: "https://example.org",
  JWT_SECRET: crypto.randomUUID(),
  GOOGLE_CLIENT_ID: "test",
  DB: {
    prepare(text) {
      return {
        bind(...args) {
          const stmt = db.prepare(text);
          return {
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
            run: () => {
              const result = stmt.run(...args);
              return { meta: { changes: Number(result.changes) } };
            },
          };
        },
      };
    },
    batch: (ops) => ops.map((o) => o.run()),
  },
};
const request = (route, cookie = "", body, origin = env.SITE) =>
  worker.fetch(
    new Request(env.SITE + "/api/" + route, {
      headers: {
        Cookie: cookie,
        Origin: origin,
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
test("study entry import bounds optional arrays and allows sparse entries", () => {
  const value = clean({
    skill: "SQL".repeat(80),
    scores: [33, 100, 67],
    days: "invalid",
    links: [null, "broken", { url: "https://example.org/private" },
      { url: "https://coursera.org/learn/sql", title: "SQL" }],
    lesson: "x".repeat(2000),
  });
  assert.equal(value.skill.length, 120);
  assert.deepEqual(value.scores, [33, 100]);
  assert.deepEqual(value.days, []);
  assert.equal(value.links.length, 1);
  assert.equal(value.lesson.length, 900);
  assert.throws(() => clean(null), /object/);
});
test("Google login uses PKCE, minimal identity scopes and a short-lived secure cookie", async () => {
  const start = await request("auth/google");
  const target = new URL(start.headers.get("location"));
  const cookie = start.headers.get("set-cookie");
  assert.equal(target.origin, "https://accounts.google.com");
  assert.equal(target.pathname, "/o/oauth2/v2/auth");
  assert.equal(target.searchParams.get("scope"), "openid email profile");
  assert.equal(target.searchParams.get("code_challenge_method"), "S256");
  assert.match(target.searchParams.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(target.searchParams.get("state"));
  assert.ok(target.searchParams.get("nonce"));
  assert.match(cookie, /Secure/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Max-Age=600/);
  assert.match(target.searchParams.get("redirect_uri"), /\/api\/auth\/google\/callback$/);
});
async function signIn(subject, claims = {}) {
  const start = await request("auth/google");
  assert.match(start.headers.get("set-cookie"), /HttpOnly/);
  const params = new URL(start.headers.get("location")).searchParams;
  const id_token = await new SignJWT({
    name: "Test",
    email: subject + "@example.org",
    email_verified: claims.email_verified ?? true,
    nonce: claims.nonce ?? params.get("nonce"),
  })
    .setSubject(subject)
    .setAudience(claims.audience ?? "test")
    .setIssuer(claims.issuer ?? "https://accounts.google.com")
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuedAt()
    .setExpirationTime(claims.expired ? "-1s" : "2m")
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
    if (claims.reject) {
      assert.match(r.headers.get("location"), /failed/);
      return;
    }
    assert.equal(r.headers.get("location"), env.SITE + "/learner");
    return token(r);
  } finally {
    globalThis.fetch = original;
  }
}
test("reject anonymous access, state mismatch and invalid Google token claims", async () => {
  assert.equal((await request("learner/dashboard")).status, 401);
  assert.equal((await request("admin/learners")).status, 403);
  assert.match(
    (await request("auth/google/callback?state=wrong&code=fake")).headers.get(
      "location",
    ),
    /failed/,
  );
  for (const [name, claims] of [
    ["nonce", { nonce: "wrong" }],
    ["email", { email_verified: false }],
    ["audience", { audience: "another-client" }],
    ["issuer", { issuer: "https://attacker.example" }],
    ["expiry", { expired: true }],
  ]) {
    await signIn("bad-" + name, { ...claims, reject: true });
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM learners").get().n, 0);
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

test("link an assigned report only once with a matching verified session", async () => {
  const candidate = await signIn("candidate");
  const another = await signIn("other-candidate");
  const owner = (await (await request("learner/me", candidate)).json()).id;
  const otherOwner = (await (await request("learner/me", another)).json()).id;
  const id = "invited-interview";
  const nonce = "single-tab-proof";
  db.prepare(
    "INSERT INTO interviews(id, config, scheduled, nonce, status) VALUES(?, ?, 1, ?, 'Completed')",
  ).run(id, JSON.stringify({ email: "candidate@example.org" }), nonce);
  const proof = async (forId, forNonce) =>
    new SignJWT({ kind: "session", id: forId, nonce: forNonce })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("2m")
      .sign(new TextEncoder().encode(env.JWT_SECRET));
  assert.equal(
    (await request("learner/link", another, { owner: otherOwner, proof: await proof(id, nonce) })).status,
    403,
  );
  assert.equal(
    (await request("learner/link", candidate, { owner, proof: await proof(id, "wrong") })).status,
    403,
  );
  assert.equal(
    (await request("learner/link", candidate, { owner, proof: await proof(id, nonce) })).status,
    200,
  );
  assert.equal(
    (await request("learner/link", candidate, { owner, proof: await proof(id, nonce) })).status,
    409,
  );
});

test("malformed sync requests return bounded client errors and write nothing", async () => {
  const session = await signIn("malformed-input");
  const owner = (await (await request("learner/me", session)).json()).id;
  const invalid = async (body) =>
    worker.fetch(new Request(env.SITE + "/api/learner/save", {
      method: "POST",
      headers: {
        Cookie: session,
        Origin: env.SITE,
        "Content-Type": "application/json",
      },
      body,
    }), env, {});
  for (const raw of ["{", "null", "[]"]) {
    assert.equal((await invalid(raw)).status, 400, raw);
  }
  for (const entry of [null, [], { id: "", skill: "SQL", scores: [100] },
    { id: "bad", skill: "SQL", scores: "100" }]) {
    const response = await request("learner/save", session, {
      owner,
      entries: [entry],
    });
    assert.equal(response.status, 400);
  }
  assert.deepEqual(
    db.prepare("SELECT id FROM learner_activity WHERE owner=?").all(owner),
    [],
  );
});

test("single-session logout and clearing synced drills stay within the account", async () => {
  const phone = await signIn("learner-a");
  const laptop = await signIn("learner-a");
  const peer = await signIn("learner-b");
  const dashboard = async (session) => (await request("learner/dashboard", session)).json();
  const owner = (await dashboard(phone)).profile.id;
  for (const session of [phone, peer]) {
    const profile = (await dashboard(session)).profile;
    const save = await request("learner/save", session, {
      owner: profile.id,
      entries: [{ id: "first-drill", skill: "Communication", scores: [67] }],
    });
    assert.equal(save.status, 200);
  }
  assert.equal((await dashboard(laptop)).history.length, 1);
  const logout = await request("learner/logout", phone, { owner });
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await request("learner/dashboard", phone)).status, 401);
  assert.equal((await request("learner/clear", peer, { owner })).status, 409);
  assert.equal((await dashboard(laptop)).history.length, 1);
  assert.equal((await request("learner/clear", laptop, { owner })).status, 200);
  assert.deepEqual((await dashboard(laptop)).history, []);
  assert.equal((await dashboard(peer)).history.length, 1);
});
