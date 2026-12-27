import { sample, voices, rubric, anchors } from "./catalog.js";
import { defaults, configure } from "./panels.js";
import { price } from "./cost.js";

const json = (x) => Response.json(x);
const hidden = "Private candidate information";
const stages = new Set(
  "planner supervisor primary intervention handback recognition synthesis evaluator review screen prism resource_search translation delivered recommendation document_parse clarification guardrail verification jd_grounding dictate llm tutor_connected tutor_ended language_switch".split(
    " ",
  ),
);
function metrics(event, i) {
  const row = {
    id: "event-" + i,
    stage: stages.has(event.stage) ? event.stage : "other",
    status: ["ok", "retry", "error", "skipped"].includes(event.status)
      ? event.status
      : "other",
  };
  if (
    [
      "sarvam-105b",
      "saaras:v4",
      "bulbul:v4-flash",
      "sarvam-prism",
      "sarvam-translate:v1",
      "Document AI",
      "gemma4",
      "embeddinggemma-2",
      "dictate-v1",
    ].includes(event.model)
  ) {
    row.model = event.model;
    row.rate = price({ model: event.model }).rate;
    for (const k of Object.keys(row.rate))
      if (Number.isFinite(event.rate?.[k])) row.rate[k] = event.rate[k];
  }
  for (const k of [
    "at",
    "turn",
    "input",
    "cached",
    "output",
    "seconds",
    "characters",
    "pages",
    "ms",
    "inr",
    "probability",
    "criticality",
    "pdf_bytes",
  ])
    if (Number.isFinite(event[k])) row[k] = event[k];
  return row;
}
export function exercise(config) {
  const t = config.scheduled;
  const trace = [
    ["planner", "sarvam-105b", { input: 1240, cached: 0, output: 190 }],
    ["primary", "sarvam-105b", { input: 1500, cached: 400, output: 55 }],
    ["synthesis", "bulbul:v4-flash", { characters: 95 }],
    ["recognition", "saaras:v4", { seconds: 28 }],
    ["evaluator", "sarvam-105b", { input: 2100, cached: 500, output: 360 }],
  ].map(([stage, model, usage], i) =>
    price({
      id: "sample-" + i,
      stage,
      model,
      at: t + i * 10000,
      status: "ok",
      ms: 350 + i * 30,
      turn: 1,
      ...usage,
    }),
  );
  const skill = config.rubric[0][0],
    feedback =
      "State the success metric and describe how you would verify the outcome.";
  const turn = {
    name: config.panel[0].name,
    question: "How would you demonstrate " + skill + " in a project?",
    answer:
      "I would compare two designs on a pilot and review the results before rollout.",
    score: 3,
    criterion: 0,
    feedback,
  };
  const report = {
    score: 50,
    verdict: "Sample assessment",
    skills: config.rubric.map(([k], i) => [k, i ? null : 50]),
    rubric: config.rubric,
    anchors,
    counts: config.rubric.map((_, i) => (i ? 0 : 1)),
    panel: [{ name: turn.name, score: 3, feedback }],
    turns: [turn],
    gaps: [{ turn: 1, skill, feedback }],
    priorities: [
      { skill, study: feedback, why: "The pilot has no measurable target." },
    ],
    drills: [
      "Choose a project",
      "Define the baseline",
      "Set a success threshold",
      "Compare two options",
      "Test a failure case",
      "Explain the trade-off",
      "Repeat the exercise and compare results",
    ],
  };
  return {
    config,
    report,
    trace,
    status: "Completed",
    video: [],
    events: [],
    sample: true,
  };
}
export async function reviewer(req, sql, check, path, owner, valid, url) {
  const post = req.method === "POST";
  check(post || req.method === "GET");
  const read = async (kind) =>
    (
      await sql(
        "SELECT payload FROM reviewer_items WHERE owner=? AND kind=?",
        owner,
        kind,
      ).all()
    ).results.map((r) => JSON.parse(r.payload));
  const save = async (kind, item) => {
    const payload = JSON.stringify(item);
    check(payload.length <= 45000, "Use a smaller sample", 400);
    await sql(
      "INSERT OR REPLACE INTO reviewer_items VALUES(?,?,?,?)",
      owner,
      kind,
      item.id,
      payload,
    ).run();
  };
  const roles = async () => {
    const edits = new Map((await read("panel")).map((p) => [p.id, p]));
    return defaults.map((p) => edits.get(p.id) || p);
  };
  if (path === "admin/personas") {
    if (post) {
      const p = await req.json();
      p.id ||= crypto.randomUUID();
      check(
        typeof p.id === "string" && valid(p),
        "Check persona settings",
        400,
      );
      await save("persona", p);
    }
    return json({
      list: Array.from(
        new Map(
          [...sample, ...(await read("persona"))].map((p) => [p.id, p]),
        ).values(),
      ),
      voices,
      rubric,
      anchors,
    });
  }
  if (path === "admin/panels") {
    if (!post) return json(await roles());
    const p = configure(await req.json());
    check(p, "Check role and scoring weights", 400);
    await save("panel", p);
    return json(p);
  }
  if (path === "admin/interviews" && post) {
    const c = await req.json();
    const role = c.roleId
      ? (await roles()).find((r) => r.enabled && r.id === c.roleId)
      : c;
    check(
      role &&
        typeof c.name === "string" &&
        c.name.trim() &&
        Number.isSafeInteger(c.scheduled) &&
        role.title?.trim() &&
        role.panel?.length &&
        role.panel.every(valid) &&
        role.rubric?.length &&
        role.rubric.every(
          ([k, v]) => typeof k === "string" && Number.isInteger(v),
        ) &&
        role.rubric.reduce((a, r) => a + r[1], 0) === 100,
      "Check sample details",
      400,
    );
    const id = "sample-" + crypto.randomUUID();
    await save("sample", {
      id,
      title: role.title,
      name: c.name,
      scheduled: c.scheduled,
      jd: role.jd,
      resume: c.resume,
      panel: role.panel,
      rubric: role.rubric,
    });
    return json({ sample: true, id });
  }
  check(!post, "Only available to Super Admin");
  const seed = {
    id: "sample",
    title: "Cloud Architect",
    panel: sample.slice(0, 3),
    name: "Example learner",
    scheduled: Date.now() - 3600000,
    jd: "Design resilient services",
    resume: "Cloud infrastructure projects",
    rubric,
  };
  if (path === "admin/samples")
    return json(
      [seed, ...(await read("sample"))].map(({ id, title, name }) => ({
        id,
        title,
        name,
      })),
    );
  if (path === "admin/interviews") {
    const before = Number(
      url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
    );
    const rows = (
      await sql(
        "SELECT id,scheduled,status,started,json_extract(report,'$.score') score,json_extract(config,'$.demo') demo,json_extract(config,'$.roleId') roleId,(SELECT SUM(inr) FROM agent_events WHERE interview=interviews.id) inr FROM interviews WHERE (scheduled,id)<(?,?) ORDER BY scheduled DESC,id DESC LIMIT 100",
        before,
        url.searchParams.get("cursor") || "",
      ).all()
    ).results;
    return json(
      rows.map(({ roleId, ...r }) => ({
        ...r,
        name: "Candidate " + r.id.slice(0, 6),
        title:
          defaults.find((d) => d.id === roleId)?.title || "Custom interview",
      })),
    );
  }
  if (/^admin\/interviews\/[^/]+\/review$/.test(path)) {
    const id = path.split("/")[2];
    if (id.startsWith("sample")) {
      const item =
        id === "sample"
          ? seed
          : (await read("sample")).find((s) => s.id === id);
      check(item, "Sample unavailable", 404);
      return json(exercise(item));
    }
    const row = await sql(
      "SELECT scheduled,status,json_extract(config,'$.demo') demo,json_extract(config,'$.roleId') roleId,report FROM interviews WHERE id=?",
      id,
    ).first();
    check(row, "Unavailable", 404);
    const role = defaults.find((r) => r.id === row.roleId);
    const r = JSON.parse(row.report);
    const trace = (
      await sql(
        "SELECT details FROM agent_events WHERE interview=? ORDER BY at,rowid",
        id,
      ).all()
    ).results.map((x, i) => metrics(JSON.parse(x.details), i));
    const score = (v) => (Number.isFinite(v) ? v : null);
    return json({
      status: row.status,
      trace,
      video: [],
      events: [],
      redacted: true,
      config: {
        scheduled: row.scheduled,
        demo: row.demo,
        title: role?.title || "Custom interview",
        name: "Candidate " + id.slice(0, 6),
        panel: [],
        rubric: [],
        jd: hidden,
        resume: hidden,
      },
      report: r
        ? {
            score: score(r.score),
            verdict: "Private assessment",
            skills: (r.skills || []).map((s, i) => [
              "Criterion " + (i + 1),
              score(s[1]),
            ]),
            panel: (r.panel || []).map((p, i) => ({
              name: "Panelist " + (i + 1),
              score: score(p.score),
              feedback: hidden,
            })),
            turns: (r.turns || []).map((t) => ({
              name: "Panel",
              score: score(t.score),
              question: hidden,
              answer: hidden,
            })),
            drills: [hidden],
            gaps: [],
            priorities: [],
          }
        : null,
    });
  }
  check(false);
}
