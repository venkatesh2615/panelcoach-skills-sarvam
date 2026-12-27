import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { SignJWT } from "jose";
import worker from "./index.js";

test("invitation and atomic room claim respect both window boundaries", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const scheduled = 1800000000000;
  t.mock.timers.enable({apis:["Date"], now:scheduled});
  const env = {
    JWT_SECRET:crypto.randomUUID(), LIVEKIT_API_KEY:"test",
    LIVEKIT_API_SECRET:crypto.randomUUID(), SITE:"https://example.test",
    DB:{prepare: (query)=>({bind:(...params)=>({first:()=>db.prepare(query).get(...params)})})}
  };
  async function request(route, token){
    return worker.fetch(new Request(env.SITE+"/api/"+route,{method:route==="candidate/livekit-token" ? "POST" : "GET", headers:{Authorization:"Bearer "+token}}),env,{});
  }
  for(const [delta, status] of [[-600001,403],[-600000,200],[0,200],[900000,200],[900001,403]]){
    t.mock.timers.setTime(scheduled+delta);
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO interviews(id,config,scheduled) VALUES(?,?,?)").run(id,'{"name":"Test"}',scheduled);
    const token = await new SignJWT({id,kind:"invite"}).setProtectedHeader({alg:"HS256"}).setExpirationTime(scheduled/1000+901).sign(new TextEncoder().encode(env.JWT_SECRET));
    const r = await request("candidate/validate/"+token);
    assert.equal(r.status,status);
    if(!r.ok) continue;
    const lobby = await r.json();
    const claim=()=>request("candidate/livekit-token",lobby.token);
    assert.equal((await claim()).status,200);
    assert.equal((await claim()).status,409);
  }
  db.close();
});
