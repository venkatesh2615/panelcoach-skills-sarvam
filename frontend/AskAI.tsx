import { PROTOCOL_VERSION } from "@ag-ui/core";
import { inviteOutcome, consumeAsk, IncompleteRun } from "./AskStream";
import { useLayoutEffect, useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Sparkles,
  Plus,
  X,
  History,
  ArrowUp,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Gauge,
  Reply,
  Trash2,
  ChevronDown,
  SlidersHorizontal,
  BookOpen,
} from "lucide-react";
import { base } from "./shared";
import { useI18n } from "./i18n/I18nProvider";
import "./ask.css";

const prompts = {
  document: [
    "How can I study my notes?",
    "How do page references work?",
    "What happens to a guest document?",
  ],
  video: [
    "How can I learn from a lecture?",
    "What if captions are missing?",
    "How do I revisit a timestamp?",
  ],
  guide: [
    "Which coach should I start with?",
    "How can I study a document?",
    "How can I practise with a video?",
  ],
  home: [
    "How does PanelCoach work?",
    "Can I practise in Tamil?",
    "What can I try as a guest?",
  ],
  tour: [
    "What should I try after the film?",
    "Explain the specialist handoff",
    "What does the exercise check?",
  ],
  practice: [
    "Suggest a panel for a junior developer",
    "Which roles cover data?",
    "How is my answer assessed?",
  ],
  learner: [
    "What should I practise next?",
    "Find a Tamil course for my latest gap",
    "Make a 7-day plan for my weakest skill",
  ],
  lobby: [
    "Will this interview be recorded?",
    "How do I check my mic?",
    "When can I join?",
  ],
  report: [
    "Explain my weakest answer",
    "How could I improve turn 1?",
    "Give me a new practice problem",
  ],
  review: [
    "Which turn needs coaching?",
    "Summarize the specialist intervention",
    "What does the usage log show?",
  ],
  invite: [
    "Draft a backend interview for Priya",
    "Which details are missing?",
    "How do I attach a job description?",
  ],
  panels: [
    "Suggest rubric weights for this panel",
    "Draft a new job description and weights",
    "How do I change interviewers?",
  ],
  personas: [
    "Draft a Tamil database specialist named Kavitha",
    "How do I upload a portrait?",
    "How can I preview a voice?",
  ],
  audit: [
    "Compare costs over the last two weeks",
    "How many sessions completed in 30 days?",
    "How much usage is missing?",
  ],
  cohort: [
    "Top five learners by mean gain",
    "Who completed the most drills?",
    "Explain paired attempts",
  ],
};
export type Surface = keyof typeof prompts;
const hints: Record<Surface, string> = {
  home: "Ask about the three coaching modesâ€¦",
  guide: "Ask how to get startedâ€¦",
  document: "Ask about notes, PDFs or page referencesâ€¦",
  video: "Ask about lectures, captions or timestampsâ€¦",
  tour: "Ask about the walkthroughâ€¦",
  practice: "Ask about roles or interview panelsâ€¦",
  learner: "Ask about skills, resources or practiceâ€¦",
  lobby: "Ask about joining or device setupâ€¦",
  report: "Ask about an answer or skill gapâ€¦",
  review: "Ask about this interviewâ€¦",
  invite: "Describe the interview you want to draftâ€¦",
  panels: "Ask about roles or scoring weightsâ€¦",
  personas: "Describe an interviewerâ€¦",
  audit: "Ask about audits, costs or sessionsâ€¦",
  cohort: "Ask about progress or practice trendsâ€¦",
};
type Turn = {
  id: string;
  at: number;
  question: string;
  answer: string;
  periods?: { current: Period; previous: Period }[];
  leaders?: {
    metric: string;
    eligible: number;
    top: { name: string; value: number }[];
  }[];
  evidence?: {
    turn: number;
    question?: string;
    answer?: string;
    feedback?: string;
  }[];
  links: { label: string; url: string; domain?: string; retrieved?: string }[];
  activity: string[];
  followups: string[];
  metrics: Record<string, any>;
  rating?: string;
  draft?: Record<string, any>;
  inviteApproval?: boolean;
};
type Summary = { id: string; title: string; updated: number };
type Props = {
  surface: Surface;
  record?: string;
  token?: string;
  owner?: string;
};
export function useAskDraft(
  surface: Surface,
  apply: (draft: any) => void,
  selected = "",
) {
  useEffect(() => {
    const handle = (e: CustomEvent) => {
      if (e.detail.surface !== surface) return;
      if (e.detail.probe) {
        e.detail.selected = selected;
        return;
      }
      apply(e.detail.draft);
      e.preventDefault();
    };
    window.addEventListener("pc-ask-draft", handle);
    return () => window.removeEventListener("pc-ask-draft", handle);
  }, [surface, apply, selected]);
}
type Period = {
  days: number;
  completed: number;
  metered: number;
  estimatedINR: number;
};
function usage(turns: Turn[]) {
  const sum = (k: string) => turns.reduce((s, t) => s + (t.metrics[k] ?? 0), 0);
  const measured = (k: string) =>
    turns.every((t) => Number.isFinite(t.metrics[k]));
  const known = turns.filter((t) => Number.isFinite(t.metrics.inr));
  const partial =
    known.length < turns.length || turns.some((t) => t.metrics.partial);
  const cost = known.length
    ? "â‚¹" + sum("inr").toFixed(3) + (partial ? "+" : "")
    : "â€”";
  return {
    cost,
    partial,
    rows: [
      ["Replies", turns.length],
      ["Input", measured("input") ? sum("input") : "â€”"],
      ["Output", measured("output") ? sum("output") : "â€”"],
      [
        "Cache read",
        turns.every((t) => t.metrics.cached != null) ? sum("cached") : "â€”",
      ],
      [
        "Total tokens",
        measured("input") && measured("output")
          ? sum("input") + sum("output")
          : "â€”",
      ],
      ["Elapsed", measured("ms") ? (sum("ms") / 1000).toFixed(1) + " s" : "â€”"],
      ["Estimated INR", cost],
    ],
  };
}
function Usage({ turns, all = false }: { turns: Turn[]; all?: boolean }) {
  const [show, toggle] = useState(false),
    u = usage(turns);
  return (
    <div className="aiMeter">
      <button
        title={all ? "Chat usage" : "Reply usage"}
        aria-expanded={show}
        aria-label={all ? "Chat usage" : "Reply usage"}
        onBlur={() => toggle(false)}
        onClick={() => toggle(!show)}
      >
        <Gauge />
      </button>
      {show && (
        <div className="aiUsage">
          <b>{all ? "This chat so far" : "This reply"}</b>
          {u.rows.map(([k, v]) => (
            <div key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
          {u.partial && (
            <small>Partial estimate. Some usage is unavailable.</small>
          )}
          {!all && <small>Trace {turns[0].id}</small>}
        </div>
      )}
    </div>
  );
}
// Only dock when the remaining workspace can display the three mode cards.
const canDock = () => document.documentElement.clientWidth - 360 >= 900;
function AskChat({ surface, record = "", token = "", owner = "" }: Props) {
  const { lang } = useI18n();
  const panel = useRef<HTMLElement>(null);
  const [docked, dock] = useState(
    canDock,
  );
  const Panel = docked ? "aside" : "dialog";
  const [progress, status] = useState("");
  const [options, showOptions] = useState(false);
  const [plan, savePlan] = useState<any>(null);
  const [open, setOpen] = useState(false),
    [history, list] = useState<Summary[] | null>(null),
    [turns, set] = useState<Turn[]>([]),
    [thread, start] = useState<string>(() => crypto.randomUUID()),
    [text, type] = useState(""),
    [pending, busy] = useState(false),
    [message, note] = useState(""),
    [deep, detail] = useState(false),
    [question, waiting] = useState(""),
    [replyTo, target] = useState(""),
    [turn, focusTurn] = useState("");
  const launch = useRef<HTMLButtonElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    feed = useRef<HTMLDivElement>(null),
    controller = useRef<AbortController>(null);
  const close = () => {
    controller.current?.abort();
    if (panel.current instanceof HTMLDialogElement) panel.current.close();
    setOpen(false);
    launch.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {

    const update = () => dock(canDock());
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    const planRequest = new AbortController();
    if (open && surface === "learner")
      request("plan", {}, planRequest)
        .then(savePlan)
        .catch(() => {});
    return () => planRequest.abort();
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const el = panel.current;
    if (el instanceof HTMLDialogElement) el.showModal();
    else document.documentElement.setAttribute("data-ask-docked", "");
    const vp = window.visualViewport;
    function fit() {
      if (!vp || !el) return;
      el.style.setProperty("--ask-height", vp.height + "px");
      el.style.setProperty("--ask-top", vp.offsetTop + "px");
    }
    fit();
    vp?.addEventListener("resize", fit);
    vp?.addEventListener("scroll", fit);
    if (!window.matchMedia("(pointer:coarse)").matches)
      input.current?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.documentElement.removeAttribute("data-ask-docked");
      window.removeEventListener("keydown", escape);
      vp?.removeEventListener("resize", fit);
      vp?.removeEventListener("scroll", fit);
    };
  }, [open, docked]);
  useEffect(() => {
    if (feed.current)
      feed.current.scrollTop = history ? 0 : feed.current.scrollHeight;
  }, [turns.length, question, open, thread, history, docked]);
  async function request(
    op: string,
    extra: Record<string, any> = {},
    abort?: AbortController,
  ): Promise<any> {
    const approval = op === "preview_invite" || op === "resume_invite";
    const streaming =
      surface === "learner" &&
      op === "send" &&
      import.meta.env.VITE_ASK_STREAM !== "0";
    const run = { threadId: thread, runId: crypto.randomUUID(), id: extra.id };
    let device = sessionStorage.getItem("pc.ask.device");
    if (!device) {
      device = crypto.randomUUID();
      sessionStorage.setItem("pc.ask.device", device);
    }
    const probe = { surface, probe: true, selected: "" };
    window.dispatchEvent(new CustomEvent("pc-ask-draft", { detail: probe }));
    if (!abort) abort = controller.current = new AbortController();
    const res = await fetch(base + "/api/ask", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(streaming || approval ? { Accept: "text/event-stream" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      signal: abort.signal,
      body: JSON.stringify({
        op,
        thread,
        device,
        surface,
        record,
        owner,
        lang,
        selected: probe.selected,
        ...(streaming || approval
          ? { ...run, protocolVersion: PROTOCOL_VERSION }
          : {}),
        ...extra,
      }),
    });
    if (!res.ok) {
      const error = (await res.text()).slice(0, 180) || "Request failed";
      const delay = Number(res.headers.get("Retry-After"));
      if (res.status === 429 && delay > 0 && Number.isFinite(delay)) {
        const resetAt = new Date(Date.now() + delay * 1000);
        throw Error(error + " Â· Try again " + resetAt.toLocaleString());
      }
      throw Error(error);
    }
    if (approval) return inviteOutcome(res, run);
    if (
      streaming &&
      res.headers.get("Content-Type")?.includes("text/event-stream")
    ) {
      try {
        return await consumeAsk(res, run, status);
      } catch (error) {
        if (abort.signal.aborted) throw abort.signal.reason;
        if (
          error instanceof IncompleteRun ||
          error instanceof TypeError ||
          error instanceof SyntaxError
        ) {
          const snapshot: Turn[] = await request("load", {}, abort);
          const saved = snapshot.find((t) => t.id === extra.id);
          if (saved) return saved;
          throw new IncompleteRun();
        }
        throw error;
      }
    }
    return res.json();
  }
  async function run(fn: () => Promise<void>) {
    if (pending) return;
    busy(true);
    note("");
    try {
      await fn();
    } catch (e) {
      note(
        e.name === "AbortError"
          ? "Stopped. Check history for any completed reply."
          : e.message || "Please try again.",
      );
    } finally {
      busy(false);
      waiting("");
      status("");
    }
  }
  function reset() {
    start(crypto.randomUUID());
    set([]);
    list(null);
    type("");
    target("");
    focusTurn("");
    note("");
  }
  function send(value: string) {
    if (!value.trim() || pending) return;
    void run(async () => {
      const id = crypto.randomUUID();
      waiting(value);
      showOptions(false);
      type("");
      try {
        const data = await request("send", {
          id,
          fresh: !turns.length,
          question: value.trim(),
          deep,
          turn:
            Number(turn) ||
            Number(value.match(/(?:turn|question|q)\s*(\d+)/i)?.[1]),
          replyTo,
          clock:
            new Date().toLocaleString("en-GB") +
            " " +
            Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        set((prev) => [
          ...prev,
          { ...data, id, at: Date.now(), question: value },
        ]);
        target("");
        focusTurn("");
      } catch (error) {
        type(value);
        throw error;
      }
    });
  }
  function rate(t: Turn, r: string) {
    void run(async () => {
      let rating = t.rating === r ? null : r;
      await request("rate", { id: t.id, rating });
      set((old) => old.map((x) => (x.id === t.id ? { ...x, rating } : x)));
    });
  }
  function reviewDraft(t: Turn) {
    if (
      surface !== "invite" ||
      !t.inviteApproval ||
      import.meta.env.VITE_ASK_STREAM === "0"
    )
      return apply(t);
    void run(async () => {
      const preview = await request("preview_invite", { id: t.id });
      if (controller.current?.signal.aborted) return;
      if (preview.unsupported) {
        note("Use the invitation form to enter the details manually.");
        return;
      }
      const interrupt = preview.outcome.interrupts[0];
      const { draft, panel } = interrupt.metadata;
      if (JSON.stringify(draft) !== JSON.stringify(t.draft))
        throw Error("Draft changed. Reopen history and preview again.");
      const accepted = confirm(
        [
          "Apply this invitation draft?",
          "Candidate Â· " + (draft.name || "Unchanged"),
          "Email Â· " + (draft.email || "Unchanged"),
          "Role Â· " + (draft.title || "Unchanged"),
          "Panel Â· " + (panel.join(", ") || "Unchanged"),
          "Time Â· " +
            (draft.slot
              ? draft.slot.replace("T", " ") +
                " " +
                Intl.DateTimeFormat().resolvedOptions().timeZone
              : "Unchanged"),
          interrupt.message,
        ].join("\n"),
      );
      const result = await request("resume_invite", {
        id: t.id,
        resume: [
          {
            interruptId: interrupt.id,
            status: accepted ? "resolved" : "cancelled",
          },
        ],
      });
      if (!accepted || controller.current?.signal.aborted) return;
      if (
        result.outcome?.type !== "success" ||
        !result.result?.receipt ||
        result.result.replay ||
        JSON.stringify(result.result.draft) !== JSON.stringify(draft)
      )
        throw Error("Preview the draft again before applying it.");
      apply({ ...t, draft });
    });
  }
  function apply(t: Turn) {
    if (surface === "learner") {
      sessionStorage.setItem(
        "pc.lesson",
        JSON.stringify({ ...t.draft, owner, day: 0, goal: t.draft.days[0] }),
      );
      location.assign("/learn?lesson");
      return;
    }
    const received = !window.dispatchEvent(
      new CustomEvent("pc-ask-draft", {
        cancelable: true,
        detail: {
          surface,
          draft:
            surface === "invite" ? { ...t.draft, sourceId: t.id } : t.draft,
        },
      }),
    );
    if (received) close();
    else note("Open the editor to apply this draft.");
  }
  const last = turns[turns.length - 1];
  return (
    <>
      <button
        className="pcAskLaunch"
        ref={launch}
        type="button"
        aria-label="Ask AI"
        title="Ask AI"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Sparkles size={15} />
        <span>Ask AI</span>
      </button>
      {open &&
        createPortal(
          <Panel
            className="pcAsk"
            aria-label="Ask AI"
            ref={(el) => {
              panel.current = el;
            }}
            onCancel={close}
            onClick={(e) => {
              if (
                e.target === e.currentTarget &&
                e.clientX < e.currentTarget.getBoundingClientRect().left
              )
                close();
            }}
          >
            <div className="aiBar">
              <Sparkles />
              <b>Ask AI</b>
              <small>{surface === "guide" ? "Guest" : surface}</small>
              {!!turns.length && <Usage all turns={turns} />}
              <button
                title="New chat"
                aria-label="New chat"
                disabled={pending}
                onClick={reset}
              >
                <Plus />
              </button>
              <button
                title="Chat history"
                aria-label="Chat history"
                disabled={pending}
                onClick={() =>
                  history
                    ? list(null)
                    : run(async () => list(await request("history")))
                }
              >
                <History />
              </button>
              <button onClick={close} aria-label="Close">
                <X />
              </button>
            </div>
            <div className="aiFeed" ref={feed}>
              {history ? (
                <>
                  <b>Chat history</b>
                  {!history.length && <p>No saved conversations here yet.</p>}
                  {history.map((h) => (
                    <div className="aiRow" key={h.id}>
                      <button
                        disabled={pending}
                        onClick={() =>
                          run(async () => {
                            const data = await request("load", {
                              thread: h.id,
                            });
                            reset();
                            start(h.id);
                            set(data);
                          })
                        }
                      >
                        {h.title} Â·{" "}
                        {new Date(h.updated).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </button>
                      <button
                        aria-label="Delete conversation"
                        disabled={pending}
                        onClick={() => {
                          if (confirm("Delete this conversation?"))
                            run(async () => {
                              await request("delete", { thread: h.id });
                              if (thread === h.id) reset();
                              list(history.filter((x) => x.id !== h.id));
                            });
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => list(null)}>Back to chat</button>
                </>
              ) : (
                <>
                  {plan && !last && (
                    <details>
                      <summary>Saved plan Â· {plan.skill}</summary>
                      {plan.days.map((goal: string, i: number) => (
                        <button
                          key={i}
                          onClick={() => {
                            sessionStorage.setItem(
                              "pc.lesson",
                              JSON.stringify({ ...plan, owner, goal, day: i }),
                            );
                            location.assign("/learn?lesson");
                          }}
                        >
                          Day {i + 1} Â· {goal}
                        </button>
                      ))}
                    </details>
                  )}
                  {!last && !pending && (
                    <div className="aiExamples">
                      <b>What would you like to do?</b>
                      {prompts[surface].map((p) => (
                        <button key={p} onClick={() => send(p)}>
                          â†— {p}
                        </button>
                      ))}
                      <small>
                        {surface === "lobby" || surface === "report"
                          ? "History expires after 24 hours of inactivity."
                          : "History expires after 30 days of inactivity when signed in, 24 hours as a guest."}{" "}
                        Avoid secrets and private contact details.
                      </small>
                    </div>
                  )}
                  {turns.map((t) => (
                    <article key={t.id}>
                      <div className="aiQ">{t.question}</div>
                      <details>
                        <summary>
                          Activity Â· {t.activity.length} steps <ChevronDown />
                        </summary>
                        {t.activity.map((a) => (
                          <small key={a}>âœ“ {a}</small>
                        ))}
                      </details>
                      {!(surface === "learner" && t.draft?.days) && (
                        <p>{t.answer}</p>
                      )}
                      {Boolean(t.evidence?.length) && (
                        <details>
                          <summary>
                            <BookOpen /> Checked {t.evidence.length}{" "}
                            {t.evidence.length === 1 ? "answer" : "answers"} Â·
                            Open evidence
                          </summary>
                          {t.evidence?.map((e) => (
                            <div key={e.turn}>
                              <button
                                onClick={() => {
                                  focusTurn(String(e.turn));
                                  input.current?.focus();
                                }}
                              >
                                Use Q{e.turn}
                              </button>{" "}
                              {e.question}
                              <p>{e.answer}</p>
                              {e.feedback && <p>Feedback Â· {e.feedback}</p>}
                            </div>
                          ))}
                        </details>
                      )}
                      {t.periods?.map(({ current, previous }) => (
                        <details key={current.days}>
                          <summary>{current.days}-day comparison</summary>
                          {[current, previous].map((period, i) => (
                            <p key={i}>
                              {i ? "Previous" : "Current"} Â· {period.metered}/
                              {period.completed} completed sessions metered Â·{" "}
                              {period.metered
                                ? "â‚¹" + period.estimatedINR.toFixed(3)
                                : "Cost unavailable"}
                            </p>
                          ))}
                        </details>
                      ))}
                      {t.leaders?.map((l) => (
                        <details key={l.metric}>
                          <summary>
                            {l.metric} Â· {l.eligible} eligible
                          </summary>
                          {l.top.map((row, i) => (
                            <div key={i}>
                              {i + 1}. {row.name} Â· {row.value}
                            </div>
                          ))}
                        </details>
                      ))}
                      {t.links.map((l) => (
                        <a
                          key={l.url}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {l.label} â†—{" "}
                          {l.domain && (
                            <small>
                              {l.domain} Â· Retrieved {l.retrieved}
                            </small>
                          )}
                        </a>
                      ))}
                      {t.draft && (
                        <div className="aiDraft">
                          <b>
                            {surface === "learner" ? t.draft.skill : "Draft"}
                          </b>
                          {Object.entries(t.draft)
                            .filter(
                              ([k, v]) =>
                                !(surface === "learner" && k === "skill") &&
                                k !== "roleId" &&
                                k !== "selected" &&
                                v,
                            )
                            .map(([k, v]) => (
                              <div key={k}>
                                {k === "days" ? (
                                  <>
                                    <p>Day 1 Â· {v[0]}</p>
                                    <details>
                                      <summary>
                                        View all 7 days <ChevronDown />
                                      </summary>
                                      <ol>
                                        {v.map((d: string, i: number) => (
                                          <li key={i}>{d}</li>
                                        ))}
                                      </ol>
                                    </details>
                                  </>
                                ) : (
                                  <>
                                    {(
                                      {
                                        lang: "Language",
                                        role: "Role",
                                        title: "Title",
                                        name: "Name",
                                        skills: "Skills",
                                        skill: "Skill",
                                        weights: "Weights",
                                        jd: "Job description",
                                        panel: "Panel",
                                        email: "Email",
                                        slot: "Time",
                                      } as Record<string, string>
                                    )[k] || k}{" "}
                                    Â·{" "}
                                    {Array.isArray(v)
                                      ? v
                                          .map((x) =>
                                            typeof x === "object"
                                              ? x.role + " Â· " + x.skills
                                              : x,
                                          )
                                          .join(" Â· ")
                                      : String(v)}
                                  </>
                                )}
                              </div>
                            ))}
                          {surface === "learner" && (
                            <button
                              disabled={pending}
                              onClick={() =>
                                run(async () => {
                                  if (
                                    plan &&
                                    !confirm("Replace your saved plan?")
                                  )
                                    return;
                                  savePlan(
                                    await request("save_plan", { id: t.id }),
                                  );
                                  note("Saved. Open New chat to choose a day.");
                                })
                              }
                            >
                              Save plan
                            </button>
                          )}{" "}
                          <button
                            disabled={pending}
                            onClick={() => reviewDraft(t)}
                          >
                            {surface === "learner"
                              ? "Start Day 1"
                              : t.inviteApproval &&
                                  import.meta.env.VITE_ASK_STREAM !== "0"
                                ? "Review invitation draft"
                                : "Apply to form for review"}
                          </button>
                        </div>
                      )}
                      <div className="aiRow">
                        <Usage turns={[t]} />
                        <button
                          title="Copy"
                          aria-label="Copy"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(
                                t.draft?.days
                                  ? t.draft.days
                                      .map(
                                        (day: string, i: number) =>
                                          `Day ${i + 1} Â· ${day}`,
                                      )
                                      .join("\n")
                                  : t.answer,
                              )
                              .then(
                                () => note("Copied"),
                                () => note("Copy unavailable"),
                              )
                          }
                        >
                          <Copy />
                        </button>
                        <button
                          disabled={pending}
                          aria-label="Helpful"
                          aria-pressed={t.rating === "helpful"}
                          onClick={() => rate(t, "helpful")}
                        >
                          <ThumbsUp />
                        </button>
                        <button
                          disabled={pending}
                          aria-label="Not helpful"
                          aria-pressed={!!t.rating && t.rating !== "helpful"}
                          onClick={() =>
                            rate(
                              t,
                              t.rating && t.rating !== "helpful"
                                ? t.rating
                                : "other",
                            )
                          }
                        >
                          <ThumbsDown />
                        </button>
                        <button
                          aria-label="Reply"
                          onClick={() => {
                            target(t.id);
                            input.current?.focus();
                          }}
                        >
                          <Reply />
                        </button>
                        <time>
                          {new Date(t.at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      {t.rating === "other" &&
                        ["accuracy", "language", "relevance"].map((r) => (
                          <button key={r} onClick={() => rate(t, r)}>
                            {r}
                          </button>
                        ))}
                    </article>
                  ))}
                  {question && (
                    <>
                      <div className="aiQ">{question}</div>
                      <small role="status">
                        {progress || "Checking contextâ€¦"}
                      </small>
                    </>
                  )}
                  {!pending &&
                    last &&
                    Array.from(
                      new Set(
                        last.followups.length
                          ? last.followups
                          : prompts[surface]
                              .filter((q) => q !== last.question)
                              .slice(0, 2),
                      ),
                    )
                      .filter(
                        (p) =>
                          p.trim() &&
                          p.toLowerCase() !== last.question.toLowerCase(),
                      )
                      .slice(0, 2)
                      .map((p, i) => (
                        <button
                          key={i}
                          className="aiChip"
                          onClick={() => send(p)}
                        >
                          â†— {p}
                        </button>
                      ))}
                </>
              )}
            </div>
            <div className="aiBottom" hidden={!!history && !message}>
              <small role="status">{message}</small>
              {!history && (
                <>
                  {replyTo && (
                    <button onClick={() => target("")}>
                      Replying to answer{" "}
                      {turns.findIndex((t) => t.id === replyTo) + 1} Ã—
                    </button>
                  )}
                  {turn && (
                    <button onClick={() => focusTurn("")}>
                      Using Q{turn} Ã—
                    </button>
                  )}
                  <textarea
                    ref={input}
                    maxLength={1600}
                    disabled={pending}
                    rows={1}
                    value={text}
                    placeholder={hints[surface]}
                    aria-label="Ask a question"
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send(text);
                      }
                    }}
                  />
                  <div className="aiRow">
                    <button
                      aria-expanded={options}
                      onClick={() => showOptions(!options)}
                    >
                      <SlidersHorizontal />
                      Options
                    </button>
                    {options && (
                      <div className="aiOptions">
                        <button
                          aria-pressed={deep}
                          onClick={() => detail(!deep)}
                        >
                          Detailed Â· {deep ? "On" : "Off"}
                        </button>
                        {["review", "report", "learner"].includes(surface) && (
                          <label>
                            Use question{" "}
                            <input
                              aria-label="Turn number"
                              type="number"
                              min="1"
                              placeholder="Q#"
                              value={turn}
                              onChange={(e) =>
                                focusTurn(
                                  /^\d{1,3}$/.test(e.target.value)
                                    ? e.target.value
                                    : "",
                                )
                              }
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {pending ? (
                      <button onClick={() => controller.current?.abort()}>
                        Stop
                      </button>
                    ) : (
                      <button
                        className="aiSend"
                        disabled={!text.trim()}
                        onClick={() => send(text)}
                        aria-label="Send"
                      >
                        <ArrowUp />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            <small className="aiCaution">
              AI can make mistakes. Check important details.
            </small>
          </Panel>,
          document.body,
        )}
    </>
  );
}
export default function AskAI(props: Props) {
  return (
    <AskChat
      key={[props.surface, props.record, props.owner, props.token].join(":")}
      {...props}
    />
  );
}
