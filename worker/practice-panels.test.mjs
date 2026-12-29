import assert from "node:assert/strict";
import test from "node:test";
import { configure, defaults } from "./panels.js";
import { sample } from "./catalog.js";
import { reviewer } from "./reviewer.js";
import { makeD1, seedOwnerSession } from "./ask-fixture.mjs";

const panel = [
  { ...sample[4], quota: 7, name: "Ignored client override" },
  sample[1],
  sample[2],
];
const draft = { ...defaults[0], id: "new-panel", enabled: false, panel };

test("practice panels resolve personas from the library and validate question quotas", () => {
  const saved = configure(draft);
  assert.equal(saved.panel[0].name, sample[4].name);
  assert.equal(saved.panel[0].quota, 7);
  for (const patch of [{ quota: 4 }, { quota: 9 }, { quota: 5.5 }, { id: "unknown" }, { id: sample[1].id }]) {
    assert.equal(configure({ ...draft, panel: [{ ...panel[0], ...patch }, ...panel.slice(1)] }), null);
  }
});

test("reviewer custom panels persist only inside their own workspace", async () => {
  const { db, d1 } = makeD1();
  const { ownerId } = await seedOwnerSession(db);
  const sql = (query, ...args) => d1.prepare(query).bind(...args);
  const call = async (id, body) => {
    const req = new Request("https://example.org/api/admin/panels",
      body ? { method: "POST", body: JSON.stringify(body) } : {});
    return (await reviewer(req, sql, assert.ok, "admin/panels", id)).json();
  };
  await call(ownerId, draft);
  assert.equal((await call(ownerId)).find(x => x.id === draft.id).enabled, false);
  await call(ownerId, { ...draft, enabled: true });
  assert.equal((await call(ownerId)).filter(x => x.id === draft.id && x.enabled).length, 1);
  assert.equal((await call("another-workspace")).some(x => x.id === draft.id), false);
  db.close();
});
