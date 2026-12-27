// Opt-in structural checks with synthetic data. Never send a real invite.
import worker from "../worker/index.js";
import { makeD1, seedOwnerSession } from "../worker/ask-fixture.mjs";
if (!process.argv.includes("--live") || !process.env.SARVAM_API_KEY)
  throw Error("Requires --live and SARVAM_API_KEY. Calls paid providers.");
const { db, d1 } = makeD1(),
  { cookie } = await seedOwnerSession(db);
const env = {
  DB: d1,
  SITE: "https://example.org",
  JWT_SECRET: crypto.randomUUID(),
  SARVAM_API_KEY: process.env.SARVAM_API_KEY,
  TAVILY_API_KEY: process.env.TAVILY_API_KEY,
  SERPER_API_KEY: process.env.SERPER_API_KEY,
  SUPER_ADMIN_EMAIL: "owner@example.org",
};
const cases = [
  [
    "home",
    "Can I practise in Tamil?",
    (r) => /Tamil|ta-IN|தமிழ்/i.test(r.answer),
  ],
  [
    "learner",
    "Find a Tamil course about database replication",
    (r) => r.links.some((l) => l.url.startsWith("https://")),
  ],
  [
    "invite",
    "Prepare an interview for Priya for a backend developer role",
    (r) =>
      r.draft?.name === "Priya" &&
      r.draft.roleId === "backend" &&
      !r.draft.email,
  ],
  [
    "learner",
    "Make a 7 day study plan for SQL",
    (r) => r.draft?.days.length === 7,
  ],
  [
    "personas",
    "Draft a Tamil database specialist named Kavitha",
    (r) => r.draft?.lang === "ta-IN",
  ],
  [
    "panels",
    "Suggest rubric weights for this panel",
    (r) => r.draft?.weights.reduce((s, w) => s + w, 0) === 100,
  ],
  [
    "practice",
    "Suggest a panel for a junior developer",
    (r) => !!r.draft?.roleId,
  ],
];
let passed = 0;
for (const [surface, question, check] of cases) {
  const res = await worker.fetch(
    new Request(env.SITE + "/api/ask", {
      method: "POST",
      headers: { Origin: env.SITE, Cookie: cookie },
      body: JSON.stringify({
        surface,
        selected: "backend",
        question,
        op: "send",
        device: crypto.randomUUID(),
        id: crypto.randomUUID(),
        thread: crypto.randomUUID(),
        fresh: true,
      }),
    }),
    env,
    {},
  );
  const body = res.ok ? await res.json() : null;
  const ok =
    body?.answer &&
    !/\b(faqIndex|roleId)\b|^\s*\{/.test(body.answer) &&
    Number.isFinite(body.metrics.inr) &&
    check(body);
  if (ok) passed++;
  else console.log(body?.answer, body?.draft);
  console.log(
    ok ? "PASS" : "FAIL",
    surface,
    question,
    res.status,
    body?.metrics.ms,
    body?.metrics.inr,
  );
}
console.log(
  passed + "/" + cases.length,
  db.prepare("SELECT sum(inr) modelINR FROM ask_runs").get(),
);
if (passed !== cases.length) process.exitCode = 1;
db.close();
