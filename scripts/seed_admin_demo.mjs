/**
 * Repeatable, idempotent local/D1 seed script for Admin Panel review data.
 * Creates ONLY clearly tagged synthetic records prefixed with `demo-*`:
 *   - 30 diverse custom personas across all 11 spoken Indian languages (total 37 w/ built-ins)
 *   - 10 specialized custom practice panels (total 32 w/ built-ins)
 *   - 18 synthetic learners (@demo.panelcoach.local) with paired drill activity
 *   - 30 end-to-end interviews (18 Completed w/ full scorecards & 6-model telemetry, 3 Live, 4 Scheduled, 3 Incomplete, 2 Expired)
 *
 * Usage:
 *   node scripts/seed_admin_demo.mjs --sql-only > .local/seed_admin_demo.sql
 *   node scripts/seed_admin_demo.mjs --db .local/admin_demo.sqlite
 *   node scripts/seed_admin_demo.mjs --db .local/admin_demo.sqlite --clean
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { voices, anchors } from "../worker/catalog.js";
import { price } from "../worker/cost.js";

const now = Date.now();
const DAY = 86400000;
const HR = 3600000;

const esc = (v) =>
  v == null
    ? "NULL"
    : typeof v === "number"
      ? String(v)
      : `'${String(v).replace(/'/g, "''")}'`;

// ------------------------------------------------------------
// 1. 30 Diverse Interviewer Personas (mix of studio & monograms)
// ------------------------------------------------------------
const personaSeeds = [
  // en-IN (10)
  ["demo-persona-01", "Raghavendra Kulkarni", "Principal Backend Architect · Bengaluru", "Distributed systems, Java, Kafka, Idempotency", 15, "Male", 4, "en-IN", "preset:p1"],
  ["demo-persona-02", "Shruti Deshmukh", "Staff SRE · Payments", "Kubernetes, SLOs, Incident response, Chaos drills", 11, "Female", 3, "en-IN", "preset:p0"],
  ["demo-persona-03", "Nikhil Bansal", "Security Architect · FinTech", "Zero trust, IAM, Threat modeling, KMS", 13, "Male", 4, "en-IN", "preset:grad-slate"],
  ["demo-persona-04", "Divya Menon", "Staff ML Systems Engineer", "LLM inference, Evaluation, Python, GPU clusters", 10, "Female", 4, "en-IN", "preset:p2"],
  ["demo-persona-05", "Siddharth Jain", "Principal Product Manager", "Product strategy, Growth metrics, Experimentation", 12, "Male", 2, "en-IN", "preset:p3"],
  ["demo-persona-06", "Pooja Nair", "Staff Frontend Architect", "React, TypeScript, Accessibility, Core Web Vitals", 9, "Female", 3, "en-IN", "preset:grad-teal"],
  ["demo-persona-07", "Varun Sharma", "FinOps & Cloud Director", "Unit economics, Spot capacity, Reserved planning", 16, "Male", 2, "en-IN", "preset:grad-amber"],
  ["demo-persona-08", "Meenakshi Sundaram", "Principal QA Automation Lead", "Playwright, Contract testing, Flake triage", 11, "Female", 2, "en-IN", "preset:grad-indigo"],
  ["demo-persona-09", "Aakash Verma", "VP Engineering · SaaS", "Org scaling, Hiring bars, Technical strategy", 18, "Male", 3, "en-IN", "preset:grad-slate"],
  ["demo-persona-10", "Tanvi Joshi", "Staff UX Research Lead", "Usability testing, Journey mapping, Design systems", 8, "Female", 1, "en-IN", "preset:grad-rose"],
  // hi-IN (3)
  ["demo-persona-11", "Rajesh Tiwari", "Engineering Manager · Noida", "Microservices, Mentoring, Delivery planning", 14, "Male", 2, "hi-IN", "preset:grad-indigo"],
  ["demo-persona-12", "Sunita Mishra", "Staff Data Engineer · Gurugram", "Spark, Iceberg, Data quality, SQL", 11, "Female", 3, "hi-IN", "preset:grad-emerald"],
  ["demo-persona-13", "Manish Agarwal", "Cloud Platform Lead · Jaipur", "Terraform, CI/CD, Multi-region networking", 10, "Male", 3, "hi-IN", "preset:grad-amber"],
  // ta-IN (3)
  ["demo-persona-14", "Karthik Subramanian", "Staff SRE · Chennai", "Disaster recovery, Linux, Observability", 12, "Male", 4, "ta-IN", "preset:p1"],
  ["demo-persona-15", "Revathi Natarajan", "Backend Architect · Coimbatore", "PostgreSQL, API contracts, Caching", 13, "Female", 2, "ta-IN", "preset:grad-teal"],
  ["demo-persona-16", "Aravind Krishnamoorthy", "Applied AI Lead · Chennai", "RAG pipelines, Eval harnesses, Prompt safety", 9, "Male", 3, "ta-IN", "preset:grad-indigo"],
  // te-IN (2)
  ["demo-persona-17", "Padmavathi Reddy", "Principal Data Architect · Hyderabad", "CDC pipelines, Lakehouse, Partitioning", 14, "Female", 3, "te-IN", "preset:grad-rose"],
  ["demo-persona-18", "Chaitanya Varma", "Mobile Architect · Hyderabad", "Android, Offline sync, Performance profiling", 10, "Male", 2, "te-IN", "preset:grad-amber"],
  // kn-IN (2)
  ["demo-persona-19", "Shilpa Rao", "Staff Platform Engineer · Bengaluru", "Internal dev portals, Golden paths, Kubernetes", 11, "Female", 2, "kn-IN", "preset:grad-emerald"],
  ["demo-persona-20", "Girish Hegde", "Embedded Systems Lead · Mysuru", "RTOS, OTA updates, Telemetry, C++", 15, "Male", 4, "kn-IN", "preset:grad-slate"],
  // ml-IN (2)
  ["demo-persona-21", "Deepa Mathew", "Security Engineering Lead · Kochi", "AppSec, OAuth, Audit logging, Compliance", 12, "Female", 3, "ml-IN", "preset:grad-indigo"],
  ["demo-persona-22", "Nithin George", "Full-Stack Tech Lead · Kochi", "Node.js, React, SQLite, Edge Workers", 8, "Male", 1, "ml-IN", "preset:grad-teal"],
  // mr-IN (2)
  ["demo-persona-23", "Snehal Kulkarni", "Senior AI Product Lead · Pune", "LLM UX, Eval metrics, Stakeholder alignment", 11, "Female", 1, "mr-IN", "preset:grad-rose"],
  ["demo-persona-24", "Prashant Patwardhan", "Solutions Architect · Pune", "Enterprise migration, Costing, Integration", 15, "Male", 2, "mr-IN", "preset:p3"],
  // bn-IN (2)
  ["demo-persona-25", "Anindita Sen", "ML Evaluation Researcher · Kolkata", "Benchmarking, Bias testing, Calibration", 9, "Female", 3, "bn-IN", "preset:grad-emerald"],
  ["demo-persona-26", "Subhajit Mukherjee", "Staff Backend Engineer · Kolkata", "Distributed locks, Queues, Go, gRPC", 13, "Male", 4, "bn-IN", "preset:grad-slate"],
  // gu-IN (1)
  ["demo-persona-27", "Harshal Patel", "Principal DevOps Architect · Ahmedabad", "GitOps, Security scanning, Release gates", 12, "Male", 2, "gu-IN", "preset:grad-amber"],
  // pa-IN (1)
  ["demo-persona-28", "Harpreet Singh Gill", "Staff Data Platform Engineer · Chandigarh", "Streaming deduplication, Airflow, dbt", 11, "Male", 3, "pa-IN", "preset:p1"],
  // od-IN (2)
  ["demo-persona-29", "Biswajit Mohanty", "Cloud Reliability Lead · Bhubaneswar", "Multi-AZ failover, Alert hygiene, Runbooks", 10, "Male", 1, "od-IN", "preset:grad-teal"],
  ["demo-persona-30", "Smita Pattnaik", "Technical Program Manager · Bhubaneswar", "Cross-org delivery, Risk burn-down, Milestones", 12, "Female", 1, "od-IN", "preset:grad-indigo"],
];

export const personas = personaSeeds.map(
  ([id, name, role, skills, years, gender, level, lang, avatar], idx) => ({
    id,
    name,
    role,
    skills,
    years,
    gender,
    level,
    lang,
    voice: voices[lang][idx % voices[lang].length],
    quota: 5,
    avatar,
  }),
);

// ------------------------------------------------------------
// 2. 10 New Custom Practice Panels (+ 22 built-ins = 32 total)
// ------------------------------------------------------------
const panelSeeds = [
  ["demo-panel-sec-arch", "Staff Security Architect", true, "staff-sec-jd.pdf", "Lead zero-trust architecture, IAM boundaries, cryptographic key rotation, and incident containment across regulated cloud services.", ["Threat modeling", 35], ["Cloud IAM", 30], ["Incident containment", 20], ["Communication clarity", 15]],
  ["demo-panel-genai-eval", "Generative AI Evaluation Lead", true, "genai-eval-jd.pdf", "Design automated RAG and agent evaluation harnesses measuring faithfulness, hallucination rate, latency SLOs, and regression gates.", ["Eval harnesses", 35], ["LLM reliability", 30], ["Latency & cost", 20], ["Communication clarity", 15]],
  ["demo-panel-data-platform", "Staff Data Platform Engineer", true, "data-platform-jd.pdf", "Build idempotent CDC and lakehouse pipelines using Iceberg, Spark, and deterministic deduplication with row-count invariants.", ["Data modeling", 35], ["Pipeline reliability", 30], ["SQL & deduplication", 20], ["Communication clarity", 15]],
  ["demo-panel-sre-payments", "SRE Lead — Payments", true, "sre-payments-jd.pdf", "Own active-active failover, replication lag gates, chaos game days, and sub-minute recovery runbooks for high-volume payment APIs.", ["Failover & RTO/RPO", 35], ["Observability", 30], ["Chaos validation", 20], ["Communication clarity", 15]],
  ["demo-panel-android", "Principal Android Engineer", true, "", "Architect offline-first Jetpack Compose apps with conflict-free local sync, strict startup budgets, and ANR profiling.", ["Android architecture", 35], ["Offline sync", 30], ["Performance", 20], ["Communication clarity", 15]],
  ["demo-panel-ios", "Principal iOS Engineer", true, "", "Lead Swift Concurrency migrations, memory safety auditing, modular builds, and accessibility compliance at scale.", ["Swift architecture", 35], ["Concurrency & memory", 30], ["App reliability", 20], ["Communication clarity", 15]],
  ["demo-panel-edge", "Embedded & Edge Systems Lead", false, "edge-systems-jd.pdf", "Design deterministic RTOS firmware, signed OTA rollout gates, and bandwidth-constrained telemetry recovery.", ["Systems design", 35], ["Safety & OTA", 30], ["Debugging", 20], ["Communication clarity", 15]],
  ["demo-panel-idp", "Developer Productivity Architect", true, "", "Deliver internal developer platforms, golden CI/CD templates, flaky test quarantine, and measurable DORA improvements.", ["Platform UX", 35], ["CI/CD architecture", 30], ["Adoption metrics", 20], ["Communication clarity", 15]],
  ["demo-panel-finops", "FinOps & Cloud Cost Architect", false, "", "Drive unit-cost optimization across GPU inference, storage tiering, spot orchestration, and multi-region egress.", ["Cost modeling", 35], ["Architecture trade-offs", 30], ["Governance", 20], ["Communication clarity", 15]],
  ["demo-panel-tpm", "Technical Program Manager", false, "tpm-role.pdf", "Coordinate multi-team launches, unblock cross-org dependencies, track milestone risks, and communicate executive trade-offs.", ["Risk management", 35], ["Technical fluency", 30], ["Stakeholder alignment", 20], ["Communication clarity", 15]],
];

export const customPanels = panelSeeds.map(
  ([id, title, enabled, jdDocName, jdText, r0, r1, r2, r3], i) => {
    const pA = personas[i % personas.length];
    const pB = personas[(i + 7) % personas.length];
    const pC = personas[(i + 14) % personas.length];
    return {
      id,
      title,
      enabled,
      ...(jdDocName ? { jdDocName } : {}),
      jd: jdDocName
        ? `${jdText}\n\nUploaded Job Description (${jdDocName})\nExpect concrete architectural trade-offs, failure modes, and measurable verification checks.`
        : jdText,
      anchors,
      panel: [
        { ...pA, quota: 5 },
        { ...pB, quota: 5 },
        { ...pC, quota: 5 },
      ],
      rubric: [r0, r1, r2, r3],
    };
  },
);

// ------------------------------------------------------------
// 3. 18 Synthetic Learners + Paired Drill Activity
// ------------------------------------------------------------
const learnerNames = [
  "Aarav Mehta", "Priya Sharma", "Rohan Verma", "Ananya Iyer", "Karthik Nair",
  "Neha Gupta", "Vikramaditya Rao", "Divya Krishnan", "Siddharth Bose", "Kavya Patel",
  "Arjun Reddy", "Meghna Das", "Rahul Kulkarni", "Pooja Menon", "Nikhil Joshi",
  "Shreya Banerjee", "Devendra Singh", "Aditi Deshpande",
];
const drillSkills = [
  "SQL · Deduplication",
  "System design",
  "Python",
  "Kubernetes failover",
  "API idempotency",
  "React performance",
];

export const learners = learnerNames.map((name, i) => {
  const active = i < 12;
  const lastLogin = now - (active ? (i * 5 + 1) * HR : (i + 3) * DAY);
  return {
    id: `demo-learner-${String(i + 1).padStart(2, "0")}`,
    subject: `demo-sub-${i + 1}`,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@demo.panelcoach.local`,
    joined: now - (30 - i) * DAY,
    last_login: lastLogin,
  };
});

export const activities = [];
learners.forEach((l, i) => {
  const pairs = i < 10 ? 3 : i < 14 ? 2 : 1;
  for (let p = 0; p < pairs; p++) {
    const first = 25 + ((i * 7 + p * 11) % 35);
    const retry = Math.min(100, first + 22 + ((i + p * 5) % 28));
    activities.push({
      owner: l.id,
      id: `demo-act-${i + 1}-${p + 1}`,
      at: l.last_login - p * 4 * HR,
      payload: {
        id: `demo-act-${i + 1}-${p + 1}`,
        skill: drillSkills[(i + p) % drillSkills.length],
        date: new Date(l.last_login - p * 4 * HR).toISOString(),
        scores: [first, retry],
        lesson: "State a concrete decision, why it works, and an observable check.",
        days: [],
        links: [],
      },
    });
  }
});

// ------------------------------------------------------------
// 4. 30 End-to-End Interviews + 6-Model Telemetry
// ------------------------------------------------------------
export const interviews = [];
export const links = [];
export const events = [];
export const agentEvents = [];

for (let i = 0; i < 30; i++) {
  const id = `demo-int-${String(i + 1).padStart(2, "0")}`;
  const learner = learners[i % learners.length];
  const panelObj = customPanels[i % customPanels.length];
  const status =
    i < 18
      ? "Completed"
      : i < 21
        ? "Live"
        : i < 25
          ? "Scheduled"
          : i < 28
            ? "Incomplete"
            : "Expired";
  const scheduled =
    status === "Scheduled"
      ? now + (i - 20) * 6 * HR
      : status === "Live"
        ? now - 20 * 60000
        : status === "Expired"
          ? now - (i - 25) * 3 * DAY
          : now - (i + 1) * 14 * HR;
  const started = status === "Scheduled" || status === "Expired" ? null : scheduled + 30000;
  const demo = i % 2 === 0;
  const score = status === "Completed" ? 48 + ((i * 7) % 44) : null;
  const coachingLanguage = ["en-IN", "ta-IN", "hi-IN", "te-IN", "bn-IN", "kn-IN"][i % 6];

  const config = {
    title: panelObj.title,
    name: learner.name,
    email: learner.email,
    jd: panelObj.jd,
    resume: `[Synthetic Demo Profile] ${learner.name} — 6+ years building distributed services, APIs, and production reliability automation.`,
    profile: "Practising multi-region trade-offs and concise evidence-backed answers.",
    inputMethod: i % 3 === 0 ? "PDF" : "Text",
    coachingLanguage,
    demo,
    scheduled,
    recording: false,
    panel: panelObj.panel,
    rubric: panelObj.rubric,
    anchors,
  };

  let report = null;
  if (status === "Completed") {
    const s0 = Math.min(100, Math.max(25, score - 5));
    const s1 = Math.min(100, Math.max(25, score + 8));
    const s2 = Math.min(100, Math.max(25, score - 2));
    const s3 = Math.min(100, Math.max(50, score + 12));
    report = {
      score,
      verdict:
        score >= 80
          ? "Strong readiness"
          : score >= 65
            ? "Solid with targeted gaps"
            : "Needs deeper verification examples",
      coverage: 70 + (i % 4) * 10,
      answered: 3 + (i % 3),
      quota: 15,
      skills: [
        [panelObj.rubric[0][0], s0],
        [panelObj.rubric[1][0], s1],
        [panelObj.rubric[2][0], s2],
        [panelObj.rubric[3][0], s3],
      ],
      rubric: panelObj.rubric,
      counts: [1, 1, 1, 1],
      anchors,
      panel: panelObj.panel.map((p, pi) => ({
        name: p.name,
        score: Math.min(5, Math.max(2, Math.round((score + (pi - 1) * 8) / 20))),
        feedback: [
          "Good framing; add quantified SLO targets earlier.",
          "Handled follow-up probe well with concrete verification steps.",
          "Clear executive summary and trade-off reasoning.",
        ][pi],
      })),
      turns: [
        {
          name: panelObj.panel[0].name,
          question: `Walk through a recent architecture decision demonstrating ${panelObj.rubric[0][0]}.`,
          answer: "We split read and write traffic and added health checks with latency dashboards.",
          criterion: 0,
          score: 3,
          feedback: "Specify exact thresholds and rollback conditions.",
        },
        {
          name: panelObj.panel[1].name,
          intervention: "Specialist handoff (N+2)",
          question: `How would you verify zero data loss and safe failover for ${panelObj.title}?`,
          answer: "Run checksum verification, gate promotion on replication lag below 200ms, and validate with canary traffic.",
          criterion: 1,
          score: 4,
          feedback: "Strong action, causal reasoning, and observable check.",
        },
      ],
      gaps: [
        {
          skill: panelObj.rubric[0][0],
          note: "Missing concrete rollback trigger and failure-mode evidence.",
        },
      ],
      priorities: [
        {
          skill: panelObj.rubric[0][0],
          why: "Directly affects weighted rubric coverage and reliability confidence.",
          study: "Practise explaining action, causal why, and measurable verification in under 60 seconds.",
          resources: [
            {
              title: "System Design Primer: Reliability & Failover",
              url: "https://www.youtube.com/watch?v=9kY1x8d9abc",
              source: "YouTube",
            },
          ],
        },
      ],
      drills: Array.from(
        { length: 7 },
        (_, d) => `Day ${d + 1}: Explain one ${panelObj.rubric[0][0]} decision and verify it with one metric.`,
      ),
    };
  }

  interviews.push({ id, config, scheduled, started, status, report });
  links.push({ interview: id, owner: learner.id });

  if (started) {
    events.push({ interview: id, offset: 38 + (i % 25), label: "TAB_HIDDEN" });
    const traceSeeds = [
      ["parse", "Document AI", { pages: 2 }, 1180 + (i % 5) * 90, "ok"],
      ["planner", "sarvam-105b", { input: 940 + i * 12, cached: 0, output: 280 }, 1650 + i * 20, "ok"],
      ["primary", "sarvam-105b", { input: 1480 + i * 15, cached: 450, output: 68 }, 620 + (i % 4) * 55, "ok"],
      ["synthesis", "bulbul:v4-flash", { characters: 142 + i * 3 }, 410 + (i % 3) * 45, "ok"],
      ["recognition", "saaras:v4", { seconds: 14 + (i % 10) }, 320 + (i % 3) * 35, i % 9 === 0 ? "retry" : "ok"],
      ["prism", "sarvam-prism", { input: 1620, cached: 0, output: 0, probability: +(0.81 + (i % 12) * 0.012).toFixed(3) }, 390, "ok"],
      ["recommendation", null, { persona: panelObj.panel[1].name, criticality: +(0.83 + (i % 10) * 0.01).toFixed(2), raise_hand: true, reason: "Candidate omitted explicit verification metric and failover gate." }, null, "ok"],
      ...(coachingLanguage !== "en-IN"
        ? [["translation", "sarvam-translate:v1", { characters: 780 + i * 15 }, 840, "ok"]]
        : []),
    ];
    traceSeeds.forEach(([stage, model, usage, ms, evStatus], idx) => {
      const ev = {
        id: `${id}-ev-${idx}`,
        at: started + idx * 18000,
        turn: idx === 0 ? null : idx < 6 ? 1 : 2,
        stage,
        status: evStatus,
        ...(model ? { model, source: "Sarvam" } : {}),
        ...(ms != null ? { ms } : {}),
        ...usage,
      };
      const priced = model ? price(ev) : ev;
      agentEvents.push({
        id: priced.id,
        interview: id,
        at: priced.at,
        details: priced,
        inr: priced.inr ?? null,
      });
    });
  }
}

export function buildSql() {
  const lines = ["BEGIN TRANSACTION;"];
  for (const p of personas) {
    lines.push(
      `INSERT OR REPLACE INTO personas(id,profile) VALUES(${esc(p.id)},${esc(JSON.stringify(p))});`,
    );
  }
  for (const p of customPanels) {
    lines.push(
      `INSERT OR REPLACE INTO practice_panels(id,settings) VALUES(${esc(p.id)},${esc(JSON.stringify(p))});`,
    );
  }
  for (const l of learners) {
    lines.push(
      `INSERT OR REPLACE INTO learners(id,subject,name,email,picture,joined,last_login,preferences) VALUES(${esc(l.id)},${esc(l.subject)},${esc(l.name)},${esc(l.email)},NULL,${l.joined},${l.last_login},'{}');`,
    );
  }
  for (const a of activities) {
    lines.push(
      `INSERT OR REPLACE INTO learner_activity(owner,id,at,payload) VALUES(${esc(a.owner)},${esc(a.id)},${a.at},${esc(JSON.stringify(a.payload))});`,
    );
  }
  for (const x of interviews) {
    lines.push(
      `INSERT OR REPLACE INTO interviews(id,config,scheduled,nonce,started,status,report,pdf) VALUES(${esc(x.id)},${esc(JSON.stringify(x.config))},${x.scheduled},NULL,${esc(x.started)},${esc(x.status)},${x.report ? esc(JSON.stringify(x.report)) : "NULL"},NULL);`,
    );
  }
  for (const lk of links) {
    lines.push(
      `INSERT OR REPLACE INTO learner_interviews(interview,owner) VALUES(${esc(lk.interview)},${esc(lk.owner)});`,
    );
  }
  for (const ev of events) {
    lines.push(
      `INSERT INTO events(interview,offset,label) VALUES(${esc(ev.interview)},${ev.offset},${esc(ev.label)});`,
    );
  }
  for (const ae of agentEvents) {
    lines.push(
      `INSERT OR REPLACE INTO agent_events(id,interview,at,details,inr) VALUES(${esc(ae.id)},${esc(ae.interview)},${ae.at},${esc(JSON.stringify(ae.details))},${esc(ae.inr)});`,
    );
  }
  lines.push("COMMIT;");
  return lines.join("\n");
}

export function buildCleanSql() {
  return [
    "BEGIN TRANSACTION;",
    "DELETE FROM agent_events WHERE interview LIKE 'demo-int-%';",
    "DELETE FROM events WHERE interview LIKE 'demo-int-%';",
    "DELETE FROM learner_interviews WHERE interview LIKE 'demo-int-%' OR owner LIKE 'demo-learner-%';",
    "DELETE FROM learner_activity WHERE owner LIKE 'demo-learner-%';",
    "DELETE FROM interviews WHERE id LIKE 'demo-int-%';",
    "DELETE FROM learners WHERE id LIKE 'demo-learner-%';",
    "DELETE FROM practice_panels WHERE id LIKE 'demo-panel-%';",
    "DELETE FROM personas WHERE id LIKE 'demo-persona-%';",
    "COMMIT;",
  ].join("\n");
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  const args = process.argv.slice(2);
  const clean = args.includes("--clean");
  const sqlOnly = args.includes("--sql-only");
  const dbIdx = args.indexOf("--db");
  const sql = clean ? buildCleanSql() : buildSql();

  if (sqlOnly || dbIdx === -1) {
    process.stdout.write(sql + "\n");
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    const dbFile = resolve(args[dbIdx + 1]);
    const db = new DatabaseSync(dbFile);
    db.exec("PRAGMA foreign_keys = ON");
    for (const f of ["schema.sql", "learners.sql", "reviewers.sql", "tutor-rooms.sql"]) {
      db.exec(readFileSync(resolve("worker", f), "utf8"));
    }
    db.exec(sql);
    const counts = Object.fromEntries(
      ["personas", "practice_panels", "learners", "learner_activity", "interviews", "agent_events"].map(
        (t) => [t, db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n],
      ),
    );
    console.log(JSON.stringify({ mode: clean ? "clean" : "seed", dbFile, counts }, null, 2));
    db.close();
  }
}
