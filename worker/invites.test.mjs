import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./index.js";
import { invitation } from "./invitation.js";
import { defaults, panels } from "./panels.js";
test("every practice role has a full brief and custom edits survive upgrades", async () => {
  assert.equal(defaults.length, 22);
  for (const role of defaults) {
    assert.match(
      role.jd,
      /Responsibilities[\s\S]+Required skills[\s\S]+Evidence to discuss/,
    );
    assert.ok(role.jd.length > 400 && role.jd.length <= 5000);
  }
  const [a, b] = defaults;
  const rows = [
    { ...a, jd: "Custom role brief" },
    { ...b, jd: b.jd.split("\n")[0] },
  ].map((role) => ({ id: role.id, settings: JSON.stringify(role) }));
  const loaded = await panels({
    prepare: () => ({ all: () => ({ results: rows }) }),
  });
  assert.equal(loaded[0].jd, "Custom role brief");
  assert.equal(loaded[1].jd, b.jd);
});
test("invite supports local midnight, escaping and plain text", () => {
  const invite = invitation(
    {
      name: "A <img>",
      title: "A & B",
      scheduled: Date.parse("2026-12-24T18:30:00Z"),
      timeZone: "Asia/Kolkata",
      panel: [{ role: "<script>" }],
    },
    "https://example.test/join/test",
  );
  assert.match(invite.html, /&lt;img&gt;/);
  assert.doesNotMatch(invite.html, /<script>/);
  assert.match(invite.text, /24 December 2026.*25 December 2026/);
  assert.match(invite.text, /11:50.*12:15/);
  assert.match(invite.html, /Open interview lobby/);
});
test("role snapshots, mail, validation and review cursor with tied dates", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const env = {
    ADMIN_KEY: "test",
    JWT_SECRET: crypto.randomUUID(),
    SITE: "https://example.test",
    DB: {
      prepare(query) {
        const q = db.prepare(query);
        const bind = (...args) => ({
          all: () => ({ results: q.all(...args) }),
          run: () => q.run(...args),
        });
        return { ...bind(), bind };
      },
    },
  };
  let token = "test";
  const request = (route, body) =>
    worker.fetch(
      new Request(env.SITE + "/api/admin/" + route, {
        method: body ? "POST" : "GET",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify(body),
      }),
      env,
      {},
    );
  token = (await (await request("login", {})).json()).token;
  const send = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("ok"),
  );
  const input = {
    roleId: "data",
    name: "Tester",
    email: "test@example.invalid",
    resume: "",
    scheduled: Date.now(),
  };
  for (const bad of [{ name: " " }, { email: "invalid" }, { roleId: "bad" }])
    assert.equal(
      (await request("interviews", { ...input, ...bad })).status,
      400,
    );
  const invite = await (await request("interviews", input)).json();
  assert.equal(invite.sent, true);
  assert.equal(send.mock.callCount(), 1);
  const email = JSON.parse(send.mock.calls[0].arguments[1].body);
  assert.ok(
    email.html.includes('href="' + invite.link + '"') &&
      email.subject.includes("Data Analyst"),
  );
  assert.ok(
    JSON.parse(send.mock.calls[0].arguments[1].body).text.includes(invite.link),
  );
  const config = JSON.parse(
    db.prepare("SELECT config FROM interviews").get().config,
  );
  assert.equal(config.title, "Data Analyst");
  assert.equal(config.panel.length, 3);
  assert.equal(config.demo, false);
  assert.equal(
    (
      await request("interviews", {
        ...config,
        email: "",
        roleId: undefined,
        resume: "Python",
      })
    ).status,
    200,
  );
  assert.equal(send.mock.callCount(), 1);
  for (let i = 0; i < 103; i++)
    db.prepare(
      "INSERT INTO interviews(id,config,scheduled,report) VALUES(?,?,?,?)",
    ).run(String(i), "{}", input.scheduled, '{"score":0}');
  const rows = await (await request("interviews")).json();
  assert.equal(rows.length, 100);
  assert.ok(rows.some((r) => r.score === 0));
  const more = await (
    await request(
      "interviews?before=" + input.scheduled + "&cursor=" + rows.at(-1).id,
    )
  ).json();
  assert.equal(new Set([...rows, ...more].map((r) => r.id)).size, 105);
  db.close();
});
