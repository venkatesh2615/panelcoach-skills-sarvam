import {current,google,learners,origin} from "./learners.js"
import { tutor } from "./tutor.js";
import { invitation } from "./invitation.js";
import { SignJWT, jwtVerify } from "jose";
import { parse, sarvam } from "./sarvam.js";
import { validEmail } from "./validation.js";
import { panels, configure } from "./panels.js";
import { eventInsert } from "./cost.js";
import { voices, sample, rubric, anchors } from "./catalog.js";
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
const valid = (p) =>
  p.name &&
  p.role &&
  voices[p.lang]?.includes(p.voice) &&
  [1, 2, 3, 4].includes(p.level);
export default {
  async fetch(req, e, ctx) {
    const headers = {
      "Access-Control-Allow-Origin": e.SITE,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    };
    let r;
    try {
      r = req.method === "OPTIONS" ? new Response() : await handle(req, e, ctx);
    } catch (err) {
      r =
        err instanceof Response
          ? err
          : new Response(
              err.message?.startsWith("Sarvam ")
                ? err.message
                : "Service unavailable",
              { status: 502 },
            );
    }
    return new Response(r.body, {
      status: r.status,
      headers: { ...Object.fromEntries(r.headers), ...headers },
    });
  },
};
async function handle(req, e, ctx) {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    now = Date.now(),
    sec = Math.floor(now / 1000);
  const sql = (s, ...a) => e.DB.prepare(s).bind(...a);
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
  if (path === "health") return json({ ok: true, recording: !!e.MEDIA });
  if (path === "agent-health" || url.pathname === "/health") {
    const online = await agentOnline(e);
    return Response.json({ online }, { status: online ? 200 : 503 });
  }
  if (path === "admin/login") {
    check(token && token === e.ADMIN_KEY);
    return json({ token: await sign({ kind: "admin" }) });
  }
  if (path.startsWith("admin/")) await verify(token, "admin");
  if(path==="auth/google"||path==="auth/google/callback")return google(req,e,sql,check,url)
  if(path.startsWith("learner/")||path==="admin/learners")return learners(req,e,sql,check,path,verify)
  const today = Math.floor(now / 86400000);
  if (path === "admin/studio") return json((await sql("SELECT ip AS metric,count FROM limits WHERE day=? AND ip LIKE 'studio:%'",today).all()).results);
  if (path === "studio") return json(await tutor(req,e,sql,check,today));
  const get = (id) => sql("SELECT * FROM interviews WHERE id=?", id).first();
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
  if (path === "panels" || path === "admin/panels") {
    if (path === "admin/panels" && req.method === "POST") {
      const saved = configure(await req.json());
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
      stage: "parse",
      status: "ok",
      document,
      source: "Sarvam",
    };
    let text;
    try {
      text = await parse(e.SARVAM_API_KEY, file, (usage) =>
        Object.assign(event, usage),
      );
    } catch {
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
        bytes(e.JWT_SECRET + day + req.headers.get("CF-Connecting-IP")),
      );
      const row = await sql(
        "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET count=count+1 RETURNING count",
        Array.from(new Uint8Array(hash)).join("."),
        day,
      ).first();
      check(row.count <= 12, "Daily practice limit reached", 429);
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
      !c.coachingLanguage ||
        ["en-IN", "ta-IN", "hi-IN", "kn-IN", "te-IN", "ml-IN"].includes(
          c.coachingLanguage,
        ),
      "Unsupported coaching language",
      400,
    );
    check(
      Number.isSafeInteger(c.scheduled) &&
        typeof c.jd === "string" &&
        c.jd.trim() &&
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
    const insert = sql(
      "INSERT INTO interviews(id,config,scheduled) VALUES(?,?,?)",
      id,
      JSON.stringify(c),
      c.scheduled,
    );
    if(account)await e.DB.batch([insert,sql("INSERT INTO learner_interviews VALUES(?,?)",id,account.id),...(parseEvent?[eventInsert(e.DB,id,parseEvent)]:[])])
    else if (parseEvent)
      await e.DB.batch([insert, eventInsert(e.DB, id, parseEvent)]);
    else if (usageIds.length)
      await e.DB.batch([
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
    return json({
      link,
      id,
      sent: demo || !c.email ? false : await sendInvite(c, link),
    });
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
    if (e.HF_PYTHON_BACKEND_URL) ctx.waitUntil(agentOnline(e));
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
