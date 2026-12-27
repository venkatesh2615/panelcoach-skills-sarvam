// Local test fixture only. Uses a synthetic owner, an in-memory database and a
// short-lived session. No remote DB, emails, LiveKit rooms or admin writes.
import { makeD1, seedOwnerSession } from "../worker/ask-fixture.mjs";
import worker from "../worker/index.js";
import { buildSql } from "../scripts/seed_admin_demo.mjs";
import { SignJWT } from "../worker/node_modules/jose/dist/webapi/index.js";
import { preview } from "../frontend/node_modules/vite/dist/node/index.js";
import { mkdirSync,writeFileSync } from "node:fs";

const {db,d1}=makeD1();
const {cookie}=await seedOwnerSession(db);
db.exec(buildSql());
const host = "127.0.0.1", port = 5277;
const live = process.argv.includes("--live");
if(live && !process.env.SARVAM_API_KEY) throw Error("Set SARVAM_API_KEY for live testing");
const env={DB:d1,SITE:"http://"+host+":"+port,JWT_SECRET:crypto.randomUUID(),
  COACH_METRICS:"1",SUPER_ADMIN_EMAIL:"owner@example.org",
  SARVAM_API_KEY:live?process.env.SARVAM_API_KEY:undefined};
const {id,config}=db.prepare("SELECT * FROM interviews WHERE report IS NOT NULL ORDER BY scheduled DESC LIMIT 1").get();
db.prepare("update interviews set nonce='sample' where id=?").run(id);
db.prepare("insert or replace into learner_interviews values(?,?)").run(id,"owner-1");
db.prepare("insert into interviews(id,scheduled,config) values(?,?,?)").run('demo-lobby',Date.now()+120000,config);
const sign=body=>new SignJWT(body).setProtectedHeader({alg:"HS256"}).setExpirationTime("1h").sign(new TextEncoder().encode(env.JWT_SECRET));

async function fixture(req,res,next){
  if(!req.url.startsWith("/api/")){
    if(req.headers.accept?.includes("text/html"))req.url="/index.html";
    return next();
  }
  function deny(){res.writeHead(403);res.end();}
  if(req.headers.host!==host+":"+port || (req.headers.origin && req.headers.origin!==env.SITE)
     || (req.headers["sec-fetch-site"] && !["same-origin","none"].includes(req.headers["sec-fetch-site"])))return deny();
  if(!["GET","POST"].includes(req.method))return deny();
  if(req.method==="POST" && (req.headers.origin!==env.SITE ||
    !(req.url==="/api/ask" || (live && ["/api/studio","/api/sources/retrieve"].includes(req.url)))))return deny();
  if(req.method==="GET" && !/^\/api\/(learner|candidate|admin|panels|health|sources)(\/|$|\?)/.test(req.url))return deny();
  try {
    const chunks=[];
    for await(const c of req)chunks.push(c);
    const headers={...req.headers};
    if(!headers["x-guest-test"])headers.cookie=cookie;
    if(!live && req.url==="/api/ask" && JSON.parse(Buffer.concat(chunks)).op==="send")return deny();
    const answer=await worker.fetch(new Request(env.SITE+req.url,{method:req.method,headers,
      body:chunks.length?Buffer.concat(chunks):undefined}),env,{});
    res.writeHead(answer.status,Object.fromEntries(answer.headers));
    if(answer.body)for await(const chunk of answer.body)res.write(chunk);
    res.end();
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
}
await preview({root:"frontend",preview:{host,port,strictPort:true,cors:false},plugins:[
  {name:"coach-fixture",enforce:"pre",configurePreviewServer(server){server.middlewares.use(fixture)}}
]});
mkdirSync(".local/phase",{recursive:true});
writeFileSync(".local/phase/session.json",JSON.stringify({id,token:await sign({kind:'session',id,nonce:'sample'}),invite:await sign({kind:'invite',id:'demo-lobby'})}));
console.log("Local fixture ready",env.SITE,live?"live":"offline");
setTimeout(()=>process.exit(),3600000);
