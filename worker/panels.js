import { sample, anchors } from "./catalog.js";
import { description } from "./requirements.js";

// Each role has a subject lead, a specialist and a stakeholder interviewer.
const roles = [
  [
    "fde",
    "Forward Deployed Engineer",
    "Work alongside a customer to turn a manual operations workflow into a production AI application. Discover constraints, integrate existing systems, run a pilot, measure adoption and hand over operations.",
    "Forward Deployed Engineering Lead",
    "Customer discovery, rapid prototyping",
    "Solutions Architect",
    "Production integration, access controls, reliability",
    "Customer Operations Director",
    "Business impact, adoption, handover",
  ],
  [
    "software",
    "Software Engineer",
    "Build a reliable collaboration service. Justify algorithms, API contracts, tests and trade-offs during code review.",
    "Staff Software Engineer",
    "Algorithms, data structures",
    "Systems Engineer",
    "Software design, reliability",
    "Engineering Manager",
    "Testing, code review",
  ],
  [
    "security",
    "Cybersecurity Engineer",
    "Protect an enterprise SaaS environment. Review access, monitor anomalies and coordinate a defensive incident response.",
    "Security Architect",
    "Identity management, least privilege",
    "Detection Engineer",
    "Security monitoring, log analysis",
    "Security Operations Lead",
    "Incident response, risk reporting",
  ],
  [
    "agents",
    "AI Agent Engineer",
    "Design a support agent that uses business tools. Handle approvals, retries, quality evaluation and safe escalation to humans.",
    "Agent Engineer",
    "Tool orchestration, state management",
    "AI Reliability Engineer",
    "Evaluation, guardrails, recovery",
    "Service Owner",
    "Escalation, productivity metrics",
  ],
  [
    "mlops",
    "MLOps Engineer",
    "Operate a versioned model training and release pipeline. Monitor drift, automate validation and roll back regressions.",
    "ML Platform Lead",
    "Reproducibility, model registry",
    "Infrastructure Engineer",
    "Deployment automation, compute efficiency",
    "Model Risk Lead",
    "Drift monitoring, release criteria",
  ],
  [
    "platform",
    "Platform Engineer",
    "Build a self-service deployment platform for product teams. Define safe defaults and measure developer experience and reliability.",
    "Platform Architect",
    "Service templates, orchestration",
    "Cloud Engineer",
    "Infrastructure as code, observability",
    "Developer Experience Lead",
    "Developer productivity, adoption",
  ],
  [
    "solutions",
    "Solutions Architect",
    "Plan a customer migration from legacy software to managed cloud services. Define interfaces, costs, milestones and operational ownership.",
    "Enterprise Architect",
    "Solution design, integration patterns",
    "Cloud Specialist",
    "Migration planning, resilience",
    "Customer Success Lead",
    "Cost analysis, stakeholder requirements",
  ],
  [
    "cloud",
    "Senior Cloud Architect",
    "Design resilient payment services across regions. Justify recovery targets, data consistency and infrastructure spend.",
    "Cloud Architect",
    "Distributed systems, availability zones",
    "Platform Engineer",
    "Failover, Kubernetes, CI/CD",
    "Engineering Director",
    "Risk management, cost governance",
  ],
  [
    "backend",
    "Backend Engineer",
    "Build a high-throughput order API. Protect data integrity under retries and explain how you would operate it.",
    "Backend Lead",
    "API design, concurrency",
    "Database Engineer",
    "SQL, transactions, caching",
    "Engineering Manager",
    "Service ownership, incident communication",
  ],
  [
    "frontend",
    "Frontend Engineer",
    "Deliver a fast, accessible checkout across phones and desktops. Explain rendering decisions and how to measure improvements.",
    "Frontend Architect",
    "React, TypeScript, state management",
    "Web Performance Engineer",
    "Rendering, load time, browser testing",
    "Design Lead",
    "Accessibility, responsive interaction",
  ],
  [
    "fullstack",
    "Full Stack Developer",
    "Ship a subscription dashboard from database to browser. Handle permissions, API failures and incremental releases.",
    "Application Architect",
    "End-to-end design, TypeScript",
    "Backend Engineer",
    "Data modeling, API contracts",
    "Product Lead",
    "Delivery planning, user experience",
  ],
  [
    "mobile",
    "Mobile App Developer",
    "Build an offline-capable delivery app. Protect local data, synchronize updates and diagnose device-specific crashes.",
    "Mobile Lead",
    "App lifecycle, native UI",
    "Sync Engineer",
    "Offline storage, conflict resolution",
    "Release Manager",
    "Crash analysis, rollout safety",
  ],
  [
    "data",
    "Data Analyst",
    "Investigate a drop in checkout conversion. Reconcile event data, segment the funnel and present a recommendation.",
    "Analytics Lead",
    "SQL, funnel analysis",
    "Statistician",
    "Sampling, experiment design",
    "Business Partner",
    "Visualization, business impact",
  ],
  [
    "engineering",
    "Data Engineer",
    "Build a daily sales pipeline with late events and backfills. Maintain accurate totals and a dependable reporting deadline.",
    "Data Architect",
    "Warehouse modeling, partitioning",
    "Pipeline Engineer",
    "Streaming, orchestration, retries",
    "Analytics Manager",
    "Data quality, freshness",
  ],
  [
    "science",
    "Data Scientist",
    "Predict customer churn and evaluate a retention intervention. Address leakage, class imbalance and uncertainty.",
    "Data Science Lead",
    "Feature design, predictive modeling",
    "Experimentation Lead",
    "Causal inference, validation",
    "Growth Manager",
    "Retention metrics, budget allocation",
  ],
  [
    "ml",
    "Machine Learning Engineer",
    "Deploy a real-time recommendations model. Maintain serving latency and detect quality regressions after releases.",
    "ML Architect",
    "Ranking, model evaluation",
    "MLOps Engineer",
    "Inference, feature pipelines",
    "ML Product Lead",
    "Monitoring, experiment metrics",
  ],
  [
    "ai",
    "Generative AI Engineer",
    "Build a support assistant grounded in product documentation. Evaluate citation accuracy, privacy and response cost.",
    "AI Architect",
    "Retrieval, embeddings, generation",
    "Evaluation Engineer",
    "Grounding, model testing",
    "Support Lead",
    "Escalation, privacy, adoption",
  ],
  [
    "sre",
    "DevOps / Site Reliability Engineer",
    "Keep a customer-facing service available during deployments. Define reliability objectives and coordinate incident recovery.",
    "SRE Lead",
    "SLOs, error budgets",
    "Infrastructure Engineer",
    "Containers, deployment automation",
    "Incident Commander",
    "Observability, incident response",
  ],
  [
    "qa",
    "QA Automation Engineer",
    "Plan quality assurance for a payments release. Automate critical user journeys and diagnose flaky tests in CI.",
    "Test Architect",
    "Test strategy, boundary cases",
    "Automation Engineer",
    "Browser automation, API testing",
    "Release Lead",
    "Defect triage, release criteria",
  ],
  [
    "product",
    "Product Manager",
    "Prioritize the next release of a learning app. Validate user needs, define success and negotiate engineering constraints.",
    "Product Director",
    "Discovery, prioritization",
    "Product Analyst",
    "Experimentation, retention",
    "Engineering Partner",
    "Scoping, stakeholder alignment",
  ],
  [
    "design",
    "UX / Product Designer",
    "Redesign onboarding for first-time banking customers. Use research, accessible prototypes and usability testing to justify decisions.",
    "Design Director",
    "Interaction design, prototyping",
    "UX Researcher",
    "Usability studies, synthesis",
    "Accessibility Lead",
    "Inclusive design, design systems",
  ],
  [
    "business",
    "Business Analyst",
    "Translate a manual claims process into a digital workflow. Reconcile conflicting requirements and define acceptance tests.",
    "Business Analysis Lead",
    "Requirements, process mapping",
    "Systems Analyst",
    "Data flows, integrations",
    "Operations Manager",
    "Stakeholder alignment, acceptance criteria",
  ],
];

// Editorial order based on Indian hiring demand and emerging deployment roles.
const priority = [
  "software",
  "ai",
  "fde",
  "fullstack",
  "engineering",
  "backend",
  "ml",
  "agents",
  "security",
  "data",
  "sre",
  "cloud",
  "frontend",
  "science",
  "platform",
  "mlops",
  "solutions",
  "product",
  "qa",
  "business",
  "mobile",
  "design",
];
roles.sort((a, b) => priority.indexOf(a[0]) - priority.indexOf(b[0]));
export const defaults = roles.map(([id, title, jd, ...parts]) => ({
  id,
  title,
  jd: description(id, jd),
  enabled: true,
  anchors,
  panel: sample
    .slice(0, 3)
    .map((p, i) => ({ ...p, role: parts[2 * i], skills: parts[2 * i + 1] })),
  rubric: [
    [parts[1].split(",")[0], 35],
    [parts[3].split(",")[0], 30],
    [parts[5].split(",")[0], 20],
    ["Communication clarity", 15],
  ],
}));

export async function panels(db) {
  const { results } = await db
    .prepare("SELECT id,settings FROM practice_panels")
    .all();
  const overrides = new Map(
    results.map((row) => [row.id, JSON.parse(row.settings)]),
  );
  const builtInIds = new Set(defaults.map((d) => d.id));
  const merged = defaults.map((item) => {
    const saved = overrides.get(item.id);
    if (!saved) return item;
    // Upgrade an unchanged original description while preserving admin edits.
    const original = roles.find(([id]) => id === item.id)[2];
    return saved.jd === original ? { ...saved, jd: item.jd } : saved;
  });
  for (const [id, saved] of overrides.entries()) {
    if (!builtInIds.has(id) && saved && typeof saved === "object") {
      merged.push(saved);
    }
  }
  return merged;
}

export function configure(input, profiles = sample) {
  const existing = defaults.find((p) => p.id === input?.id);
  const isCustomId =
    !existing &&
    typeof input?.id === "string" &&
    /^[a-z0-9][a-z0-9-]{1,48}$/.test(input.id);
  if ((!existing && !isCustomId) || typeof input.enabled !== "boolean")
    return null;
  const base = existing || {
    id: input.id,
    anchors,
    panel: sample.slice(0, 3).map((p) => ({ ...p })),
    rubric: [
      ["Technical depth", 35],
      ["System design", 30],
      ["Problem solving", 20],
      ["Communication clarity", 15],
    ],
  };
  const clean = (text, max) =>
    typeof text === "string" && text.length <= max ? text.trim() : "";
  const jd = clean(input.jd, 12000);
  const title = clean(input.title, 100);
  if (!Array.isArray(input.panel) || input.panel.length !== 3) return null;
  const panel = input.panel.map((slot, i) => {
    const profile = slot?.id == null ? base.panel[i] : profiles.find(p => p.id === slot.id);
    const quota = slot?.quota ?? profile?.quota ?? 5;
    if (!profile || !Number.isInteger(quota) || quota < 5 || quota > 8) return null;
    return {
      ...profile,
      quota,
      role: clean(slot?.role, 90),
      skills: clean(slot?.skills, 240),
    };
  });
  if (panel.some(p => !p) || new Set(panel.map(p => p.id)).size !== 3) return null;
  const rubric = base.rubric.map((_, i) => [
    clean(input.rubric?.[i]?.[0], 90),
    input.rubric?.[i]?.[1],
  ]);
  if (
    !jd ||
    !title ||
    panel.some((p) => !p.role || !p.skills) ||
    rubric.some(([k, w]) => !k || !Number.isInteger(w) || w <= 0) ||
    rubric.reduce((sum, [, w]) => sum + w, 0) !== 100
  )
    return null;
  const jdDocName = clean(input.jdDocName, 140);
  return {
    ...base,
    enabled: input.enabled,
    title,
    jd,
    ...(jdDocName ? { jdDocName } : {}),
    panel,
    rubric,
  };
}
