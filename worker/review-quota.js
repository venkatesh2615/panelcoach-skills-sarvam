import { current } from "./learners.js";
import { chargeBurst, ipBucket } from "./burst.js";
import { jwtVerify } from "jose";

const eligible = new Set(["ask", "studio", "studio/room", "demo", "admin/voice-preview",
  "sources/document", "sources/note", "sources/transcript", "sources/video", "sources/retrieve"]);

// Optional temporary capacity, never an authorization grant. A dedicated signing
// secret isolates guest quota tickets from all interview/session credentials.
export async function reviewerEnv(req, env, path, sql, now) {
  if (req.method !== "POST" || req.headers.get("Origin") !== env.SITE || !eligible.has(path) || env.TEST_HIGH_QUOTAS === "1" ||
      !(Date.parse(env.REVIEW_UNTIL) > now)) return env;
  const user = await current(req, sql);
  let subject;
  if (user && String(env.REVIEW_IDS || "").split(",").map(x => x.trim()).includes(user.id)) {
    subject = "member:" + user.id;
  } else if (!user && env.REVIEW_TICKET_SECRET?.length >= 32) {
    const ticket = /(?:^|;\s*)__Host-pc-review=([^;]+)/.exec(req.headers.get("Cookie") || "")?.[1];
    if (ticket && ticket.length < 1500) {
      const verified = await jwtVerify(ticket, new TextEncoder().encode(env.REVIEW_TICKET_SECRET), {
        algorithms: ["HS256"], audience: "panelcoach-quota", issuer: "panelcoach",
        requiredClaims: ["sub","exp","iat"], maxTokenAge:"8h", currentDate: new Date(now)
      }).catch(() => null);
      if (/^[a-zA-Z0-9_-]{8,80}$/.test(verified?.payload.sub || "")) subject = "guest:" + verified.payload.sub;
    }
  }
  if (!subject) return env;
  const reserve = Number(env.REVIEW_RESERVE_PAISE);
  const budget = Number(env.REVIEW_DAILY_PAISE);
  if (![reserve,budget].every(x=>Number.isSafeInteger(x) && x > 0) || reserve > budget) return env;
  await chargeBurst(sql, "review-ip:" + await ipBucket(req,env.JWT_SECRET,now), now, 360);
  // Deduct conservative prepaid capacity per request. Never assume a provider
  // timeout was free. Read-only Ask operations don't consume a paid reservation.
  const op = path === "ask" && Number(req.headers.get("Content-Length") || Infinity) <= 65536
    ? (await req.clone().json().catch(()=>null))?.op : undefined;
  if (path !== "ask" || !op || op === "send") {
    const row = await sql(
      "INSERT INTO limits(ip,day,count) VALUES(?,?,?) ON CONFLICT(ip,day) DO UPDATE SET count=count+excluded.count WHERE count<=? RETURNING count",
      "review:reserved-paise", Math.floor(now/86400000), reserve, budget-reserve
    ).first();
    if (!row) throw new Response("Reviewer allowance used. Try again after UTC midnight.", {
      status:429, headers:{"Retry-After":String(86400-Math.floor(now/1000)%86400)}
    });
  }
  return {...env, reviewPrincipal:"review:" + subject};
}
