import assert from "node:assert/strict";
import test from "node:test";
import {sarvam, SarvamError} from "./sarvam.js";

test("Sarvam retry policy", async t => {
  async function check({status, code, after, path="translate", recover=false}) {
    let calls = 0;
    const delays = [];
    t.mock.method(globalThis, "fetch", async () => {
      calls++;
      if (recover && calls === 2) return Response.json({ok:true});
      return Response.json({error:{code}}, {status, headers:after ? {"Retry-After":after} : {}});
    });
    try {
      const call = sarvam("test", path, {}, async ms => {delays.push(ms)});
      if (recover) assert.deepEqual(await call, {ok:true});
      else await assert.rejects(call, e => e instanceof SarvamError && e.status === status);
      return {calls, delays};
    } finally { t.mock.restoreAll(); }
  }
  for (const status of [400, 401, 402, 403, 404, 413, 422]) assert.equal((await check({status})).calls, 1);
  assert.equal((await check({status:429, code:"seat_budget_exhausted_error"})).calls, 1);
  assert.equal((await check({status:429, after:"60"})).calls, 1);
  assert.equal((await check({status:503, path:"doc-ai/v1/job/parse"})).calls, 1);
  for (const status of [429,500,502,503]) assert.equal((await check({status})).calls,3);
  const result = await check({status:429, after:"3", recover:true});
  assert.deepEqual(result.delays,[3000]);
});
