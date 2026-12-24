// Original practice scenarios. Keep the first paragraph short for role selection.
const requirements = {
  fde: [
    "Shadow operators, map exceptions and agree on a baseline with the customer. Prototype with real workflows, integrate identity and data systems, then own rollout, troubleshooting and handover. Feed recurring customer needs back to product engineering.",
    "Production Python or TypeScript, SQL, APIs, authentication and model evaluation. Explain design decisions to engineers and business sponsors.",
    "Show how a pilot reduced manual work without increasing errors. Cover adoption, escalation and the support runbook.",
  ],
  software: [
    "Own features from design review to on-call support. Model concurrent edits, choose data structures, document service contracts and migrate existing clients safely. Review code and investigate production regressions.",
    "Fluency in a production language, complexity analysis, concurrency, relational storage and automated testing. Communicate clearly in design and code reviews.",
    "Describe a correctness invariant, a test that protects it and how you verified latency under realistic load.",
  ],
  security: [
    "Partner with engineering to review trust boundaries and least-privilege access. Build detection rules from identity and cloud logs, triage alerts and coordinate containment, recovery and post-incident actions.",
    "Cloud IAM, networking, log analysis, scripting and incident documentation. Explain risk and remediation priorities to service owners.",
    "Walk through a defensive control you validated, including false positives, response time and residual risk.",
  ],
  agents: [
    "Map support policies to tool permissions, state transitions and human approval points. Implement resumable workflows with structured inputs, safe retries, audit trails and fallback paths. Review failed traces with operations.",
    "Python or TypeScript, API contracts, state management, LLM tool use and scenario-based evaluation. Distinguish tool failure from reasoning failure.",
    "Demonstrate how you prevent duplicate actions, measure successful resolution and decide when to involve a person.",
  ],
  mlops: [
    "Version datasets, features, code and model artifacts. Build reproducible training jobs and promotion gates, then support canary releases, drift alerts, rollback and retraining with data scientists.",
    "Python, containers, orchestration, CI/CD, model registries and production monitoring. Understand data quality and training-serving skew.",
    "Trace a deployed prediction to a model version and explain how you detected and reversed a regression.",
  ],
  platform: [
    "Treat engineering teams as internal customers. Build reusable infrastructure modules, deployment templates, policy checks and self-service diagnostics. Support migrations and improve documentation from developer feedback.",
    "Kubernetes, infrastructure as code, cloud networking, CI/CD and at least one scripting language. Balance autonomy with operational guardrails.",
    "Measure onboarding time, deployment lead time and support load before and after introducing a paved deployment path.",
  ],
  solutions: [
    "Run discovery workshops, inventory dependencies and convert business constraints into a target architecture. Validate assumptions with a proof of concept. Define migration waves, integration contracts, security reviews and a transition plan.",
    "Cloud compute, storage, networking, identity, integration patterns and cost estimation. Present technical trade-offs to customer leadership.",
    "Explain the business case, migration risks and acceptance criteria for a workload you would move first.",
  ],
  cloud: [
    "Lead architecture reviews for a regulated payments workload. Define availability and data-loss budgets, design regional isolation and replication, and coordinate failover exercises with security, compliance and finance.",
    "Distributed systems, cloud networking, encryption, infrastructure automation, capacity planning and financial modelling. Mentor engineering teams through design reviews.",
    "Justify recovery targets using a failure scenario, measured recovery time, reconciliation checks and expected cost.",
  ],
  backend: [
    "Own order creation, validation and persistence. Define versioned endpoints, handle concurrent writes and duplicate events, and evolve database schemas safely. Instrument queue depth, errors and tail latency.",
    "Server-side programming, SQL indexes and transactions, caching, messaging and integration tests. Diagnose bottlenecks with traces and query plans.",
    "Explain a retry-safe order flow, the consistency guarantees it provides and how you verified throughput.",
  ],
  frontend: [
    "Build reusable checkout components with design and API teams. Handle validation, loading, failure and recovery states. Test keyboard and screen-reader use, profile rendering and track real-user performance after rollout.",
    "TypeScript, a modern component framework, semantic HTML, responsive CSS, browser APIs and automated UI tests. Understand accessibility and Core Web Vitals.",
    "Show how a design or rendering change affected interaction latency, completion rate or accessibility.",
  ],
  fullstack: [
    "Deliver vertical slices of account management and billing. Model entitlements, implement server-side authorization, integrate billing events and keep browser state consistent. Use feature flags and staged schema changes.",
    "TypeScript or equivalent, frontend state management, server APIs, relational databases and end-to-end tests. Collaborate on scope and release sequencing.",
    "Explain how you handle delayed billing events, stale client data and rollback during an incremental launch.",
  ],
  mobile: [
    "Own delivery status updates across unreliable networks. Persist work securely, resolve sync conflicts and manage background tasks within battery limits. Diagnose crash reports and roll out fixes through staged releases.",
    "Native or cross-platform development, app lifecycle, local databases, API integration and device testing. Understand platform permissions and accessibility.",
    "Demonstrate recovery after an offline edit and app restart. Describe crash-free sessions and sync success metrics.",
  ],
  data: [
    "Own the checkout funnel definition with product and finance. Audit tracking changes, join event and order tables, deduplicate retries and distinguish cohort shifts from changes in user behaviour. Maintain a dashboard and explain findings to decision makers.",
    "SQL joins and window functions, spreadsheets or Python, BI tools, sampling and basic statistical inference. Document metric definitions and limitations.",
    "Show how you validated a denominator, quantified uncertainty and recommended a measurable experiment.",
  ],
  engineering: [
    "Design ingestion and transformation jobs for order, refund and currency data. Define table grain and contracts, handle schema changes and automate reconciliation. Support reprocessing without double counting and alert owners to freshness issues.",
    "SQL, Python, orchestration, warehouse modelling, partitioning and data quality tests. Balance compute cost with reporting deadlines.",
    "Explain a recoverable backfill, how it handles late corrections and the checks that protect downstream reports.",
  ],
  science: [
    "Define a churn label and prediction horizon with growth teams. Build reproducible datasets, compare models to a baseline, calibrate risk and design a controlled test of retention offers. Report incremental value and uncertainty.",
    "Python or R, SQL, experimental design, statistical inference and classification metrics. Distinguish predictive accuracy from causal impact.",
    "Justify a time-based evaluation split, a decision threshold and a guardrail for the retention experiment.",
  ],
  ml: [
    "Build candidate retrieval and ranking features with product and data teams. Train reproducible baselines, evaluate across user segments and deploy a monitored inference service. Investigate offline and online metric disagreements.",
    "Python, ML frameworks, embeddings, ranking metrics, distributed data processing and low-latency serving. Understand experiment design and feature freshness.",
    "Defend a model launch using relevance, serving latency, infrastructure cost and results from a controlled rollout.",
  ],
  ai: [
    "Own document ingestion, chunking, retrieval and grounded answer generation for a support assistant. Enforce document permissions, handle missing evidence and escalate uncertain requests. Build regression datasets with support specialists and inspect failures after releases.",
    "Python, LLM APIs, embeddings, vector search, reranking, prompt versioning and observability. Distinguish retrieval misses from unsupported generation.",
    "Compare retrieval and citation quality against a baseline. Explain acceptance thresholds for accuracy, response latency and cost per resolved ticket.",
  ],
  sre: [
    "Partner with service owners to define user-facing indicators and error budgets. Automate rollouts, tune alerts and lead incident response. Reduce recurring manual recovery work through tooling and follow up on postmortem actions.",
    "Linux, cloud networking, containers, infrastructure as code, distributed tracing and scripting. Communicate impact and restoration progress during incidents.",
    "Describe an alert tied to user impact, the rollback decision and how you verified recovery.",
  ],
  qa: [
    "Work with product and developers to identify critical payment risks. Build API, integration and browser tests for retries, refunds and failures. Maintain isolated fixtures, investigate intermittent failures and report release risks.",
    "Test design, an automation framework such as Playwright, API testing, SQL and CI pipelines. Understand test isolation and performance baselines.",
    "Explain which scenarios block a release, how you diagnose flaky failures and what remains outside automation.",
  ],
  product: [
    "Interview learners, analyse drop-off and define a target outcome. Prioritize opportunities, write a scoped brief and agree on launch criteria with design and engineering. Run a measured rollout and use feedback to adjust the roadmap.",
    "Product discovery, funnel analysis, experimentation, prioritization and stakeholder communication. Balance delivery constraints with learner outcomes.",
    "Justify what you would defer, identify a learning metric beyond clicks and specify when to reverse a launch.",
  ],
  design: [
    "Map onboarding barriers with research and compliance teams. Prototype identity verification, error recovery and consent flows. Run usability sessions, contribute components to the design system and inspect shipped behaviour with engineers.",
    "Interaction design, prototyping, qualitative research, accessible content, keyboard navigation and responsive layouts. Explain decisions through a portfolio example.",
    "Describe how observation changed a design decision and how you verified task completion and accessibility.",
  ],
  business: [
    "Facilitate workshops with claims handlers, compliance and engineering. Document current and target processes, reconcile policy exceptions and map data dependencies. Translate decisions into user stories, traceable acceptance criteria and user acceptance tests.",
    "Process modelling, requirements analysis, SQL or spreadsheet reconciliation, stakeholder facilitation and change control. Make ownership and dependencies explicit.",
    "Trace a disputed requirement from discovery to sign-off and show how the change affects processing time or rework.",
  ],
};
export function description(id, summary) {
  const [work, skills, evidence] = requirements[id];
  return [
    summary,
    "Responsibilities\n" + work,
    "Required skills\n" + skills,
    "Evidence to discuss\n" + evidence,
  ].join("\n\n");
}
