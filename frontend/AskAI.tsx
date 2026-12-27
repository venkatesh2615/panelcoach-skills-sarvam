import { useState, useEffect, useRef } from "react";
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
  home: "Ask about the three coaching modes…",
  guide: "Ask how to get started…",
  document: "Ask about notes, PDFs or page references…",
  video: "Ask about lectures, captions or timestamps…",
  tour: "Ask about the walkthrough…",
  practice: "Ask about roles or interview panels…",
  learner: "Ask about skills, resources or practice…",
  lobby: "Ask about joining or device setup…",
  report: "Ask about an answer or skill gap…",
  review: "Ask about this interview…",
  invite: "Describe the interview you want to draft…",
  panels: "Ask about roles or scoring weights…",
  personas: "Describe an interviewer…",
  audit: "Ask about audits, costs or sessions…",
  cohort: "Ask about progress or practice trends…",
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
  links: { label: string; url: string }[];
  activity: string[];
  followups: string[];
  metrics: Record<string, any>;
  rating?: string;
  draft?: Record<string, any>;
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
  const known = turns.filter((t) => Number.isFinite(t.metrics.inr));
  const partial =
    known.length < turns.length || turns.some((t) => t.metrics.partial);
  const cost = known.length
    ? "₹" + sum("inr").toFixed(3) + (partial ? "+" : "")
    : "—";
  return {
    cost,
    partial,
    rows: [
      ["Replies", turns.length],
      ["Input", sum("input")],
      ["Output", sum("output")],
      [
        "Cache read",
        turns.every((t) => t.metrics.cached != null) ? sum("cached") : "—",
      ],
      ["Total tokens", sum("input") + sum("output")],
      ["Elapsed", (sum("ms") / 1000).toFixed(1) + " s"],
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
        aria-expanded={show}
        aria-label={all ? "Chat usage" : "Reply usage"}
        onBlur={() => toggle(false)}
        onClick={() => toggle(!show)}
      >
        <Gauge />
        {all ? "Chat " : ""}
        {u.cost}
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
function AskChat({ surface, record = "", token = "", owner = "" }: Props) {
  const { lang } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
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
    dialog.current?.close();
    setOpen(false);
    launch.current?.focus();
  };
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (open && surface === "learner")
      request("plan")
        .then(savePlan)
        .catch(() => {});
  }, [open]);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    if (!window.matchMedia("(pointer:coarse)").matches)
      input.current?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  useEffect(() => {
    if (feed.current)
      feed.current.scrollTop = history ? 0 : feed.current.scrollHeight;
  }, [turns.length, question, open, thread, history]);
  async function request(op: string, extra = {}) {
    let device = sessionStorage.getItem("pc.ask.device");
    if (!device) {
      device = crypto.randomUUID();
      sessionStorage.setItem("pc.ask.device", device);
    }
    const probe = { surface, probe: true, selected: "" };
    window.dispatchEvent(new CustomEvent("pc-ask-draft", { detail: probe }));
    controller.current = new AbortController();
    const res = await fetch(base + "/api/ask", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      signal: controller.current.signal,
      body: JSON.stringify({
        op,
        thread,
        device,
        surface,
        record,
        owner,
        lang,
        selected: probe.selected,
        ...extra,
      }),
    });
    if (!res.ok)
      throw Error((await res.text()).slice(0, 180) || "Request failed");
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
          <dialog
            className="pcAsk"
            aria-label="Ask AI"
            ref={dialog}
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
                        {h.title} ·{" "}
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
                      <summary>Saved plan · {plan.skill}</summary>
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
                          Day {i + 1} · {goal}
                        </button>
                      ))}
                    </details>
                  )}
                  {!last && !pending && (
                    <div className="aiExamples">
                      <b>What would you like to do?</b>
                      {prompts[surface].map((p) => (
                        <button key={p} onClick={() => send(p)}>
                          ↗ {p}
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
                          Activity · {t.activity.length} steps <ChevronDown />
                        </summary>
                        {t.activity.map((a) => (
                          <small key={a}>✓ {a}</small>
                        ))}
                      </details>
                      <p>{t.answer}</p>
                      {Boolean(t.evidence?.length) && (
                        <details>
                          <summary>
                            Interview excerpts ({t.evidence?.length})
                          </summary>
                          {t.evidence?.map((e) => (
                            <div key={e.turn}>
                              <strong>Turn {e.turn}</strong> {e.question}
                              <p>{e.answer}</p>
                              {e.feedback && <p>Feedback · {e.feedback}</p>}
                            </div>
                          ))}
                        </details>
                      )}
                      {t.periods?.map(({ current, previous }) => (
                        <details key={current.days}>
                          <summary>{current.days}-day comparison</summary>
                          {[current, previous].map((period, i) => (
                            <p key={i}>
                              {i ? "Previous" : "Current"} · {period.metered}/
                              {period.completed} completed sessions metered ·{" "}
                              {period.metered
                                ? "₹" + period.estimatedINR.toFixed(3)
                                : "Cost unavailable"}
                            </p>
                          ))}
                        </details>
                      ))}
                      {t.leaders?.map((l) => (
                        <details key={l.metric}>
                          <summary>
                            {l.metric} · {l.eligible} eligible
                          </summary>
                          {l.top.map((row, i) => (
                            <div key={i}>
                              {i + 1}. {row.name} · {row.value}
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
                          {l.label} ↗
                        </a>
                      ))}
                      {t.draft && (
                        <div className="aiDraft">
                          <b>Draft</b>
                          {Object.entries(t.draft)
                            .filter(
                              ([k, v]) =>
                                k !== "roleId" && k !== "selected" && v,
                            )
                            .map(([k, v]) => (
                              <div key={k}>
                                {k === "days" ? (
                                  <ol>
                                    {v.map((d: string, i: number) => (
                                      <li key={i}>{d}</li>
                                    ))}
                                  </ol>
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
                                    ·{" "}
                                    {Array.isArray(v)
                                      ? v
                                          .map((x) =>
                                            typeof x === "object"
                                              ? x.role + " · " + x.skills
                                              : x,
                                          )
                                          .join(" · ")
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
                          <button onClick={() => apply(t)}>
                            {surface === "learner"
                              ? "Open plan in Skill Studio"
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
                            navigator.clipboard.writeText(t.answer).then(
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
                      <small role="status">Checking context…</small>
                    </>
                  )}
                  {!pending &&
                    last &&
                    (last.followups.length
                      ? last.followups
                      : prompts[surface]
                          .filter((q) => q !== last.question)
                          .slice(0, 2)
                    ).map((p, i) => (
                      <button
                        key={i}
                        className="aiChip"
                        onClick={() => send(p)}
                      >
                        ↗ {p}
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
                      {turns.findIndex((t) => t.id === replyTo) + 1} ×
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
                    <button aria-pressed={deep} onClick={() => detail(!deep)}>
                      Detailed · {deep ? "On" : "Off"}
                    </button>
                    {["review", "report", "learner"].includes(surface) && (
                      <input
                        aria-label="Turn number"
                        type="number"
                        min="1"
                        placeholder="Turn"
                        value={turn}
                        onChange={(e) => focusTurn(e.target.value)}
                      />
                    )}
                    {!!turns.length && <Usage all turns={turns} />}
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
          </dialog>,
          document.body,
        )}
    </>
  );
}
export default function AskAI(props: Props) {
  return (
    <AskChat
      key={[props.surface, props.record, props.owner].join(":")}
      {...props}
    />
  );
}
