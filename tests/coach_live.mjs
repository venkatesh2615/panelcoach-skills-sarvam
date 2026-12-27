// Opt-in, billable Sarvam integration test. Synthetic content, in-memory D1.
// Use a one-page synthetic PDF supplied by the local test runner for OCR.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../worker/index.js";
import { makeD1, seedOwnerSession } from "../worker/ask-fixture.mjs";
import { buildSql } from "../scripts/seed_admin_demo.mjs";
if (!process.argv.includes("--live") || !process.env.SARVAM_API_KEY)
  throw Error("Requires --live and SARVAM_API_KEY");
const {db,d1}=makeD1(), {cookie}=await seedOwnerSession(db);
db.exec(buildSql());
const env={DB:d1,SITE:"http://localhost",JWT_SECRET:crypto.randomUUID(),SARVAM_API_KEY:process.env.SARVAM_API_KEY};
const {id}=db.prepare("SELECT id FROM interviews WHERE report IS NOT NULL ORDER BY scheduled DESC LIMIT 1").get();
db.prepare("INSERT OR REPLACE INTO learner_interviews VALUES(?,?)").run(id,"owner-1");
async function post(route, body) {
  const isForm=body instanceof FormData;
  const r=await worker.fetch(new Request(env.SITE+"/api/"+route,{
    method:"POST",headers:{origin:env.SITE,cookie,...(isForm?{}:{"content-type":"application/json"})},
    body:isForm?body:JSON.stringify(body)
  }),env,{});
  if (!r.ok) throw Error(route+" "+r.status+" "+(await r.text()).slice(0,120));
  const data=await r.json();
  console.log(route,body.action||data.kind||data.model||"",r.status,data.usage||"");
  return data;
}
const text="Measure replication lag before promotion. Fence the former primary to prevent two database writers.";
const common={lang:"en-IN",skill:"Database failover",question:"How can we prevent two active writers?",answer:"Explain the failover procedure."};
async function sourceTest(packet) {
  assert(packet.chunks.length);
  const sourcePacket={...packet,storedId:packet.id,version:packet.updatedAt};
  const result=await post("studio",{...common,action:"scenario",sourcePacket});
  assert(result.question?.length);
  assert(result.citations?.some(c=>packet.chunks.some(chunk=>chunk.ref===c.ref)), "No verifiable anchor");
}
const tests={
  async interview() {
    const base={...common,interview:id,turn:1};
    const intro=await post("studio",{...base,action:"scenario"});
    assert(intro.question?.length);
    const first=await post("studio",{...base,action:"review",answer:"I would use a failover."});
    const second=await post("studio",{...base,action:"retry",previousAttempt:{answer:"I would use a failover.",lesson:first.lesson},
      answer:"Fence the former primary before promotion because otherwise two nodes may accept conflicting writes. Test that the former primary rejects writes and verify only one node can commit."});
    assert(Number.isFinite(first.score)&&Number.isFinite(second.score));
    console.log("Synthetic practice scores",first.score,second.score);
  },
  async document(){
    const form=new FormData();
    form.set("file",new File([readFileSync(".local/phase/synthetic.pdf")],"exercise.pdf",{type:"application/pdf"}));
    await sourceTest(await post("sources/document",form));
  },
  async video(){
    const packet=await post("sources/transcript",{text:"1\n00:02:15,000 --> 00:02:26,000\n"+text,title:"Failover lecture"});
    assert.equal(packet.chunks[0].startSec,135);
    await sourceTest(packet);
  },
  async speech(){
    const {audio}=await post("studio",{lang:"en-IN",action:"read",answer:"Check the database before promoting a new server."});
    const form=new FormData();
    form.set("file",new File([Buffer.from(audio,"base64")],"roundtrip.wav",{type:"audio/wav"}));
    const {transcript}=await post("studio",form);
    assert(/database|server/i.test(transcript));
  }
};
for(const [name,run] of Object.entries(tests)) {
  if(process.argv.length>3 && !process.argv.includes(name))continue;
  try{await run();console.log("PASS",name)}
  catch(error){console.log("FAIL",name,error.message);process.exitCode=1}
}
