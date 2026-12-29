import {quotaLimit} from "./burst.js";
import { ask } from "./ask.js";
import { handleSources } from "./sources.js";
import { chargeBurst, ipBucket } from "./burst.js";
import {exercise,reviewer} from "./reviewer.js"
import {current,google,learners,origin} from "./learners.js"
import { reviewerEnv } from "./review-quota.js";
import { tutorUsage } from "./tutor-usage.js";
import { tutor, resolveTutorSource } from "./tutor.js";
import { invitation } from "./invitation.js";
import { SignJWT, jwtVerify } from "jose";
import { parse, sarvam, SarvamError } from "./sarvam.js";
import { validEmail } from "./validation.js";
import { defaults, panels, configure } from "./panels.js";
import { eventInsert } from "./cost.js";
import { voices, sample, rubric, anchors } from "./catalog.js";
import { studyLanguages } from "./languages.js";
import { handleMcp } from "./mcp.js";
import { voiceAgentStatus, triggerVoiceAgentCall } from "./voice_agent.js";
const bytes = (s) => new TextEncoder().encode(s);
const json = (x) => Response.json(x);
const uuid = () => crypto.randomUUID();
async function agentOnline(e) {
  // ZeroGPU serves the SPA shell at arbitrary paths, including /health.
  // A completed Gradio status event confirms LiveKit registration.
  const endpoint = e.HF_PYTHON_BACKEND_URL + "/gradio_api/call/status";
  const signal = AbortSignal.timeout(12000);
  try {
    const result = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [] }),
      signal,
    });
    if (!result.ok) return false;
    const { event_id } = await result.json();
    if (!event_id) return false;
    const event = await fetch(endpoint + "/" + encodeURIComponent(event_id), {
      signal,
    });
    return (
      event.ok &&
      (await event.text()).includes("Sarvam PanelCoach LiveKit Agent: ONLINE")
    );
  } catch {
    return false;
  }
}
function check(ok, msg = "Unauthorized", status = 403) {
  if (!ok) throw new Response(msg, { status });
}
const validAvatar = (a) =>
  !a ||
  (typeof a === "string" &&
    (/^preset:(p[0-3]|grad-(teal|indigo|slate|amber|rose|emerald))$/.test(a) ||
      /^\/demo-avatars\/[a-z0-9-]+\.(webp|jpg|png)$/.test(a) ||
      (a.length <= 120000 &&
        /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(a))));
const valid = (p) =>
  p.name &&
  p.role &&
  voices[p.lang]?.includes(p.voice) &&
  [1, 2, 3, 4].includes(p.level) &&
  validAvatar(p.avatar);
export default {
  async fetch(req, e, ctx) {
    const reqPath = new URL(req.url).pathname;
    const isMcp = reqPath === "/api/mcp";
    const headers = {
      "Access-Control-Allow-Origin": isMcp ? "*" : e.SITE,
      "Access-Control-Allow-Headers": isMcp
        ? "Authorization, Content-Type, Accept, Mcp-Session-Id"
        : "Authorization, Content-Type, X-Workspace",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    };
    let r;
    try {
      r = req.method === "OPTIONS" ? new Response() : await handle(req, e, ctx);
    } catch (err) {
      r =
        err instanceof SarvamError ? err.response() : err instanceof Response
          ? err
          : new Response(
              err.message?.startsWith("Sarvam ")
                ? err.message
                : "Service unavailable",
              { status: 502 },
            );
    }
    if (r.status === 429 && !r.headers.has("Retry-After"))
      headers["Retry-After"] = String(86400 - Math.floor(Date.now()/1000)%86400);
    headers["Access-Control-Expose-Headers"] = "Retry-After";
    return new Response(r.body, {
      status: r.status,
      headers: { ...Object.fromEntries(r.headers), ...headers },
    });
  },
};
async function handle(req, e, ctx) {
  const url = new URL(req.url),
    path = url.pathname.startsWith("/api/") ? url.pathname.slice(5) : "",
    now = Date.now(),
    sec = Math.floor(now / 1000);
  const sql = (s, ...a) => e.DB.prepare(s).bind(...a);
  e = await reviewerEnv(req, e, path, sql, now);
  const token = req.headers.get("Authorization")?.replace(/^Bearer /, "");
  const sign = (body, expires = sec + 7200, key = e.JWT_SECRET) =>
    new SignJWT(body)
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt(sec)
      .setExpirationTime(expires)
      .sign(bytes(key));
  async function verify(t, kind) {
    const p = await jwtVerify(t || "", bytes(e.JWT_SECRET), {
      algorithms: ["HS256"],
    })
      .then((r) => r.payload)
      .catch(() => null);
    check(p && p.kind === kind, "Invalid or expired access link");
    return p;
  }
  const media = async (id, key, method = "GET") =>
    url.origin +
    "/api/media?t=" +
    (await sign({ kind: "file", id, key, method }, sec + 900));
  async function mail(to, subject, text, html) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + e.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: e.FROM, to: [to], subject, text, html }),
    });
    return r.ok;
  }
  const paidPost = ["studio","studio/room","demo","candidate/livekit-token","admin/voice-preview","admin/parse"];
  if (paidPost.includes(path)) check(req.method === "POST", "POST required", 405);
  if (path.startsWith("admin/")) {
    const writable = ["admin/access","admin/personas","admin/personas/delete","admin/panels","admin/interviews","admin/voice-preview","admin/parse"];
    check(req.method === "GET" || (req.method === "POST" && writable.includes(path)), "Method not allowed", 405);
  }
  if (req.method === "POST" && (paidPost.includes(path) || path === "admin/interviews" || path.startsWith("sources/"))) {
    await chargeBurst(sql, e.reviewPrincipal || await ipBucket(req,e.JWT_SECRET,now), now, quotaLimit(e, 20));
  }
  if (path === "ask") {
    const read = async route => {
      const result = await handle(new Request(url.origin + "/api/" + route, { headers: req.headers }), e, ctx);
      if (!result.ok) throw result;
      return result.json();
    };
    return ask(req,e,{read,sql,verify,token,check});
  }
  if (path === "health") return json({ ok: true, recording: !!e.MEDIA });
  if (path === "mcp") {
    if (req.method === "POST") {
      try {
        await chargeBurst(sql, "mcp:" + await ipBucket(req, e.JWT_SECRET, now), now, quotaLimit(e, 30));
      } catch (err) {
        if (err instanceof Response && err.status === 429) {
          return new Response(
            JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Rate limit exceeded. Retry later." } }),
            { status: 429, headers: { "Content-Type": "application/json", "Retry-After": err.headers.get("Retry-After") || "60" } },
          );
        }
        throw err;
      }
    }
    return handleMcp(req, e);
  }
  if (path === "voice-agent/status" && req.method === "GET") return json(voiceAgentStatus(e));
  if (path === "voice-agent/call" && req.method === "POST") {
    origin(req, e, check);
    const caller = await current(req, sql);
    check(caller, "Sign in required", 401);
    await chargeBurst(sql, "va:" + await ipBucket(req, e.JWT_SECRET, now), now, quotaLimit(e, 4));
    return triggerVoiceAgentCall(req, e, check);
  }
  if (path === "agent-health" || url.pathname === "/health") {
    await chargeBurst(sql, "health:"+await ipBucket(req,e.JWT_SECRET,now), now, quotaLimit(e, 12));
    const online = await agentOnline(e);
    return Response.json({ online }, { status: online ? 200 : 503 });
  }
  const profiles = async () =>
    Array.from(
      new Map(
        [
          ...sample,
          ...(await sql("SELECT profile FROM personas").all()).results.map(
            (x) => JSON.parse(x.profile),
          ),
        ].map((p) => [p.id, p]),
      ).values(),
    );
  if(path.startsWith("admin/")){
    const user=await current(req,sql)
    if (!user && req.method === "GET") {
      if(path==="admin/session") return json({role:"guest"});
      if(path==="admin/personas") return json({list:await profiles(),voices,rubric,anchors});
      if(path==="admin/panels") return json(await panels(e.DB));
      if(path==="admin/interviews" || /^admin\/interviews\/[^/]+\/review$/.test(path)) {
        const open=(await sql("SELECT reviewers FROM admin_settings WHERE id=1").first())?.reviewers===1;
        if(!open && path==="admin/interviews") return json([]);
        check(open,"Reviewer access is closed");
        return reviewer(req,sql,check,path,"guest",valid,url);
      }
      if(["admin/studio","admin/learners"].includes(path)) return json([]);
    }
    if ((!user || req.headers.get("X-Workspace")?.startsWith("reviewer.")) && path==="admin/voice-preview" && req.method==="POST") {
      origin(req,e,check);
      const p=await req.json();
      check(voices[p.lang]?.includes(p.voice),"Select a listed speaker",400);
      const key="preview:"+(e.reviewPrincipal || await ipBucket(req,e.JWT_SECRET,now));
      const usage=await sql("INSERT INTO limits VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET count=count+1 RETURNING count",key,Math.floor(now/86400000)).first();
      check(usage.count<=quotaLimit(e,12),"Daily preview limit reached",429);
      return json(await sarvam(e.SARVAM_API_KEY,"text-to-speech",{model:"bulbul:v4-flash",speaker:p.voice,target_language_code:p.lang,text:"Welcome. Tell me about a project you worked on."}));
    }
    check(user,"Google sign-in required")
    const owner=!!e.SUPER_ADMIN_EMAIL && user.email.toLowerCase()===e.SUPER_ADMIN_EMAIL.trim().toLowerCase()
    const enabled=(await sql("SELECT reviewers FROM admin_settings WHERE id=1").first())?.reviewers===1
    const role=owner?"owner":enabled?"reviewer":"closed"
    if(path==="admin/session")return json({id:user.id,role,enabled})
    check(role!=="closed","Reviewer access is closed")
    if(req.method!=="GET"){
      origin(req,e,check)
      check(req.headers.get("X-Workspace")===role+"."+user.id,"Account changed. Refresh before saving.",409)
    }
    if(path==="admin/access"){
      check(owner&&req.method==="POST")
      const {enabled}=await req.json()
      check(typeof enabled==="boolean")
      await sql("UPDATE admin_settings SET reviewers=? WHERE id=1",Number(enabled)).run()
      return json({enabled})
    }
    if(!owner){
      check(["admin/personas","admin/panels","admin/interviews","admin/samples","admin/voice-preview","admin/learners","admin/studio"].includes(path) || /^admin\/interviews\/[^/]+\/review$/.test(path));
      if(path==="admin/learners"&&req.method==="GET"){
        const rows=await (await learners(req,e,sql,check,path,verify)).json()
        return json(rows.map(({interviews,cost,drills,completed,gain,last_login,active},i)=>({id:i,name:"Learner "+(i+1),email:"Private",interviews,cost,drills,completed,gain,last_login,active})))
      }
      if(["admin/personas","admin/panels","admin/interviews","admin/samples"].includes(path) || (req.method==="GET" && /^admin\/interviews\/[^/]+\/review$/.test(path))){
        return reviewer(req,sql,check,path,user.id,valid,url)
      }
    }
  }
  if(path==="auth/google"||path==="auth/google/callback")return google(req,e,sql,check,url)
  if(path.startsWith("learner/")||path==="admin/learners")return learners(req,e,sql,check,path,verify)
  const today = Math.floor(now / 86400000);
  if (path === "admin/studio") return json((await sql("SELECT ip AS metric,count FROM limits WHERE day=? AND ip LIKE 'studio:%'",today).all()).results);
  async function interviewEvidence(id){
    const user=await current(req,sql)
    const linked=user&&await sql("SELECT 1 FROM learner_interviews WHERE owner=? AND interview=?",user.id,id).first()
    const auth=linked?null:await verify(token,"session")
    check(linked||auth?.id===id)
    const row=await sql("SELECT report,nonce,config FROM interviews WHERE id=?",id).first()
    check(row?.report&&(linked||row.nonce===auth.nonce),"Report unavailable",403)
    const {name:candidate_name,title,jd,panel,rubric,anchors}=JSON.parse(row.config)
    const {turns,priorities,gaps,skills,score,drills}=JSON.parse(row.report)
    const recommendations=(await sql("SELECT details FROM agent_events WHERE interview=? AND json_extract(details,'$.stage')='recommendation'",id).all()).results.map(r=>JSON.parse(r.details))
    for(const turn of turns || []) {
      const critique=recommendations.find(r=>r.turn===turn.turn)?.reason;
      if(critique) turn.supervisor_critique=critique;
    }
    return {candidate_name,title,jd,panel,rubric,anchors,turns,priorities,gaps,skills,score,drills}
  }
  const isOwner = (user) =>
    !!(
      user?.email &&
      e.SUPER_ADMIN_EMAIL &&
      user.email.toLowerCase() === e.SUPER_ADMIN_EMAIL.trim().toLowerCase()
    );
  if (path === "sources" || path.startsWith("sources/")) {
    const user = await current(req, sql);
    if (req.method !== "GET" && req.method !== "OPTIONS") {
      origin(req, e, check);
    }
    const ipHash = e.reviewPrincipal || await ipBucket(req, e.JWT_SECRET, now);
    const out = await handleSources(req, e, sql, check, path, today, user?.id || null, ipHash);
    if (out) return out;
  }
  if (path === "studio") {
    const user = await current(req, sql);
    const usage = tutorUsage(), trace = uuid();
    const scoped = {...e, SARVAM_API_KEY:e.SARVAM_API_KEY && {apiKey:e.SARVAM_API_KEY,record:usage.record}};
    try {
      const result = await tutor(req, scoped, sql, check, today, interviewEvidence, {
        owner: isOwner(user) ? user.id : null, principal:user?.id,
      });
      return json({...result, usage:usage.summary(), trace});
    } finally {
      if (e.COACH_METRICS === "1") console.info(JSON.stringify({agent:"tutor",trace,...usage.summary()}));
    }
  }
  if (path === "studio/room") {
    origin(req,e,check);
    check(req.method==="POST");
    const b=await req.json();
    check(typeof b.skill==="string" && b.skill.trim() && b.skill.length<=120 && Object.hasOwn(voices,b.lang),"Choose a skill and language",400);
    const user=await current(req,sql);
    const evidence=b.interview ? await interviewEvidence(b.interview) : null;
    const turn=Number.isSafeInteger(b.turn)?b.turn:undefined;
    if (evidence && turn !== undefined) {
      check(turn>0 && evidence.turns?.[turn-1],"Choose an available report question.",400);
      evidence.turns=[{...evidence.turns[turn-1],turn}];
      delete evidence.jd;
      delete evidence.gaps;
      delete evidence.priorities;
      delete evidence.drills;
    }
    const ownerId=isOwner(user)?user.id:null;
    const key=ownerId?"owner-voice-room:"+ownerId:"voice-room:"+(e.reviewPrincipal || await ipBucket(req,e.JWT_SECRET,now));
    const usage=await sql("INSERT INTO limits VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET count=count+1 RETURNING count",key,today).first();
    check(usage.count<=(quotaLimit(e, ownerId ? 50 : 8)),"Daily voice tutor limit reached",429);
    const room="tutor-"+uuid();
    if (b.source) b.source = await resolveTutorSource(b.source,user?.id,sql,check);
    const safeSource =
      b.source && Array.isArray(b.source.chunks)
        ? {
            storedId:b.source.storedId, version:b.source.version,
            kind: ["document", "video", "interview"].includes(b.source.kind) ? b.source.kind : "document",
            title: String(b.source.title || "").slice(0, 120),
            videoId: typeof (b.source.meta?.videoId || b.source.videoId) === "string"
              ? String(b.source.meta?.videoId || b.source.videoId).slice(0, 20)
              : undefined,
            chunks: b.source.chunks.slice(0, 16).map((ch) => ({
              ref: String(ch?.ref || "").slice(0, 24),
              ...(typeof ch?.startSec === "number" ? { startSec: ch.startSec } : {}),
              text: String(ch?.text || "").slice(0, 650),
            })),
          }
        : null;
    const recentDialogue = Array.isArray(b.dialogue) ? b.dialogue.slice(-8) : [];
    const cfg={returning:b.returning===true,difficulty:["Guided","Standard","Advanced"].includes(b.difficulty)?b.difficulty:"Standard",dialogue:recentDialogue,attempts:(b.attempts||[]).slice(-2),skill:b.skill,lang:b.lang,voice:voices[b.lang][b.voice===1?1:0],goal:String(b.goal||"").slice(0,1000),hints:b.hints!==false,
      interview:b.interview||null,turn,evidence,source:safeSource,candidate_name:evidence?.candidate_name||user?.name||String(b.name||"").slice(0,100),question:String(b.question||"").slice(0,1500)};
    check(JSON.stringify(cfg).length<=48000,"Start a new drill before opening voice",400);
    await sql("DELETE FROM tutor_rooms WHERE expires < ?",now).run();
    await sql("INSERT INTO tutor_rooms(id,owner,expires,config) VALUES(?,?,?,?)",room,user?.id||null,now+900000,JSON.stringify(cfg)).run();
    const jwt=await sign({iss:e.LIVEKIT_API_KEY,sub:"learner-"+room,video:{roomJoin:true,room,canSubscribe:true,canPublish:true,canPublishSources:["microphone"],canPublishData:false},roomConfig:{agents:[{agentName:"panelcoach"}]}},sec+900,e.LIVEKIT_API_SECRET);
    return json({jwt,url:e.LIVEKIT_URL});
  }
  if (/^tutor-agent\/tutor-[a-f0-9-]+\/events$/.test(path) && req.method === "POST") {
    check(e.AGENT_KEY && token === e.AGENT_KEY);
    const id = path.split("/")[1];
    const row = await sql("SELECT config FROM tutor_rooms WHERE id=? AND expires>?", id, now).first();
    check(row, "Tutor session expired", 410);
    const c = JSON.parse(row.config);
    const { events } = await req.json();
    check(
      Array.isArray(events) &&
        events.length > 0 &&
        events.length <= 40 &&
        events.every(
          (x) =>
            typeof x.id === "string" &&
            typeof x.stage === "string" &&
            Number.isSafeInteger(x.at) &&
            x.id.length <= 80 &&
            JSON.stringify(x).length <= 2000,
        ),
      "Invalid events",
      400,
    );
    await e.DB.batch(
      events.map((event) =>
        eventInsert(e.DB, c.interview || null, { ...event, source: event.source || "tutor_room", tutorRoom: id }),
      ),
    );
    return json({ ok: true });
  }
  if (/^tutor-agent\/tutor-[a-f0-9-]+$/.test(path)) {
    check(e.AGENT_KEY && token===e.AGENT_KEY);
    const id=path.split("/")[1];
    const row=await sql("SELECT * FROM tutor_rooms WHERE id=? AND expires>?",id,now).first();
    check(row,"Tutor session expired",410);
    const c=JSON.parse(row.config);
    if(req.method==="GET") return json(c);
    check(req.method==="POST");
    await chargeBurst(sql,"agent:"+id,now,quotaLimit(e, 8));
    const {answer,question,action="review"}=await req.json();
    check(["review","quiz","diagram"].includes(action),"Unsupported voice tutor action",400);
    const body={action,turn:c.turn,skill:c.skill,lang:c.lang,goal:c.goal,interview:c.interview,sourcePacket:c.source,question:question||c.question||c.goal||c.skill,answer};
    const report=async()=>c.evidence;
    const result=await tutor(new Request(req.url,{method:"POST",body:JSON.stringify(body)}),e,sql,check,today,report,{agent:true,principal:row.owner});
    if(action!=="review") return json(result);
    await sql("UPDATE tutor_rooms SET result=? WHERE id=?",JSON.stringify(result),id).run();
    if(row.owner) {
      const entry={id,skill:c.skill,goal:c.goal,interview:c.interview,date:new Date(now).toISOString(),scores:[result.score],lesson:result.lesson,next:result.example,days:[],links:[]};
      await sql("INSERT OR REPLACE INTO learner_activity VALUES(?,?,?,?)",row.owner,id,now,JSON.stringify(entry)).run();
    }
    return json(result);
  }
  const get = (id) => sql("SELECT * FROM interviews WHERE id=?", id).first();
  if (path === "panels" || path === "admin/panels") {
    if (path === "admin/panels" && req.method === "POST") {
      const saved = configure(await req.json(), await profiles());
      check(
        saved,
        "Check the role, panelists and four weights totaling 100%.",
        400,
      );
      await sql(
        "INSERT OR REPLACE INTO practice_panels VALUES(?,?)",
        saved.id,
        JSON.stringify(saved),
      ).run();
      return json(saved);
    }
    check(req.method === "GET");
    const list = await panels(e.DB);
    return json(path === "panels" ? list.filter((p) => p.enabled) : list);
  }
  if (path === "admin/personas/delete" && req.method === "POST") {
    const { id } = await req.json();
    check(typeof id === "string" && id.trim(), "Missing persona id", 400);
    check(
      !sample.some((s) => s.id === id),
      "Built-in personas cannot be deleted",
      400,
    );
    await sql("DELETE FROM personas WHERE id=?", id).run();
    return json({ list: await profiles(), voices, rubric, anchors });
  }
  if (path === "admin/personas") {
    if (req.method === "POST") {
      const p = await req.json();
      p.id ||= uuid();
      check(valid(p), "Invalid profile or voice", 400);
      await sql(
        "INSERT OR REPLACE INTO personas VALUES(?,?)",
        p.id || uuid(),
        JSON.stringify(p),
      ).run();
    }
    return json({ list: await profiles(), voices, rubric, anchors });
  }
  if (path === "admin/voice-preview") {
    const p = await req.json();
    p.id ||= uuid();
    check(valid(p));
    return json(
      await sarvam(e.SARVAM_API_KEY, "text-to-speech", {
        model: "bulbul:v4-flash",
        speaker: p.voice,
        target_language_code: p.lang,
        text: p.text || "Welcome. Tell me about a challenging project.",
      }),
    );
  }
  async function readPdf(file, document) {
    check(file?.size && file.size <= 8000000, "Select a PDF under 8 MB", 400);
    check(
      file instanceof File && (await file.slice(0, 5).text()) === "%PDF-",
      "Please upload a valid PDF.",
      400,
    );
    const event = {
      id: uuid(),
      at: now,
      model: "Document AI",
      stage: "document_parse",
      status: "ok",
      document,
      source: "Sarvam",
    };
    let text;
    try {
      text = await parse(e.SARVAM_API_KEY, file, (usage) =>
        Object.assign(event, usage),
      );
    } catch (err) {
      if (err instanceof SarvamError) throw err;
      throw new Response(
        "Unable to read the PDF. Paste your details instead.",
        { status: 422 },
      );
    }
    event.ms = Date.now() - now;
    return { text, event };
  }
  if (path === "admin/parse") {
    const form = await req.formData();
    const { text, event } = await readPdf(
      form.get("file"),
      form.get("kind") === "jd" ? "Job description" : "Resume",
    );
    await eventInsert(e.DB, null, event).run();
    return json({ text, usageId: event.id });
  }
  if (path === "admin/interviews" && req.method === "GET") {
    const before = Number(
      url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
    );
    const cursor = url.searchParams.get("cursor") || "";
    check(Number.isSafeInteger(before), "Invalid date", 400);
    return json(
      (
        await sql(
          "SELECT id,scheduled,status,started,json_extract(report,'$.score') score,json_extract(config,'$.title') title,json_extract(config,'$.name') name,json_extract(config,'$.email') email,json_extract(config,'$.demo') demo,(SELECT SUM(inr) FROM agent_events WHERE interview=interviews.id) inr FROM interviews WHERE (scheduled,id)<(?,?) ORDER BY scheduled DESC,id DESC LIMIT 100",
          before,
          cursor,
        ).all()
      ).results,
    );
  }
  if (path === "demo" || path === "admin/interviews") {
    check(req.method === "POST");
    const demo = path === "demo",
      id = uuid();
    let c, parseEvent, account;
    if (demo) {
      account=await current(req,sql)
      if(account)origin(req,e,check)
      const formUpload = req.headers
        .get("Content-Type")
        ?.startsWith("multipart/form-data");
      const input = formUpload
        ? Object.fromEntries(await req.formData())
        : await req.json().catch(() => null);
      const role = (await panels(e.DB)).find(
        (p) => p.id === input?.role && p.enabled,
      );
      check(role, "Choose an available role.", 400);
      const field = (k) =>
        typeof input[k] === "string" ? input[k].trim() : "";
      const name = field("name"),
        email = field("email"),
        profile = field("profile"),
        file = input.file;
      if(account)check(account.email.toLowerCase()===email.toLowerCase(),"Use your signed-in email",400)
      check(
        name && name.length <= 100 && validEmail(email),
        "Enter your name and a valid email.",
        400,
      );
      check(
        profile.length <= 20000 && (profile || file instanceof File),
        "Paste your experience or upload a résumé.",
        400,
      );
      check(input.consent === "yes", "Confirm the data sharing notice.", 400);
      const day = Math.floor(now / 86400000);
      const hash = await crypto.subtle.digest(
        "SHA-256",
        bytes(e.JWT_SECRET + day + (e.reviewPrincipal || req.headers.get("CF-Connecting-IP"))),
      );
      const row = await sql(
        "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET count=count+1 RETURNING count",
        Array.from(new Uint8Array(hash)).join("."),
        day,
      ).first();
      check(row.count <= quotaLimit(e,12), "Daily practice limit reached", 429);
      let resume = profile;
      if (file) {
        const parsed = await readPdf(file, "Resume");
        resume = parsed.text;
        parseEvent = parsed.event;
        check(resume.trim(), "No text detected. Paste your background.", 422);
      }
      c = {
        ...role,
        roleId: role.id,
        name,
        email,
        resume,
        profile: file ? profile : "",
        inputMethod: file ? "PDF" : "Text",
        coachingLanguage: field("coachingLanguage") || "en-IN",
        interviewMode: field("interviewMode") === "guided" ? "guided" : "adaptive",
        scheduled: Date.now(),
        recording: false,
      };
      delete c.id;
      delete c.enabled;
    } else {
      c = await req.json();
      if (c.roleId) {
        const role = (await panels(e.DB)).find(
          (p) => p.id === c.roleId && p.enabled,
        );
        check(role, "Panel unavailable. Choose another role.", 400);
        const { title, jd, panel, rubric, anchors } = role;
        Object.assign(c, { title, jd, panel, rubric, anchors });
      }
      check(
        typeof c.name === "string" &&
          c.name.trim() &&
          c.name.length <= 100 &&
          (!c.email || validEmail(c.email)),
        "Check candidate name and email",
        400,
      );
    }
    c.demo = demo;
    check(
      !c.coachingLanguage || Object.hasOwn(studyLanguages, c.coachingLanguage),
      "Unsupported coaching language",
      400,
    );
    check(
      Number.isSafeInteger(c.scheduled) &&
        typeof c.jd === "string" &&
        c.jd.trim() &&
        c.jd.length <= 12000 &&
        typeof c.resume === "string" &&
        (c.resume.trim() || (!demo && c.roleId)) &&
        c.scheduled >= now - 900000 &&
        c.title?.trim() &&
        c.name &&
        c.panel.length >= 1 &&
        c.panel.length <= 3 &&
        new Set(c.panel.map((p) => p.id)).size === c.panel.length &&
        c.panel.every(
          (p) =>
            valid(p) &&
            Number.isInteger(p.quota) &&
            p.quota >= 5 &&
            p.quota <= 8,
        ) &&
        c.rubric.every(([k, v]) => k.trim() && Number.isInteger(v) && v >= 0) &&
        c.rubric.reduce((s, r) => s + r[1], 0) === 100 &&
        c.anchors.length === 5 &&
        c.anchors.every((a) => a.trim()),
      "Check panel, schedule and weights",
      400,
    );
    const usageIds = Object.values(c.usageIds || {})
      .filter((v) => typeof v === "string")
      .slice(0, 2);
    delete c.usageIds;
    const requestId = !demo && c.askRequestId;
    delete c.askRequestId;
    let reservation;
    if (requestId) {
      check(typeof requestId === "string" && /^[a-f0-9-]{36}$/.test(requestId));
      const owner = await current(req, sql);
      check(owner);
      const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes(JSON.stringify(c))))).join(".");
      const prior = await sql("SELECT * FROM ask_invites WHERE request=? AND owner=?", requestId, owner.id).first();
      if (prior) {
        check(prior.fingerprint===fingerprint,"This invitation already exists with different details. Check Reviews.",409);
        const invite = await sign({kind:"invite", id:prior.interview},Math.floor(c.scheduled/1000)+901);
        return json({id:prior.interview,link:e.SITE+"/join/"+invite,sent:prior.state==="sent",state:prior.state});
      }
      reservation=sql("INSERT INTO ask_invites VALUES(?,?,?,?,?)",requestId,owner.id,fingerprint,id,"unknown");
    }
    const insert = sql(
      "INSERT INTO interviews(id,config,scheduled) VALUES(?,?,?)",
      id,
      JSON.stringify(c),
      c.scheduled,
    );
    if(account)await e.DB.batch([insert,sql("INSERT INTO learner_interviews VALUES(?,?)",id,account.id),...(parseEvent?[eventInsert(e.DB,id,parseEvent)]:[])])
    else if (parseEvent)
      await e.DB.batch([insert, eventInsert(e.DB, id, parseEvent)]);
    else if (usageIds.length || reservation)
      await e.DB.batch([
        ...(reservation ? [reservation] : []),
        insert,
        ...usageIds.map((key) =>
          sql(
            "UPDATE agent_events SET interview=? WHERE id=? AND interview IS NULL",
            id,
            key,
          ),
        ),
      ]);
    else await insert.run();
    const invite = await sign(
      { kind: "invite", id },
      Math.floor(c.scheduled / 1000) + 901,
    );
    const link = e.SITE + "/join/" + invite;
    const sent = demo || !c.email ? false : await sendInvite(c, link);
    if (reservation) await sql("UPDATE ask_invites SET state=? WHERE request=?",sent?"sent":c.email?"unknown":"link",requestId).run();
    return json({link,id,sent});
    async function sendInvite(config, url) {
      const { subject, text, html } = invitation(
        config,
        url,
        !!e.MEDIA && !!config.recording,
      );
      return mail(config.email, subject, text, html).catch(() => false);
    }
  }
  if (path.startsWith("candidate/validate/")) {
    const { id } = await verify(path.split("/").pop(), "invite"),
      row = await get(id);
    check(
      row && now >= row.scheduled - 600000 && now <= row.scheduled + 900000,
      "Outside the interview access window",
    );
    check(!row.nonce, "This invitation is already in use", 409);
    const { title, name, panel, recording } = JSON.parse(row.config);
    if (e.HF_PYTHON_BACKEND_URL) {
      await chargeBurst(sql, "warm:"+id, now, quotaLimit(e, 6));
      ctx.waitUntil(agentOnline(e));
    }
    return json({
      title,
      name,
      panel,
      id,
      recording: !!e.MEDIA && !!recording,
      token: await sign(
        { kind: "lobby", id },
        Math.floor(row.scheduled / 1000) + 901,
      ),
    });
  }
  if (path === "candidate/livekit-token") {
    const { id } = await verify(token, "lobby"),
      nonce = uuid();
    const row = await sql(
      "UPDATE interviews SET nonce=?,started=?,status='Live' WHERE id=? AND nonce IS NULL AND scheduled BETWEEN ? AND ? RETURNING config",
      nonce,
      now,
      id,
      now - 900000,
      now + 600000,
    ).first();
    check(row, "Window closed or another tab has joined", 409);
    const jwt = await sign(
      {
        iss: e.LIVEKIT_API_KEY,
        sub: "candidate-" + id,
        name: JSON.parse(row.config).name,
        video: {
          roomJoin: true,
          room: id,
          canSubscribe: true,
          canPublish: true,
          canPublishData: true,
          canPublishSources: ["microphone"],
        },
        roomConfig: { agents: [{ agentName: "panelcoach" }] },
      },
      sec + 7200,
      e.LIVEKIT_API_SECRET,
    );
    return json({
      jwt,
      url: e.LIVEKIT_URL,
      token: await sign({ kind: "session", id, nonce }, sec + 10800),
    });
  }
  if (path === "media") {
    const { id, key, method } = await verify(url.searchParams.get("t"), "file");
    check(method === req.method);
    if (method === "PUT") {
      const size = Number(req.headers.get("content-length"));
      check(
        size > 0 && size < 25000000 && key.startsWith("recordings/"),
        "Invalid recording size",
        400,
      );
      const seq = Number(key.split("/").pop().split(".")[0]);
      await e.MEDIA.put(key, req.body, {
        httpMetadata: { contentType: "video/webm" },
      });
      await sql(
        "INSERT OR IGNORE INTO chunks VALUES(?,?,?)",
        id,
        seq,
        now,
      ).run();
      return json({ ok: true });
    }
    if (key.startsWith("reports/")) {
      const pdf = (await e.MEDIA?.get(key))?.body ?? (await get(id))?.pdf;
      check(pdf, "Report unavailable", 404);
      // D1 materializes BLOB columns as number arrays.
      return new Response(Array.isArray(pdf) ? Uint8Array.from(pdf) : pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="PanelCoach.pdf"',
        },
      });
    }
    const obj = await e.MEDIA.get(key);
    check(
      obj && now - obj.uploaded.getTime() < 432000000,
      "Recording expired",
      410,
    );
    return new Response(obj.body, {
      headers: { "Content-Type": "video/webm" },
    });
  }
  if (path.startsWith("agent/")) {
    check(token && token === e.AGENT_KEY);
    const id = path.split("/")[1],
      row = await get(id);
    check(row?.nonce);
    if (path === "agent/" + id + "/events" && req.method === "POST") {
      const { events } = await req.json();
      check(
        Array.isArray(events) &&
          events.length > 0 &&
          events.length <= 40 &&
          events.every(
            (x) =>
              typeof x.id === "string" &&
              typeof x.stage === "string" &&
              Number.isSafeInteger(x.at),
          ),
        "Invalid event batch",
        400,
      );
      await e.DB.batch(events.map((event) => eventInsert(e.DB, id, event)));
      return json({ ok: true });
    }
    const config = JSON.parse(row.config);
    if (req.method === "GET") return json({ ...config, started: row.started });
    const { report, pdf } = await req.json(),
      key = "reports/" + id + ".pdf";
    const data = Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0));
    if (e.MEDIA) await e.MEDIA.put(key, data);
    await sql(
      "UPDATE interviews SET status='Completed',report=?,pdf=? WHERE id=?",
      JSON.stringify(report),
      e.MEDIA ? null : data.buffer,
      id,
    ).run();
    if (config.email && !config.demo)
      ctx.waitUntil(
        media(id, key).then((link) =>
          mail(
            config.email,
            "Your PanelCoach report",
            "Download within 15 minutes: " + link,
          ),
        ),
      );
    return json({ ok: true });
  }
  const review =
    path.startsWith("admin/interviews/") && path.endsWith("/review");
  const auth = review
    ? { id: path.split("/")[2] }
    : await verify(token, "session");
  const id = auth.id,
    row = await get(id);
  check(row && (review || row.nonce === auth.nonce));
  if (path === "candidate/proctoring-chunk") {
    const { seq, event, offset } = await req.json();
    if (event) {
      await sql(
        "INSERT INTO events VALUES(?,?,?)",
        id,
        Math.round(offset),
        String(event).slice(0, 80),
      ).run();
      return json({ ok: true });
    }
    check(
      e.MEDIA &&
        JSON.parse(row.config).recording &&
        Number.isInteger(seq) &&
        seq >= 0 &&
        seq < 250,
    );
    return json({
      url: await media(id, "recordings/" + id + "/" + seq + ".webm", "PUT"),
    });
  }
  if (review || path === "candidate/report/" + id) {
    const out = {
      status: row.status,
      report: JSON.parse(row.report),
      pdf: row.report ? await media(id, "reports/" + id + ".pdf") : null,
    };
    if (review) {
      out.trace = (
        await sql(
          "SELECT details FROM agent_events WHERE interview=? ORDER BY at,rowid",
          id,
        ).all()
      ).results.map((x) => JSON.parse(x.details));
      out.config = JSON.parse(row.config);
      out.events = (
        await sql(
          "SELECT * FROM events WHERE interview=? ORDER BY offset",
          id,
        ).all()
      ).results;
      const chunks = (
        await sql(
          "SELECT seq FROM chunks WHERE interview=? AND created>? ORDER BY seq",
          id,
          now - 432000000,
        ).all()
      ).results;
      out.video = await Promise.all(
        chunks.map(({ seq }) =>
          media(id, "recordings/" + id + "/" + seq + ".webm"),
        ),
      );
    }
    return json(out);
  }
  throw new Response("Unknown route", { status: 404 });
}
