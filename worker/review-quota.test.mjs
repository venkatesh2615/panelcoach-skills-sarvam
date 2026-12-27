import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { makeD1, seedOwnerSession } from "./ask-fixture.mjs";
import { reviewerEnv } from "./review-quota.js";
import { quotaLimit } from "./burst.js";
import { tutorUsage } from "./tutor-usage.js";
import worker from "./index.js";

async function fixture() {
  const {db,d1} = makeD1();
  const {cookie} = await seedOwnerSession(db);
  const sql = (q,...args)=>d1.prepare(q).bind(...args);
  const now = Date.now();
  const env = {DB:d1,SITE:"https://test.invalid",JWT_SECRET:crypto.randomUUID(), REVIEW_IDS:"owner-1",
    REVIEW_UNTIL:new Date(now+600000).toISOString(), REVIEW_TICKET_SECRET:crypto.randomUUID(),
    REVIEW_RESERVE_PAISE:"10",REVIEW_DAILY_PAISE:"20"};
  const call = (path="studio",who=cookie,settings=env)=>reviewerEnv(new Request(env.SITE+"/api/"+path,{
    method:"POST",headers:{cookie:who,origin:env.SITE,"CF-Connecting-IP":"192.0.2.5"}
  }),settings,path,sql,now);
  return {call,env,cookie,db};
}
test("review quota is scoped, time limited, non-stacking and atomically budgeted",async()=>{
  const {env,call,cookie}=await fixture();
  assert.equal(await call("admin/interviews"),env);
  assert.equal(await call("studio","__Host-pc-review=forged"),env);
  assert.equal(quotaLimit(await call("studio",cookie,{...env,REVIEW_UNTIL:"2001-01-01"}),45),45);
  assert.equal(quotaLimit(await call("studio",cookie,{...env,TEST_HIGH_QUOTAS:"1"}),8),400);
  assert.equal(quotaLimit(await call("studio",cookie,{...env,REVIEW_IDS:"owner-11"}),45),45);
  const attempts=await Promise.allSettled([call(),call(),call()]);
  const ok=attempts.filter(x=>x.status==="fulfilled");
  assert.equal(ok.length,2);
  assert.equal(quotaLimit(ok[0].value,45),135);
  assert.equal(attempts.find(x=>x.status==="rejected").reason.status,429);
  assert.equal(env.reviewPrincipal,undefined);
});
test("guest tickets grant capacity without workspace access",async()=>{
  const {env,call}=await fixture();
  const token=await new SignJWT({}).setProtectedHeader({alg:"HS256"}).setIssuer("panelcoach")
    .setAudience("panelcoach-quota").setSubject("judge-fixture").setIssuedAt().setExpirationTime("1h")
    .sign(new TextEncoder().encode(env.REVIEW_TICKET_SECRET));
  const cookie="__Host-pc-review="+token;
  assert.equal(quotaLimit(await call("ask",cookie),30),90);
  const r=await worker.fetch(new Request(env.SITE+"/api/admin/session",{headers:{cookie}}),env,{});
  assert.equal((await r.json()).role,"guest");
});
test("tutor summary preserves missing costs and counts retries without transcript",()=>{
  const u=tutorUsage();
  u.record({model:"sarvam-105b",text:"secret"},null,25,429,0);
  u.record({model:"sarvam-105b"},{usage:{prompt_tokens:1000,completion_tokens:100}},30,200,1);
  assert.deepEqual(u.summary(),{calls:2,missing:1,retries:1,estimatedInr:0.0125,providerMs:55});
});
test("voice card requests cannot submit a score or replace stored evidence",async()=>{
  const {env,db}=await fixture();
  env.AGENT_KEY=crypto.randomUUID();
  db.prepare("INSERT INTO tutor_rooms(id,owner,expires,config) VALUES(?,?,?,?)").run("tutor-ab","owner-1",Date.now()+60000,JSON.stringify({
    lang:"en-IN",skill:"SQL",source:{storedId:"deleted",chunks:[{ref:"p.1",text:"untrusted"}]}}));
  for (const [action,status] of [["publish",400],["diagram",409],["quiz",409]]) {
    const r=await worker.fetch(new Request(env.SITE+"/api/tutor-agent/tutor-ab",{method:"POST",headers:{authorization:"Bearer "+env.AGENT_KEY},
      body:JSON.stringify({action,answer:"SQL",question:"Duplicates?"})}),env,{});
    assert.equal(r.status,status);
  }
  assert.equal(db.prepare("select result from tutor_rooms").get().result,null);
});
