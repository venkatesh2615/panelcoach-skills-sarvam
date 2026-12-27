import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {chargeBurst,ipBucket} from "./burst.js";

test("shared IP budget, retry time, separate IP and next window",async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE limits(ip TEXT, day INTEGER, count INTEGER, PRIMARY KEY(ip,day))");
  const sql=(query,...args)=>({first:async()=>db.prepare(query).get(...args)});
  const req=new Request("https://example.invalid",{headers:{"CF-Connecting-IP":"192.0.2.1"}});
  const key=await ipBucket(req,"fixture",0);
  assert.match(key,/^[a-f0-9]{64}$/);
  assert.notEqual(key,await ipBucket(req,"fixture",86400000));
  const results=await Promise.allSettled(Array.from({length:21},()=>chargeBurst(sql,key,1000,20)));
  assert.equal(results.filter(r=>r.status==="fulfilled").length,20);
  const rejection=results.find(r=>r.status==="rejected").reason;
  assert.equal(rejection.status,429);
  assert.equal(rejection.headers.get("Retry-After"),"59");
  await chargeBurst(sql,"second",1000,20);
  await chargeBurst(sql,key,60000,20);
});
