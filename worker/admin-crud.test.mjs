import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { base64url } from "jose";
import worker from "./index.js";

function makeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of ["schema.sql", "learners.sql", "reviewers.sql", "tutor-rooms.sql"]) {
    db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
  }
  const wrap = (stmt, args = []) => ({
    bind: (...next) => wrap(stmt, next),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({ results: stmt.all(...args) }),
    run: async () => stmt.run(...args),
  });
  const prepare = (sql) => wrap(db.prepare(sql));
  return {
    db,
    d1: {
      prepare,
      batch: async (stmts) => {
        db.exec("BEGIN");
        try {
          const out = [];
          for (const s of stmts) out.push(await s.run());
          db.exec("COMMIT");
          return out;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      },
    },
  };
}

async function seedOwnerSession(db) {
  const ownerId = "owner-1";
  const token = "raw-owner-session-token";
  const digest = base64url.encode(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
  );
  const now = Date.now();
  db.prepare(
    "INSERT INTO learners(id,subject,name,email,joined,last_login) VALUES(?,?,?,?,?,?)",
  ).run(ownerId, "sub-owner", "Owner Admin", "owner@example.org", now, now);
  db.prepare(
    "INSERT INTO learner_sessions(digest,owner,expires) VALUES(?,?,?)",
  ).run(digest, ownerId, now + 86400000);
  return { ownerId, cookie: "__Host-learner=" + token };
}

test("full admin CRUD against real D1 schema (personas, avatars, panels, JD+PDF, interviews, learners)", async () => {
  const { db, d1 } = makeD1();
  const { ownerId, cookie } = await seedOwnerSession(db);
  const env = {
    DB: d1,
    SITE: "https://example.org",
    JWT_SECRET: "test-secret-key-32-chars-minimum-ok!",
    SUPER_ADMIN_EMAIL: "owner@example.org",
    AGENT_KEY: "agent-key",
    SARVAM_API_KEY: "sarvam-key",
    LIVEKIT_API_KEY: "lk-key",
    LIVEKIT_API_SECRET: "lk-secret",
    LIVEKIT_URL: "wss://lk.example.org",
    RESEND_API_KEY: "resend-key",
    FROM: "PanelCoach <no-reply@example.org>",
  };
  const call = (route, body = undefined, asCookie = cookie) =>
    worker.fetch(
      new Request(env.SITE + "/api/" + route, {
        method: body !== undefined ? "POST" : "GET",
        headers: {
          ...(asCookie ? { Cookie: asCookie } : {}),
          Origin: env.SITE,
          "X-Workspace": "owner." + ownerId,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      {},
    );

  // 1. PERSONAS: CREATE with uploaded data URL avatar -> READ -> UPDATE -> DELETE
  const sampleDataUrl =
    "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
  const badAvatarRes = await call("admin/personas", {
    id: "custom-bad",
    name: "Bad Avatar",
    role: "SRE",
    years: 5,
    skills: "Linux",
    lang: "en-IN",
    voice: "simran_en_customer",
    level: 2,
    avatar: "https://evil.example/avatar.png",
  });
  assert.equal(badAvatarRes.status, 400, "external avatar URL must be rejected");

  const oversizedRes = await call("admin/personas", {
    id: "custom-big",
    name: "Big Avatar",
    role: "SRE",
    years: 5,
    skills: "Linux",
    lang: "en-IN",
    voice: "simran_en_customer",
    level: 2,
    avatar: "data:image/png;base64," + "A".repeat(120001),
  });
  assert.equal(oversizedRes.status, 400, "oversized data URL must be rejected");

  const createPersona = await call("admin/personas", {
    id: "custom-sre",
    name: "Karthik Subramanian",
    role: "Staff SRE · Chennai",
    years: 11,
    gender: "Male",
    skills: "SLO, Incident response, Kubernetes",
    lang: "ta-IN",
    voice: "gokul_ta_narration",
    level: 3,
    quota: 5,
    avatar: sampleDataUrl,
  });
  assert.equal(createPersona.status, 200);
  const savedPersonaRow = db.prepare("SELECT profile FROM personas WHERE id='custom-sre'").get();
  assert.ok(savedPersonaRow, "persona row persisted in D1");
  assert.equal(JSON.parse(savedPersonaRow.profile).avatar, sampleDataUrl);

  // UPDATE persona to gradient monogram
  const updatePersona = await call("admin/personas", {
    ...JSON.parse(savedPersonaRow.profile),
    name: "Karthik S.",
    level: 4,
    avatar: "preset:grad-emerald",
  });
  assert.equal(updatePersona.status, 200);
  const updatedList = (await updatePersona.json()).list;
  const updatedItem = updatedList.find((x) => x.id === "custom-sre");
  assert.equal(updatedItem.name, "Karthik S.");
  assert.equal(updatedItem.level, 4);
  assert.equal(updatedItem.avatar, "preset:grad-emerald");

  // Built-in delete protection
  const delBuiltin = await call("admin/personas/delete", { id: "p0" });
  assert.equal(delBuiltin.status, 400, "built-in persona cannot be deleted");

  // DELETE custom persona
  const delCustom = await call("admin/personas/delete", { id: "custom-sre" });
  assert.equal(delCustom.status, 200);
  assert.equal(db.prepare("SELECT count(*) AS n FROM personas WHERE id='custom-sre'").get().n, 0);

  // 2. PRACTICE PANELS: Brief + Optional PDF combined JD (<= 12k) + custom panel + visibility
  const existingPanels = await (await call("admin/panels")).json();
  const cloud = existingPanels.find((p) => p.id === "cloud");
  const combinedJd =
    cloud.jd + "\n\nUploaded Job Description (cloud-arch.pdf)\n" + "Multi-region failover SLO details. ".repeat(180);
  assert.ok(combinedJd.length > 5000 && combinedJd.length < 12000);

  const saveCloud = await call("admin/panels", {
    ...cloud,
    jd: combinedJd,
    jdDocName: "cloud-arch.pdf",
    enabled: true,
    panel: cloud.panel.map((p) => ({ role: p.role, skills: p.skills })),
  });
  assert.equal(saveCloud.status, 200);
  const cloudSaved = await saveCloud.json();
  assert.equal(cloudSaved.jdDocName, "cloud-arch.pdf");

  // Learner-facing GET /api/panels sees updated JD seamlessly
  const learnerPanels = await (await call("panels", undefined, "")).json();
  assert.ok(learnerPanels.find((p) => p.id === "cloud").jd.includes("cloud-arch.pdf"));

  // CREATE custom panel beyond 22 built-ins
  const createPanel = await call("admin/panels", {
    id: "staff-sec-architect",
    title: "Staff Security Architect",
    jd: "Lead zero-trust architecture and incident reviews.",
    jdDocName: "sec-jd.pdf",
    enabled: true,
    panel: [
      { role: "AppSec Lead", skills: "Threat modeling, Auth" },
      { role: "Cloud Sec Engineer", skills: "IAM, KMS" },
      { role: "VP Security", skills: "Risk, Governance" },
    ],
    rubric: [
      ["Threat modeling", 35],
      ["Cloud security", 30],
      ["Incident response", 20],
      ["Communication clarity", 15],
    ],
  });
  assert.equal(createPanel.status, 200);
  const allAdminPanels = await (await call("admin/panels")).json();
  assert.ok(allAdminPanels.some((p) => p.id === "staff-sec-architect"));

  // Hide custom panel -> hidden from learners, visible to admin
  const hidePanel = await call("admin/panels", {
    ...(await createPanel.json()),
    enabled: false,
  });
  assert.equal(hidePanel.status, 200);
  assert.ok(!(await (await call("panels", undefined, "")).json()).some((p) => p.id === "staff-sec-architect"));
  assert.ok((await (await call("admin/panels")).json()).some((p) => p.id === "staff-sec-architect" && !p.enabled));

  // Invalid rubric sum rejected
  const badRubric = await call("admin/panels", {
    ...cloud,
    panel: cloud.panel.map((p) => ({ role: p.role, skills: p.skills })),
    rubric: [
      ["System design", 50],
      ["Technical depth", 20],
      ["Problem solving", 20],
      ["Communication clarity", 20],
    ],
  });
  assert.equal(badRubric.status, 400);

  // 3. INTERVIEWS: INSERT with Document AI usageId linking + READ review
  db.prepare(
    "INSERT INTO agent_events(id,interview,at,details,inr) VALUES(?,NULL,?,?,?)",
  ).run(
    "doc-parse-1",
    Date.now(),
    JSON.stringify({ id: "doc-parse-1", at: Date.now(), model: "Document AI", stage: "parse", status: "ok", pages: 2, inr: 0.25 }),
    0.25,
  );
  const createInterview = await call("admin/interviews", {
    title: "Senior Cloud Architect",
    name: "Priya Demo",
    email: "",
    jd: "Brief text + PDF extracted requirements",
    resume: "12k RPS checkout API lead",
    coachingLanguage: "ta-IN",
    scheduled: Date.now() + 60000,
    usageIds: { jd: "doc-parse-1" },
    panel: cloud.panel.map((p) => ({ ...p, quota: 5 })),
    rubric: cloud.rubric,
    anchors: cloud.anchors,
  });
  assert.equal(createInterview.status, 200);
  const createdInt = await createInterview.json();
  const linkedEvent = db.prepare("SELECT interview FROM agent_events WHERE id='doc-parse-1'").get();
  assert.equal(linkedEvent.interview, createdInt.id, "Document AI usage event linked to interview");

  const reviewRes = await call(`admin/interviews/${createdInt.id}/review`);
  assert.equal(reviewRes.status, 200);
  const reviewJson = await reviewRes.json();
  assert.equal(reviewJson.trace.length, 1);
  assert.equal(reviewJson.trace[0].model, "Document AI");

  // 4. LEARNERS aggregation READ
  const learnersRes = await call("admin/learners");
  assert.equal(learnersRes.status, 200);
  const learnersList = await learnersRes.json();
  assert.equal(learnersList.length, 1);
  assert.equal(learnersList[0].email, "owner@example.org");

  // 5. ADMIN ACCESS toggle UPDATE
  const openAccess = await call("admin/access", { enabled: true });
  assert.equal((await openAccess.json()).enabled, true);
  assert.equal(db.prepare("SELECT reviewers FROM admin_settings WHERE id=1").get().reviewers, 1);
  const closeAccess = await call("admin/access", { enabled: false });
  assert.equal((await closeAccess.json()).enabled, false);
  assert.equal(db.prepare("SELECT reviewers FROM admin_settings WHERE id=1").get().reviewers, 0);

  db.close();
});
