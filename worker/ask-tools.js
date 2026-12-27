import { voices } from "./catalog.js";
import { studyLanguages } from "./languages.js";

export const help = [
  [
    "Choose a coach",
    "/learner",
    "Start with a panel interview to identify a gap, bring your own notes to Document Coach, or study a lecture with Video Coach. Practise in the tutor, explain in your own words, then try again. Guests use local browser storage for learning materials. Signed-in learners can save progress.",
  ],
  [
    "Start practice",
    "/practice",
    "Choose a role and check the panel. Enter the required details, review consent and start self practice. A guest can practise. Sign in for saved progress.",
  ],
  [
    "Document Coach",
    "/docs/new",
    "Upload a PDF/scan (up to 8 MB / 12 pages, parsed via Sarvam Document AI), paste notes, or speak a note with Dictate v1. Look for page references (p.#) when using a source. Check the excerpt before relying on it. Grant permission before uploading files. Use the tutor for teach-back practice.",
  ],
  [
    "Video Coach",
    "/video/new",
    "Try a public YouTube lecture. If captions or transcription are unavailable, upload an SRT/VTT transcript, or transcribe a short audio clip with Saaras v4. Click timestamps to jump straight to that moment.",
  ],
  [
    "Global UI language",
    "/",
    "Click the language pill in the top bar on any main screen to switch menus, buttons, and default voice/study language across all 11 Sarvam voice languages (English default).",
  ],
  [
    "Coach tour",
    "/tour",
    "Watch the English or Hindi walkthrough without login, try the exercise, then open Backstage for language samples and diagrams. The exercise checks wording, not technical correctness.",
  ],
  [
    "Language support",
    "/learn",
    "Spoken languages: " +
      Object.keys(voices).join(", ") +
      ". Study notes: " +
      Object.values(studyLanguages).join(", ") +
      ". The panel and coaching language are configured separately.",
  ],
  [
    "Interview setup",
    "/admin/interviews/new",
    "Select a published role or configure a custom interview. Review the candidate, date, time zone, recording settings and panel before creating an invitation. Reviewer workspaces use samples.",
  ],
  [
    "Persona library",
    "/admin/personas",
    "Select a persona or create a new one. Pick a portrait or upload an image in the editor. Preview the voice before saving.",
  ],
  [
    "Panel scoring",
    "/admin/panels",
    "The panel has one to three distinct interviewers. Four rubric weights total 100%. Adaptive interviews can involve a specialist. Guided interviews can demonstrate a planned handoff.",
  ],
  [
    "Device check and recording",
    "/practice",
    "Use the invitation to open the lobby. Check microphone, camera and screen sharing there. Review the recording notice before joining. Invitations open ten minutes before the scheduled start and close fifteen minutes after it starts.",
  ],
  [
    "Feedback and practice",
    "/learner",
    "A completed interview can include turn feedback, a skill gap and a seven-day plan. In Skill Studio practise a specific answer, request a hint, and try another scenario. Link an eligible report using the same verified email.",
  ],
  [
    "Review costs",
    "/admin/reviews",
    "Reviews and audits show metered interview costs. Estimates are before tax. Missing usage can make the amount partial.",
  ],
  [
    "Learner progress",
    "/learner",
    "The dashboard tracks saved interviews and drills. The gain on a paired drill is the retry score minus the first score. A single attempt has no measured gain.",
  ],
];
export function retrieve(question, surface) {
  const terms = new Set(question.toLowerCase().match(/[\p{L}\p{N}]+/gu));
  const preferred = {
    home: "Choose a coach",
    guide: "Choose a coach",
    document: "Document Coach",
    video: "Video Coach",
    tour: "Coach tour",
    practice: "Start practice",
    lobby: "Device check and recording",
    report: "Feedback and practice",
    review: "Feedback and practice",
    learner: "Learner progress",
    personas: "Persona library",
    panels: "Panel scoring",
    invite: "Interview setup",
    audit: "Review costs",
    cohort: "Learner progress",
  };
  const aliases = {
    "Video Coach": "lecture captions subtitles transcript timestamp",
    "Document Coach": "pdf scan notes page ocr",
    "Device check and recording": "mic permission camera join",
    "Start practice": "job role interview beginner",
    "Language support": "tamil hindi telugu kannada",
  };
  const publicOnly = ![
    "invite",
    "panels",
    "personas",
    "audit",
    "review",
    "cohort",
  ].includes(surface);
  return help
    .filter(
      ([label, url]) =>
        (!publicOnly || !url.startsWith("/admin/")) &&
        (surface !== "lobby" || label === preferred.lobby),
    )
    .map(([label, url, text]) => ({
      id: label.toLowerCase().replaceAll(" ", "-"),
      version: 1,
      language: "en-IN",
      label,
      url,
      text,
      score:
        (label === preferred[surface] ? 4 : 0) +
        [...terms].filter(
          (w) =>
            w.length > 2 &&
            (label + " " + text + " " + (aliases[label] || ""))
              .toLowerCase()
              .includes(w),
        ).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, /[^\x00-\x7F]/.test(question) ? 10 : 5);
}
const topics = {
  database: "database replication failover consistency",
  sql: "SQL joins and window functions",
  algorithms: "algorithms complexity data structures",
  design: "distributed system design",
  communication: "technical interview communication",
  cloud: "cloud architecture reliability",
  ai: "machine learning evaluation",
  frontend: "frontend web accessibility",
  testing: "software testing fundamentals",
  security: "secure application development",
};
export const topicNames = Object.keys(topics);
const domains = [
  "youtube.com",
  "coursera.org",
  "nptel.ac.in",
  "freecodecamp.org",
];
export async function discover(env, topic, language) {
  if (!Object.hasOwn(topics, topic))
    return { links: [], source: "Search links" };
  const skill = topics[topic];
  const term =
    skill +
    " tutorial " +
    (Object.hasOwn(studyLanguages, language)
      ? studyLanguages[language]
      : "English");
  const links = [
    {
      label: "Search YouTube",
      url:
        "https://www.youtube.com/results?search_query=" +
        encodeURIComponent(term),
    },
    {
      label: "Search Coursera",
      url: "https://www.coursera.org/search?query=" + encodeURIComponent(term),
    },
  ];
  const tavily = env.TAVILY_API_KEY,
    serper = env.SERPER_API_KEY || env.serper_api_key;
  if (!tavily && !serper) return { links, source: "Search links" };
  const source = tavily ? "Tavily" : "Serper";
  try {
    const response = await fetch(
      tavily
        ? "https://api.tavily.com/search"
        : "https://google.serper.dev/search",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(tavily
            ? { Authorization: "Bearer " + tavily }
            : { "X-API-KEY": serper }),
        },
        body: JSON.stringify(
          tavily
            ? {
                query: term,
                include_domains: domains,
                max_results: 6,
                search_depth: "basic",
              }
            : {
                q:
                  term +
                  " (" +
                  domains.map((d) => "site:" + d).join(" OR ") +
                  ")",
                num: 6,
              },
        ),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      },
    );
    if (!response.ok) throw Error();
    const data = await response.json(),
      results = [];
    for (const row of (tavily ? data.results : data.organic) || []) {
      let u;
      try {
        u = new URL(row.url || row.link);
      } catch {
        continue;
      }
      if (
        u.protocol !== "https:" ||
        u.username ||
        u.password ||
        u.port ||
        !domains.includes(u.hostname.replace(/^www\./, "")) ||
        typeof row.title !== "string"
      )
        continue;
      if (
        !skill
          .split(" ")
          .some((w) => w !== "and" && row.title.toLowerCase().includes(w))
      )
        continue;
      const host = u.hostname.replace(/^www\./, "");
      if (host === "youtube.com") {
        const id = u.searchParams.get("v");
        if (u.pathname !== "/watch" || !id || !/^[-_a-zA-Z0-9]{11}$/.test(id))
          continue;
        u = new URL("https://www.youtube.com/watch?v=" + id);
      } else {
        const paths = {
          "coursera.org":
            /^\/(learn|specializations|professional-certificates)\/[\w-]+\/?$/,
          "nptel.ac.in": /^\/courses\/[0-9/]+$/,
          "freecodecamp.org": /^\/(news|learn)\/[\w/-]+$/,
        };
        if (!paths[host]?.test(u.pathname)) continue;
        u.search = "";
        u.hash = "";
      }
      if (!results.some((r) => r.url === u.href))
        results.push({
          label: row.title.slice(0, 100),
          url: u.href,
          domain: host,
          retrieved: new Date().toISOString().slice(0, 10),
        });
    }
    if (results.length)
      return {
        links: results.slice(0, 3),
        searches: links,
        language: Object.hasOwn(studyLanguages, language)
          ? studyLanguages[language]
          : "English",
        source,
        attempted: true,
      };
  } catch {}
  return { links, source: "Search links", attempted: true };
}
export function summarize(rows, days, now) {
  const selected = rows.filter(
    (r) => r.scheduled >= now - days * 86400000 && r.scheduled <= now,
  );
  const completed = selected.filter((r) => r.status === "Completed");
  const metered = completed.filter((r) => Number.isFinite(r.inr));
  return {
    days,
    scheduled: selected.length,
    completed: completed.length,
    metered: metered.length,
    missing: completed.length - metered.length,
    estimatedINR: metered.reduce((s, r) => s + r.inr, 0),
  };
}
export function ranking(rows, metric) {
  const list = rows.filter(
    (r) => Number.isFinite(r[metric]) && (metric !== "gain" || r.completed > 0),
  );
  return {
    metric,
    eligible: list.length,
    top:
      list.length < 3
        ? []
        : list
            .sort(
              (a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name),
            )
            .slice(0, 5)
            .map((r) => ({
              name: r.name,
              value: r[metric],
              pairs: r.completed,
            })),
  };
}
export function evidence(report, requested) {
  const turns = report?.turns || [];
  const start = requested > 0 ? requested - 1 : Math.max(0, turns.length - 8);
  return {
    overallOutOf100: report?.score,
    priorities: report?.priorities
      ?.slice(0, 3)
      .map((p) => ({ skill: p.skill, study: p.study })),
    turns: turns.slice(start, start + (requested ? 1 : 8)).map((t, i) => ({
      turn: start + i + 1,
      question: t.question?.slice(0, 500),
      answer: t.answer?.slice(0, 600),
      feedback: t.feedback?.slice(0, 400),
      scoreOutOf5: t.score,
      intervention: !!t.intervention,
    })),
  };
}

const subjectPatterns = {
  sql: /\bsql\b|joins?|window function/i,
  database: /database|replica|failover/i,
  security: /threat|security|authentication/i,
  algorithms: /algorithm|data structure/i,
  cloud: /cloud|reliabilit/i,
  frontend: /frontend|accessibility/i,
  testing: /testing|test coverage/i,
  ai: /machine learning|\bai\b/i,
  design: /system design|distributed/i,
  communication: /communication|presentation/i,
};
export function learnerRequest(question, priority) {
  const plan =
    /\b(?:study plan|learning plan|practice plan|roadmap|7[- ]day|seven[- ]day)\b/i.test(
      question,
    );
  const resources =
    /\b(?:courses?|resources?|tutorials?|videos?|youtube|coursera|nptel)\b/i.test(
      question,
    );
  const topicFor = (text) =>
    Object.keys(subjectPatterns).find((key) => subjectPatterns[key].test(text));
  const topic = topicFor(question);
  const language = Object.keys(studyLanguages).find((key) =>
    question.toLowerCase().includes(studyLanguages[key].toLowerCase()),
  );
  return {
    plan,
    resources,
    language,
    topic: topic || topicFor(priority || ""),
    skill: topic ? (topic === "sql" ? "SQL" : topics[topic]) : priority,
  };
}
export function comparison(period) {
  const label = (x) =>
    x.metered ? "₹" + x.estimatedINR.toFixed(2) : "no metered cost available";
  const { current: a, previous: b } = period;
  return (
    "Last " +
    a.days +
    " days — " +
    label(a) +
    " (" +
    a.metered +
    "/" +
    a.completed +
    " completed interviews metered).\nPrevious " +
    b.days +
    " days — " +
    label(b) +
    " (" +
    b.metered +
    "/" +
    b.completed +
    " metered)." +
    (a.missing + b.missing
      ? "\nPartial estimates. " +
        (a.missing + b.missing) +
        " completed interviews have missing costs."
      : "")
  );
}
