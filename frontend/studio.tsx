import { languageLabel } from "./languageLabels";
import { voices } from "../worker/catalog.js";
import { studyLanguages } from "../worker/languages.js";
import { LiveTutor } from "./LiveTutor";
import { TeachingDiagrams } from "./TeachingDiagrams";
import { QuizCard, type QuizPayload } from "./QuizCard";
import { MermaidDiagram, type DiagramPayload } from "./MermaidDiagram";
import { RunReceipt, type ReceiptEntry } from "./RunReceipt";
import { ProgressCardButton } from "./ProgressCard";
import { getGuestSource, type SourcePacket } from "./sourceStore";
import { SAMPLE_DOC_SOURCES, SAMPLE_VIDEO_SOURCES } from "./sampleSources";
import { detectCoachCommand, isSilentAudio } from "./sourceCommands";
import "./source-coach.css";
import { useState, useRef, useEffect } from "react";
import { api, Brand } from "./shared";
import { useI18n } from "./i18n/I18nProvider";
import { LanguagePicker } from "./i18n/LanguagePicker";
import {
  Mic,
  Plus,
  ArrowUp,
  Square,
  NotebookPen,
  ArrowRight,
  GraduationCap,
} from "lucide-react";
import "./studio.css";
import { practiceCriteria as criteria, PracticeComparison, comparable } from "./PracticeComparison";
import { lessonRefs } from "../worker/tutor-context.js";

function prepareSource(source: SourcePacket, stored = false) {
  return { ...source, chunks: lessonRefs(source.chunks, source.meta?.ingestMethod),
    ...(stored ? {storedId: source.id, version: source.updatedAt} : {}) };
}
import { QueryLab } from "./QueryLab";
import {
  AudioLines,
  SlidersHorizontal,
  Database,
  X,
  RotateCcw,
  Lightbulb,
} from "lucide-react";

const key = "pc.study.v1",
  demo = "SQL · Deduplication";

const languages: Record<string, string> = Object.fromEntries(
  Object.keys(voices).map((code) => [
    code,
    (studyLanguages as Record<string, string>)[code] || code,
  ]),
);
const read = () => JSON.parse(localStorage.getItem(key) || "[]");
export function StudyLink({ r, v = r.priorities?.[0], day = -1 }) {
  const item = {
    interview: location.pathname.split("/")[2],
    turn: v?.turn || undefined,
    skill: v?.skill || "Interview communication",
    goal: day < 0 ? v?.study : r.drills[day],
    days: r.drills,
    links: v?.resources || [],
    day,
  };
  return (
    <button
      className="primary"
      onClick={() => {
        sessionStorage.setItem("pc.lesson", JSON.stringify(item));
        location.assign("/learn?lesson");
      }}
    >
      {day < 0 ? "Learn with AI tutor" : "Start day " + (day + 1)}{" "}
      <ArrowRight size={16} />
    </button>
  );
}
export function StudioStats() {
  const [stats, set] = useState(null);
  useEffect(() => {
    api("admin/studio")
      .then(set)
      .catch(() => set(false));
  }, []);
  return (
    <details style={{ marginBlock: 14 }}>
      <summary>Skill tutor activity · Today (UTC)</summary>
      {stats === false ? (
        "Activity unavailable"
      ) : stats ? (
        <p>
          {["review", "hint", "retry", "dictation", "dictate", "scenario", "read"]
            .map(
              (name, i) =>
                [
                  "First attempts",
                  "Tutor replies",
                  "Reassessments",
                  "Saaras clips",
                  "Dictate clean",
                  "Scenarios",
                  "Read aloud",
                ][i] +
                " " +
                (stats.find((s) => s.metric === "studio:" + name)?.count || 0),
            )
            .join(" · ")}
        </p>
      ) : (
        "Loading…"
      )}
    </details>
  );
}
export default function Studio() {
  const { lang: uiLang, setLang: setUiLang, t } = useI18n();
  const [plan, start] = useState(
    () =>
      ((location.search.includes("lesson") || location.search.includes("source")) &&
        JSON.parse(sessionStorage.getItem("pc.lesson") || "null")) || {
        skill: "",
        day: -1,
      },
  );
  const [account, identify] = useState<any>(),
    [preferences, prefs] = useState<any>({});
  const [history, save] = useState([]),
    [reports, reportsSet] = useState<any[]>([]),
    [keep, remember] = useState(false),
    [activeSource, setActiveSource] = useState<SourcePacket | null>(null),
    [original, setOriginal] = useState<{ref:string;question:string;answer:string;truncated?:boolean}>(),
    [sourceOpen, setSourceOpen] = useState(false),
    [sourceFilter, setSourceFilter] = useState(""),
    [highlightedQuote, setHighlightedQuote] = useState<{ ref: string; quote: string } | null>(null),
    [videoSeek, setVideoSeek] = useState(0),
    [receipt, setReceipt] = useState<ReceiptEntry[]>([]),
    [aguiCards, setAguiCards] = useState<Array<{ id: string; step: number; type: "quiz" | "diagram"; payload: QuizPayload | DiagramPayload }>>([]),
    [voiceLog, setVoiceLog] = useState<any[]>([]);
  const [lang, language] = useState(() => (languages[uiLang] ? uiLang : "en-IN")),
    [answer, write] = useState(""),
    [attempts, set] = useState([]),
    [hints, teach] = useState([]),
    [busy, wait] = useState(""),
    [error, warn] = useState(""),
    [mic, record] = useState(false),
    [playing, play] = useState(false);
  const evidenceReturn = useRef<HTMLElement>();
  const originalRef = useRef<HTMLDetailsElement>();
  const lessonId = useRef(0);
  const gradeSource = useRef<any>();
  useEffect(() => {
    if (!sourceOpen) {
      evidenceReturn.current?.focus();
      evidenceReturn.current = undefined;
      return;
    }
    evidenceReturn.current = document.activeElement as HTMLElement;
    if (matchMedia("(max-width:1023px)").matches) document.querySelector<HTMLButtonElement>(".coachLeftHead button")?.focus();
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setSourceOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sourceOpen]);
  const recorder = useRef<MediaRecorder>(),
    audio = useRef<HTMLAudioElement>(),
    timer = useRef<number>();
  function stop() {
    audio.current?.pause();
    play(false);
  }
  useEffect(
    () => () => {
      audio.current?.pause();
      clearTimeout(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  const { skill, goal, days, day } = plan,
    n = attempts.length,
    latest = attempts[n - 1],
    done = n === 2;
  const scenario =
    skill === demo
      ? [
          "Orders arrive twice. How would you keep the newest row for each order ID?",
          "Customers have multiple addresses. How would you select one latest address per customer?",
        ]
      : [
          "Show how you would apply " + skill + " to a concrete project.",
          "Apply " +
            skill +
            " to a different example where a first solution failed.",
        ];
  const [voice, mode] = useState(false),
    [custom, ask] = useState("");
  const turn = useRef(0),
    spoken = useRef<any>();
  const question =
    custom ||
    scenario[Math.min(n, 1)] + (goal ? " • " + goal.slice(0, 800) : "");
  const locked = !!busy || mic || playing;
  useEffect(() => {
    if (languages[uiLang]) language(uiLang);
  }, [uiLang]);
  useEffect(() => {
    const srcId = new URLSearchParams(location.search).get("source") || plan.sourceId;
    if (srcId) {
      const sample = [...SAMPLE_DOC_SOURCES, ...SAMPLE_VIDEO_SOURCES].find((s) => s.id === srcId);
      const local = getGuestSource(srcId) || sample;
      if (local) {
        setActiveSource(prepareSource(local));
        setSourceOpen(false);
        start((prev: any) =>
          prev?.skill && prev.sourceId === local.id
            ? prev
            : {
                day:-1,
                skill: local.title,
                goal: `Explain key ideas from ${local.title} using exact citations (${local.kind === "video" ? "timestamps" : "pages"}).`,
                sourceId: local.id,
                sourceKind: local.kind,
              },
        );
      } else {
        api("sources/" + encodeURIComponent(srcId), undefined, "")
          .then((row: SourcePacket) => {
            if (row?.chunks?.length) {
              setActiveSource(prepareSource(row, true));
              setSourceOpen(false);
              start((prev: any) =>
                prev?.skill && prev.sourceId === row.id
                  ? prev
                  : {
                      day:-1,
                      skill: row.title,
                      goal: `Explain key ideas from ${row.title} using exact citations (${row.kind === "video" ? "timestamps" : "pages"}).`,
                      sourceId: row.id,
                      sourceKind: row.kind,
                    },
              );
            }
          })
          .catch(() => warn("Could not load this source. Reopen it from your dashboard."));
      }
    }
    api("learner/me", undefined, "")
      .then(async (p) => {
        if (plan.owner && plan.owner !== p?.id) {
          sessionStorage.removeItem("pc.lesson");
          location.replace("/learn");
          return;
        }
        if (!p) {
          identify(null);
          save(read());
          return;
        }
        const data = await api("learner/dashboard", undefined, "");
        if (data.profile.id !== p.id) throw Error();
        identify(p);
        save(data.history);
        reportsSet(data.interviews || []);
        remember(true);
        let pref: Record<string, any> = {};
        try {
          pref = JSON.parse(p.preferences || "{}");
        } catch {}
        prefs(pref);
        if (languages[pref.lang]) language(pref.lang);
        const found = data.history.find((h) => h.id === plan.id);
        if (found?.next && found.scores.length === 1 && !found.imported) {
          saved.current = found.date;
          set([
            {
              lesson: found.lesson,
              question: scenario[0],
              score: found.scores[0],
              answer: "Resumed exercise · original draft stays private",
              example: found.next,
              evidence: [],
            },
          ]);
        }
      })
      .catch(() => {
        if (plan.owner) {
          sessionStorage.removeItem("pc.lesson");
          location.replace("/learner");
          return;
        }
        identify(null);
        warn("Account unavailable. Your progress will not sync.");
      });
  }, []);
  function reset(item) {
    lessonId.current++;
    gradeSource.current = undefined;
    setOriginal(undefined);
    setReceipt([]);
    setVoiceLog([]);
    setAguiCards([]);
    setSourceFilter("");
    setHighlightedQuote(null);
    if (activeSource && item.sourceId !== activeSource.id) {
      setSourceOpen(false);
      setActiveSource(null);
      window.history.replaceState(null, "", "/learn");
    }
    setLive(false);
    mode(false);
    ask("");
    turn.current++;
    stop();
    note("");
    start({ ...item });
    chooseSource(item.interview || "");
    write("");
    set([]);
    teach([]);
    warn("");
    dialog.current?.close();
  }
  async function call(body, label, ok) {
    stop();
    const currentLesson = lessonId.current;
    wait(label);
    warn("");
    try {
      if (["hint", "scenario", "review", "retry", "quiz", "diagram"].includes(body.action)) {
        const grading = ["review","retry"].includes(body.action);
        body.interview = activeSource ? undefined : plan.interview;
        if (!grading) {
          body.turn = plan.turn;
          body.goal = goal?.slice(0,800);
          if (latest) body.previousAttempt = {answer: latest.answer, lesson: latest.lesson, example: latest.example, evidence: latest.evidence};
          body.difficulty = difficulty;
          body.allowHints = allowHints;
          body.dialogue = hints.slice(-6).map(({ask,lesson}) => ({ask,lesson}));
        }
        if (activeSource?.chunks?.length) {
          let selectedChunks = activeSource.chunks.slice(0, 8);
          if (activeSource.chunks.length > 8 && !(grading && gradeSource.current)) {
            try {
              const queryText = String(grading ? body.question : body.answer || skill || "").slice(0, 400);
              if (queryText.trim().length >= 2) {
                const ret = await api("sources/retrieve", {
                  sourceId: activeSource.id,
                  chunks: activeSource.chunks.slice(0, 64),
                  query: queryText,
                }, "");
                if (Array.isArray(ret?.hits) && ret.hits.length > 0) {
                  const refs = new Set(ret.hits.map((h: any) => h.ref));
                  const topHits = activeSource.chunks.filter((c) => refs.has(c.ref));
                  const pad = activeSource.chunks.filter((c) => !refs.has(c.ref)).slice(0, Math.max(0, 8 - topHits.length));
                  selectedChunks = [...topHits, ...pad].slice(0, 8);
                }
              }
            } catch {}
          }
          if (!grading) {
            selectedChunks = focusChunks(String(body.answer || ""), selectedChunks).slice(0,8);
          } else {
            const requested = activeSource.chunks.filter(c => body.question.includes("[" + c.ref + "]"));
            selectedChunks = [...new Set([...requested, ...selectedChunks])].slice(0,8);
          }
          body.sourcePacket = (grading && gradeSource.current) || {
            storedId: activeSource.storedId, version: activeSource.version,
            kind: activeSource.kind,
            title: activeSource.title,
            chunks: selectedChunks,
          };
          if (grading) gradeSource.current = body.sourcePacket;
        }
        while (body.dialogue?.length && JSON.stringify(body).length > 29000) body.dialogue.shift();
        if (JSON.stringify(body).length > 31000)
          throw Error("Conversation limit reached. Start a new drill.");
      }
      if (["scenario","hint"].includes(body.action) && preferences.memory) {
        const previous = history.find((h) => h.skill === skill);
        body.studyContext = {
          role: preferences.role,
          feedback: previous?.lesson,
        };
      }
      const t0 = performance.now();
      const isForm = body instanceof FormData;
      const stepName = isForm
        ? body.get("mode") === "dictate"
          ? "dictate"
          : "transcribe"
        : String(body.action || "studio");
      const modelName = isForm
        ? body.get("mode") === "dictate"
          ? "dictate-v1"
          : "saaras:v4"
        : body.action === "read"
          ? "bulbul:v4-flash"
          : "sarvam-105b";
      const epName = isForm
        ? body.get("mode") === "dictate"
          ? "/v2/dictate"
          : "/speech-to-text"
        : body.action === "read"
          ? "/text-to-speech"
          : "/v1/chat/completions";
      let result;
      try {
        result = await api(
          "studio",
          body,
          !isForm && body.interview ? sessionStorage.getItem(body.interview) || "" : "",
        );
        if (currentLesson !== lessonId.current) return;
        setReceipt((prev) => [
          ...prev.slice(-29),
          {
            at: new Date().toISOString(),
            step: stepName,
            provider: "Sarvam AI",
            model: modelName,
            endpoint: epName,
            latency_ms: Math.round(performance.now() - t0),
            status: "live",
            usage: result.usage,
            lang: String((!isForm && body.lang) || lang),
          },
        ]);
      } catch (reqErr) {
        if (currentLesson !== lessonId.current) return;
        setReceipt((prev) => [
          ...prev.slice(-29),
          {
            at: new Date().toISOString(),
            step: stepName,
            provider: "Sarvam AI",
            model: modelName,
            endpoint: epName,
            latency_ms: Math.round(performance.now() - t0),
            status: "error",
            lang: String((!isForm && body.lang) || lang),
          },
        ]);
        throw reqErr;
      }
      await ok(result);
    } catch (e) {
      if (currentLesson !== lessonId.current) return;
      warn(
        /source|passage/i.test(e.message) ? "Reopen this source or choose a clearer passage." : e.message?.includes("expired")
          ? "Reopen this interview report to restore access."
          : e.message?.includes("limit")
            ? e.message
            : "Couldn’t finish that step. Your draft is here. Try again or use text.",
      );
    } finally {
      if (currentLesson === lessonId.current) wait("");
    }
  }
  function review(useOriginal = false) {
    const prompt = useOriginal ? original.question : question;
    const draft = useOriginal ? original.answer : answer;
    const action = n ? "retry" : "review";
    call(
      { action, question: prompt, answer: draft, lang, skill },
      "Checking your evidence…",
      async (result) => {
        const next = [...attempts, { ...result, question: prompt, answer: draft }];
        ask("");
        set(next);
        write("");

        if (keep) {
          const updated = [
            {
              ...plan,
              date: new Date().toISOString(),
              scores: next.map((a) => a.score),
            },
            ...history.slice(n && history[0]?.date === saved.current ? 1 : 0),
          ].slice(0, 100);
          const previousDate = saved.current;
          saved.current = updated[0].date;
          if (account) {
            const old = n && history.find((h) => h.date === previousDate);
            const entry = {
              ...updated[0],
              id: old?.id || crypto.randomUUID(),
              lesson: result.lesson,
              next: result.example,
            };
            try {
              await api(
                "learner/save",
                { owner: account.id, entries: [entry] },
                "",
              );
              save([entry, ...history.filter((h) => h.id !== entry.id)]);
            } catch {
              warn("Score available here only. Sign in again to restore sync.");
            }
          } else {
            localStorage.setItem(key, JSON.stringify(updated));
            save(updated);
          }
        }
      },
    );
  }
  const saved = useRef("");
  async function say(
    text: string,
    token: number,
    listen: boolean,
    follow?: string,
  ) {
    const result = await api(
      "studio",
      { action: "read", lang, answer: text.slice(0, 480) },
      "",
    );
    if (token !== turn.current || document.hidden) return;
    const player = new Audio("data:audio/wav;base64," + result.audio);
    audio.current = player;
    play(true);
    player.onended = () => {
      if (token !== turn.current) return;
      play(false);
      if (follow) {
        wait("Preparing your retry…");
        say(follow, token, true)
          .catch(() => warn("Could not play the question. Read it below."))
          .finally(() => wait(""));
      } else if (listen && !document.hidden) dictate();
    };
    player.onerror = () => {
      play(false);
      warn("Playback unavailable. Read the prompt and respond below.");
    };
    try {
      await player.play();
    } catch (e) {
      play(false);
      throw e;
    }
  }
  function coach(openVoice = false) {
    const token = ++turn.current;
    spoken.current = latest;
    call(
      {
        action: "scenario",
        skill,
        lang,
        question: latest?.question || plan.transferFrom || "First exercise",
        answer:
          [goal, latest?.lesson].filter(Boolean).join(" ").slice(0, 1700) ||
          skill,
      },
      "Building a practice scenario…",
      async (r) => {
        if (token !== turn.current) return;
        setOriginal(r.interview);
        ask(r.question);
        if (openVoice) { setLive(true); return; }
        if (!voice || document.hidden) return;
        if (latest) await say(latest.lesson, token, false, r.question);
        else await say(r.question, token, true);
      },
    );
  }
  useEffect(() => {
    if (!latest || busy || spoken.current === latest) return;
    spoken.current = latest;
    ask(done ? "" : latest.question);
    if (!done && !latest.rubricVersion) coach();
    else if (voice) {
      wait("Preparing feedback…");
      say(latest.lesson, turn.current, false, done ? undefined : latest.question)
        .catch(() => warn("Read your feedback below."))
        .finally(() => wait(""));
    }
  }, [n, busy]);
  useEffect(() => {
    function pause() {
      if (!document.hidden) return;
      turn.current++;
      stop();
      if (recorder.current?.state === "recording") recorder.current.stop();
    }
    document.addEventListener("visibilitychange", pause);
    return () => {
      turn.current++;
      document.removeEventListener("visibilitychange", pause);
    };
  }, []);
  function dictate() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      warn("Microphone unavailable. Type your response below.");
      return;
    }
    const token = turn.current;
    if (mic) {
      if (recorder.current.state === "recording") recorder.current.stop();
      return;
    }
    stop();
    wait("Waiting for microphone…");
    warn("");
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        try {
          if (token !== turn.current || document.hidden) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          const rec = new MediaRecorder(stream);
          recorder.current = rec;
          rec.ondataavailable = async (e) => {
            if (!e.data || e.data.size === 0) return;
            if (await isSilentAudio(e.data)) {
              warn("Didn’t catch speech — move closer to the mic or type below.");
              return;
            }
            const form = new FormData();
            const type = (e.data.type || "audio/webm").split(";")[0];
            const ext = type.split("/")[1] || "webm";
            form.set(
              "file",
              new Blob([e.data], { type }),
              "answer." + ext,
            );
            if (cleanDictate) {
              form.set("mode", "dictate");
              form.set("lang", lang);
              form.set("skill", skill);
            }
            call(form, cleanDictate ? "Cleaning with Dictate…" : "Transcribing…", (r) => {
              if (!r.transcript) throw Error();
              write((v) => (v + " " + r.transcript).trim().slice(0, 1800));
            });
          };
          rec.onstop = () => {
            clearTimeout(timer.current);
            stream.getTracks().forEach((t) => t.stop());
            record(false);
          };
          rec.start();
          record(true);
          timer.current = window.setTimeout(() => {
            if (rec.state === "recording") rec.stop();
          }, 25000);
        } catch (e) {
          stream.getTracks().forEach((t) => t.stop());
          throw e;
        }
      })
      .catch(() => warn("Microphone unavailable. Type your response below."))
      .finally(() => wait(""));
  }
  const finished = history.filter((h) => h.scores.length === 2);
  const dates = new Set(history.map((h) => h.date.slice(0, 10)));
  let streak = 0;
  while (
    dates.has(
      new Date(Date.now() - streak * 86400000).toISOString().slice(0, 10),
    )
  )
    streak++;
  const dialog = useRef<HTMLDialogElement>(null),
    thread = useRef<HTMLDivElement>(null);
  const [pane, open] = useState("skills"),
    [topic, type] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [answer, skill]);
  const first = useRef(null);
  useEffect(() => {
    const sourceId = new URLSearchParams(location.search).get("source") || plan.sourceId;
    if (sourceId && activeSource?.id !== sourceId) return;
    if (account === undefined || !skill || first.current === plan) return;
    first.current = plan;
    if (n) { if (!done) setLive(true); return; }
    coach(true);
  }, [account, plan, activeSource]);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [custom, n, hints, busy, voice, mic, playing]);
  useEffect(() => {
    if (!aguiCards.length) return;
    const log = thread.current;
    if (!log) return;
    const cards = log.querySelectorAll(".aguiCard");
    const current = cards[cards.length - 1];
    if (!current) return;
    // Keep the active tool in view during rendering and rotation, until the reader scrolls.
    const reveal = () => { log.scrollTop += current.getBoundingClientRect().top - log.getBoundingClientRect().top - 8; };
    const observer = new ResizeObserver(reveal);
    observer.observe(log);
    observer.observe(current);
    const release = () => observer.disconnect();
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    events.forEach(event => log.addEventListener(event, release, {passive:true}));
    return () => {
      release();
      events.forEach(event => log.removeEventListener(event, release));
    };
  }, [aguiCards.length]);
  const canSpeak = lang in languages;
  const sql = /\bsql\b|postgres|sqlite|mysql/i.test(skill);
  const ready = !!custom && !locked;
  const show = (tab) => {
    open(tab);
    dialog.current?.showModal();
  };
  function replay(text = question, listen = voice) {
    const token = ++turn.current;
    stop();
    wait("Preparing voice…");
    say(text, token, listen)
      .catch(() => warn("Playback unavailable. Continue in chat."))
      .finally(() => wait(""));
  }
  function switchMode() {
    if (voice) {
      turn.current++;
      stop();
      mode(false);
      if (recorder.current?.state === "recording") recorder.current.stop();
    } else {
      mode(true);
      if (!answer) replay(done ? latest.lesson : question, !done);
    }
  }
  function chat(message: string, clear = false, conversation = true) {
    if (!message.trim() || locked) return;
    const cmd = detectCoachCommand(message);
    if (cmd === "pause") {
      stop();
      warn("Paused. Ask or type whenever you’re ready.");
      if (clear) write("");
      return;
    }
    if (cmd === "diagram") {
      runDiagram(message);
      if (clear) write("");
      return;
    }
    if (cmd === "quiz") {
      runQuiz(message);
      if (clear) write("");
      return;
    }
    if (cmd === "source" && activeSource) {
      setSourceOpen(true);
      if (clear) write("");
      return;
    }
    const token = turn.current;
    dialog.current?.close();
    call(
      { action: "hint", skill, lang, question, answer: message, conversation },
      "Tutor is thinking…",
      async (r) => {
        teach([...hints, { ask: message, lesson: r.lesson, unverifiedSource: r.unverifiedSource, verifiedQuotes: r.verifiedQuotes, step: n }]);
        if (clear) write("");
        if (voice && token === turn.current) await say(r.lesson, token, true);
      },
    );
  }
  const [notes, note] = useState("");
  const [source, chooseSource] = useState<string>();
  const available = reports.filter((r) => r.report);
  if (!account && sessionStorage.getItem("pc.gap")) {
    const guest = JSON.parse(sessionStorage.getItem("pc.gap"));
    if (guest.interview)
      available.push({
        id: guest.interview,
        title: "Latest interview",
        report: {
          drills: guest.days,
          priorities: guest.priorities || [
            { skill: guest.skill, study: guest.goal, resources: guest.links },
          ],
        },
      });
  }
  const selected = available.find(
    (r) => r.id === (source ?? plan.interview ?? available[0]?.id),
  );
  const basePlan = { interview: selected?.id, owner: account?.id, day: -1 };
  const gaps = (selected?.report.priorities || []).map((v) => ({
    ...basePlan,
    turn: v.turn || undefined,
    skill: v.skill,
    goal: v.study,
    days: selected.report.drills,
    links: v.resources,
    title: selected.title,
  }));
  const picker = (
    <div className="picker">
      {available.length > 0 && (
        <label>
          Coach me using
          <select
            value={selected?.id || ""}
            onChange={(e) => chooseSource(e.target.value)}
          >
            {available.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}{" "}
                {r.scheduled ? new Date(r.scheduled).toLocaleDateString() : ""}
              </option>
            ))}
            <option value="">Independent practice</option>
          </select>
          {selected && (
            <small>
              The tutor uses this interview’s questions, answers and rubric for
              any skill you choose.
            </small>
          )}
        </label>
      )}
      {gaps.length > 0 && (
        <>
          <small>RECOMMENDED GAPS</small>
          <div className="gapOptions">
            {gaps.map((g, i) => (
              <button key={i} disabled={locked} onClick={() => reset(g)}>
                <b>{g.skill}</b>
                <small>
                  {g.title || "Latest interview"} · {g.goal}
                </small>
              </button>
            ))}
          </div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (topic.trim() && !locked) {
            reset({ ...basePlan, skill: topic.trim() });
            type("");
          }
        }}
      >
        <input
          aria-label="Custom skill"
          required
          maxLength={110}
          placeholder="Any skill, language or topic…"
          value={topic}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary" disabled={locked || !topic.trim()}>
          Start drill <ArrowRight />
        </button>
      </form>
      <div className="row">
        {[
          "Python",
          "Java",
          "JavaScript",
          demo,
          "System design",
          "Data visualization",
          "Conflict resolution",
          "Public speaking",
        ].map((s) => (
          <button
            key={s}
            disabled={locked}
            onClick={() => reset({ ...basePlan, skill: s })}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
  const [live,setLive]=useState(false), [speaker,chooseSpeaker]=useState(0), [allowHints,setAllowHints]=useState(true);
  const [difficulty,setDifficulty]=useState("Guided");
  const [cleanDictate,setCleanDictate]=useState(true);
  // Keep recent evidence available across short replies and mode switches.
  function focusChunks(message: string, hits: SourcePacket["chunks"]) {
    const all = activeSource?.chunks || [];
    const refs = [message, ...hints.slice(-4).reverse().map(h => h.lesson), question || ""]
      .flatMap(text => [...text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]));
    const lookup = new Map(all.map(c => [c.ref, c]));
    const recent = [...new Set(refs)].map(ref => lookup.get(ref)).filter(Boolean);
    const selected = lookup.get(highlightedQuote?.ref);
    return [...new Set([...recent.slice(0,3), selected, ...hits, ...all].filter(Boolean))];
  }
  const focus = activeSource && (activeSource.chunks.find(c => c.ref === highlightedQuote?.ref) || focusChunks("", activeSource.chunks)[0]);
  const progress = (
    <div className="tracker">
      {activeSource ? (
        <div className="studyFocus">
          <small>{activeSource.kind === "video" ? "LECTURE" : "DOCUMENT"} · STUDY GUIDE</small>
          {focus && <>
            <strong>Revisit a passage</strong>
            <button onClick={() => { dialog.current?.close(); jumpToCite(focus.ref); }}>
              <b>{focus.ref}</b> {focus.text.slice(0, 135)}{focus.text.length > 135 ? "…" : ""}
            </button>
            <button disabled={locked || live} onClick={() => {
              dialog.current?.close();
              chat("Explain [" + focus.ref + "] with one simple example.");
            }}>Explain this part</button>
            <button disabled={locked || live} onClick={() => {
              dialog.current?.close();
              runQuiz("Check understanding of [" + focus.ref + "]");
            }}>Quiz me on this part</button>
          </>}
          <small>{hints.length} exchanges · {aguiCards.filter(c => c.type === "quiz").length} quizzes created</small>
          {latest && <p>{latest.lesson}</p>}
        </div>
      ) : <small>SKILL CHECK</small>}
      <details><summary>Tutor settings</summary><label>Language          <select
            aria-label="Tutor language"
            value={lang}
            disabled={locked || live}
            onChange={(e) => {
              language(e.target.value);
              setUiLang(e.target.value);
              mode(false);
            }}
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {languageLabel(v)}
              </option>
            ))}
          </select></label>
      <label>Voice<select value={speaker} disabled={live} onChange={e=>chooseSpeaker(+e.target.value)}><option value={0}>First speaker</option><option value={1}>Alternate speaker</option></select></label>
      <label>Challenge level<select value={difficulty} disabled={live} onChange={e=>setDifficulty(e.target.value)}>{["Guided","Standard","Advanced"].map(v=><option key={v}>{v}</option>)}</select></label>
      <label><input type="checkbox" checked={allowHints} disabled={live} onChange={e=>setAllowHints(e.target.checked)}/> Offer guided hints</label>
      <label><input type="checkbox" checked={cleanDictate} disabled={live} onChange={e=>setCleanDictate(e.target.checked)}/> Clean spoken dictation (Sarvam Dictate)</label></details>
      {!activeSource && <>
      <div
        className="dial"
        style={{
          background:
            "conic-gradient(#39dab4 " + (latest?.score || 0) + "%,#2a4050 0)",
        }}
      >
        <div>
          <strong>{latest ? latest.score + "%" : "—"}</strong>
          <small>{latest ? "Evidence" : "Unscored"}</small>
        </div>
      </div>
      {criteria.map((c, i) => (
        <div className="criterion" key={c}>
          <b>{c}</b>
          <span style={{ color: latest?.evidence?.[i] ? "#56eac5" : "#c0cede" }}>
            {!latest || !latest.evidence?.length
              ? "Pending"
              : latest.evidence[i]
                ? "Shown"
                : "Practise"}
          </span>
        </div>
      ))}
      <hr />
      <small>YOUR NEXT STEP</small>
      <p>
        {!latest
          ? "Explain your decision, why it works and how you would check it."
          : latest.lesson}
      </p>
      {done && (
        <button
          onClick={() => reset({ ...plan, goal: latest.lesson })}
          disabled={locked}
        >
          Train this gap
        </button>
      )}
      </>}
      <button onClick={() => show("history")}>
        {finished.length} completed · {streak} day streak
      </button>
      <RunReceipt
        entries={receipt}
        mode={activeSource?.kind || "interview"}
        sourceMethod={activeSource?.meta?.ingestMethod}
      />
    </div>
  );
  function withCitations(text: string) {
    if ((!activeSource && !original) || !text) return text;
    return text.split(/(\[(?:p\.\d+(?:\.\d+)?|seg \d+|Q\d+|\d{1,2}:\d{2}(?::\d{2})?)\])/gi).map((part,i) => {
      if(i % 2 === 0) return part.split(/(`[^`\n]+`)/g).map((span,j) =>
        j % 2 ? <code key={j}>{span.slice(1,-1)}</code> : span);
      const ref = part.slice(1,-1);
      const hit = original?.ref === ref ? original : activeSource?.chunks.find(ch=>ch.ref.toLowerCase()===ref.toLowerCase());
      return hit ? <button type="button" key={i} className="citePill verified" onClick={()=>jumpToCite(hit.ref)} title="Open source passage">{hit.ref}</button> : part;
    });
  }
  function jumpToCite(ref: string) {
    if (original?.ref === ref && originalRef.current) {
      originalRef.current.open = true;
      originalRef.current.querySelector("summary")?.focus();
      originalRef.current.scrollIntoView({block:"nearest"});
      return;
    }
    if (!activeSource) return;
    setSourceOpen(true);
    const hit = activeSource.chunks.find((c) => c.ref.toLowerCase() === ref.toLowerCase());
    if (!hit) return;
    setSourceFilter("");
    setHighlightedQuote({ref:hit.ref, quote:hit.text});
    if (typeof hit.startSec === "number") setVideoSeek(hit.startSec);
    requestAnimationFrame(()=>document.querySelector(".ideaRow.highlighted")?.scrollIntoView({block:"nearest"}));
  }
  function runQuiz(topicText = skill) {
    if (locked) return;
    call(
      { action: "quiz", skill, lang, question, answer: topicText || skill },
      "Generating 3-question quiz…",
      async (r) => {
        if (r?.quiz) {
          setAguiCards((prev) => [
            ...prev,
            { id: crypto.randomUUID(), step: n, type: "quiz", payload: r.quiz },
          ]);
        }
      },
    );
  }
  function runDiagram(topicText = skill) {
    if (locked) return;
    call(
      { action: "diagram", skill, lang, question, answer: topicText || skill },
      "Drawing Mermaid diagram…",
      async (r) => {
        if (r?.diagram) {
          setAguiCards((prev) => [
            ...prev,
            { id: crypto.randomUUID(), step: n, type: "diagram", payload: r.diagram },
          ]);
        }
      },
    );
  }
  function buildSharedHistory() {
    const out: any[] = [];
    if (question) out.push({ id: "q-" + n, who: "Tutor", text: question });
    for (const h of hints) {
      out.push({ id: "u-" + crypto.randomUUID(), who: "You", text: h.ask });
      out.push({ id: "t-" + crypto.randomUUID(), who: "Tutor", text: h.lesson });
    }
    for (const c of aguiCards) {
      out.push({ id: c.id, who: "Tutor", type: c.type, [c.type]: c.payload });
    }
    for (const v of voiceLog) {
      if (!out.some((x) => x.id === v.id)) out.push(v);
    }
    return out;
  }
  function syncFromVoice(items: any[]) {
    const clean = items.filter((m) => m?.text || m?.type === "quiz" || m?.type === "diagram");
    if (!clean.length) return;
    const fresh = clean.filter(m => !m.type && m.text && !m.id?.startsWith("q-"));
    const pairs = [];
    let ask = "";
    for (const m of fresh) {
      if (m.who === "You") ask = (ask + " " + m.text).trim();
      else if (ask) {
        pairs.push({ ask, lesson: m.text, step: n, spoken: true });
        ask = "";
      }
    }
    if (pairs.length) teach(old => [...old, ...pairs]);
    setVoiceLog(old => [...old, ...fresh.filter(m => !pairs.some(p => p.ask === m.text || p.lesson === m.text))]);
    for (const m of clean) {
      if ((m.type === "quiz" && m.quiz) || (m.type === "diagram" && m.diagram)) {
        setAguiCards((prev) =>
          prev.some((c) => c.id === m.id)
            ? prev
            : [...prev, { id: m.id, step: n, type: m.type, payload: m[m.type] }],
        );
      }
    }
  }
  const coachKind = activeSource?.kind || "interview";
  // A tab-local marker remembers an opened lesson, never raw messages or audio.
  const visitKey = JSON.stringify([account?.id || "guest", activeSource?.id, activeSource?.updatedAt,
    plan.interview, plan.turn, skill, plan.day]);
  function hasVisited() {
    try { return sessionStorage.getItem("pc.tutor.visits") &&
      JSON.parse(sessionStorage.getItem("pc.tutor.visits") || "[]").includes(visitKey); }
    catch { return false; }
  }
  function rememberVisit() {
    try {
      const recent = JSON.parse(sessionStorage.getItem("pc.tutor.visits") || "[]");
      sessionStorage.setItem("pc.tutor.visits", JSON.stringify([visitKey, ...recent.filter(k => k !== visitKey)].slice(0,12)));
    } catch { /* Private browsing can disable storage. */ }
  }
  const coachSteps =
    coachKind === "document"
      ? ["Explore", "Concepts", "Quick quiz"]
      : coachKind === "video"
        ? ["Watch & ask", "Chapters", "Teach back"]
        : ["Gap check", "Teach back", "Compare"];
  const coachBadgeLabel =
    coachKind === "document"
      ? "Document Tutor"
      : coachKind === "video"
        ? "Lecture Companion"
        : "Interview Gap Coach";
  const modeChips =
    coachKind === "document"
      ? [
          ["Summarize", "Give me a crisp 3-bullet summary citing supplied passages."],
          ["Key terms", "List the 5 most important concepts in this document with the supplied references."],
          ["Quiz me", "Ask me one friendly concept-check question from [p.1]."],
          ["Draw diagram", "draw it"],
        ]
      : coachKind === "video"
        ? [
            ["Key takeaways", "Summarize the main takeaways with the supplied transcript references."],
            ["Explain " + (focus?.ref || "00:00"), "Explain what happens at [" + (focus?.ref || "00:00") + "] simply with an example."],
            ["Chapter check", "Ask me one quick recall question based on the lecture."],
            ["Draw diagram", "draw it"],
          ]
        : [];
  if (account === undefined && !activeSource)
    return <div className="dark coachApp">Opening studio…</div>;
  return (
    <div className="dark coachApp" data-role="tutor">
      <header>
        <Brand />
        <LanguagePicker compact />
        <b className={"coachModeBadge " + coachKind}>{activeSource?.id.startsWith("sample-") && "Example · "}{coachBadgeLabel}</b>
        <div className="coachNav">
          {activeSource && (
            <button type="button" onClick={() => setSourceOpen((v) => !v)}>
              {sourceOpen
                ? (coachKind === "video" ? "Hide chapters" : "Hide ideas")
                : `${coachKind === "video" ? "Chapters" : "Ideas"} (${activeSource.chunks.length})`}
            </button>
          )}
          <a href="/learner">{t("studio.backDash")}</a>
        </div>
      </header>
      {!skill ? (
        <div className="startScreen">
          <div>
            <AudioLines size={40} />
            <small>SKILL STUDIO</small>
            <h1>What would you like to practise?</h1>
            <p>
              Start with a skill gap from an interview or choose a topic of your
              own.
            </p>
            {picker}
            <button onClick={() => show("history")}>Practice history</button>
          </div>
        </div>
      ) : (
        <main className="coachBody">
          <div className={"coachGrid" + (activeSource && sourceOpen ? " hasSource" : "")}>
            {activeSource && sourceOpen && (
              <section className="coachLeftSource" aria-label="Lesson ideas">
                <div className="coachLeftHead">
                  <small>{coachKind === "video" ? "Chapters" : "Ideas in this lesson"} · {activeSource.chunks.length}</small>
                  <button type="button" onClick={() => setSourceOpen(false)}>Close</button>
                </div>
                {activeSource.meta?.videoId && (
                  <div className="sourceVideoPreview">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${activeSource.meta.videoId}?start=${videoSeek}&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                      title={activeSource.title}
                      referrerPolicy="strict-origin-when-cross-origin"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                    <a
                      className="ytExternalLink"
                      href={`https://www.youtube.com/watch?v=${activeSource.meta.videoId}&t=${videoSeek}s`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open on YouTube ↗
                    </a>
                  </div>
                )}
                {activeSource.chunks.length > 4 && (
                  <input
                    className="studioChunkSearch"
                    placeholder="Find idea, page (p.2), or time (02:15)…"
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                  />
                )}
                <div className="sourceChunkPreview ideaListCompact">
                  {activeSource.chunks
                    .filter((c) => {
                      const q = sourceFilter.trim().toLowerCase();
                      return !q || c.ref.toLowerCase().includes(q) || c.text.toLowerCase().includes(q);
                    })
                    .map((c, idx) => {
                      const isHi = highlightedQuote?.ref.toLowerCase() === c.ref.toLowerCase();
                      const shortTitle = c.text.split(/[.!?]/)[0].trim().slice(0, 72);
                      return (
                        <div
                          className={"chunkRow ideaRow" + (isHi ? " highlighted" : "")}
                          key={c.ref + idx}
                          role="button"
                          tabIndex={0}
                          onKeyDown={e => {
                            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); }
                          }}
                          onClick={() => {
                            if (typeof c.startSec === "number") jumpToCite(c.ref);
                            else {
                              write(`Explain [${c.ref}] simply with an example.`);
                              setSourceOpen(false);
                            }
                          }}
                          title={c.text}
                        >
                          <span className="chunkRef">{c.ref}</span>
                          <div>
                            <p>{shortTitle}{c.text.length > 72 ? "…" : ""}</p>
                            {isHi && highlightedQuote?.quote && (
                              <blockquote className="ideaQuote">“{highlightedQuote.quote}”</blockquote>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </section>
            )}
            <div className="chatPane">
              <div className="chatTop">
                <h1 className="topicTitle" title={skill}>{skill}</h1>
                <button className="smallTracker" onClick={() => show("progress")}>
                  {activeSource ? "Study guide" : latest ? latest.score + "%" : "Progress"}
                </button>
                <div
                  className="journeySteps"
                  aria-label="Lesson progress"
                  aria-live="polite"
                >
                  {coachSteps.map((s, i) => (
                    <b
                      key={s}
                      aria-current={i === n ? "step" : undefined}
                      className={i <= n ? "reached" : ""}
                    >
                      {i < n ? "✓" : i + 1} {s}
                    </b>
                  ))}
                </div>
              </div>
              {!live && modeChips.length > 0 && (
                <div className="modeChipsRow" aria-label="Quick prompts">
                  {modeChips.map(([label, promptText]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (promptText === "draw it") runDiagram(skill);
                        else if (/quiz|chapter check/i.test(label)) runQuiz(skill);
                        else chat(promptText, false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {!live && modeChips.length === 0 && (
                <div className="modeChipsRow" aria-label="Tutor tools">
                  <button type="button" disabled={locked} onClick={() => runQuiz(skill)}>Quiz me (3 MCQs)</button>
                  <button type="button" disabled={locked} onClick={() => runDiagram(skill)}>Draw diagram</button>
                </div>
              )}
              {live ? (
                <LiveTutor
                  key={skill}
                  initialHistory={hints.length || voiceLog.length || aguiCards.length ? buildSharedHistory() : []}
                  onReady={rememberVisit}
                  onSyncHistory={syncFromVoice}
                  onCite={jumpToCite}
                  onDocHighlight={(info) => {
                    const chunk = activeSource?.chunks.find(c => c.ref.split(".")[1] === String(info.page_number) && c.text.includes(info.exact_quote));
                    if (!chunk) return;
                    setHighlightedQuote({ ref: chunk.ref, quote: info.exact_quote });
                    if (matchMedia("(min-width:1024px)").matches) setSourceOpen(true);
                  }}
                  onVideoSeek={(sec, label) => {
                    if (!activeSource?.chunks.some(c => c.startSec === sec && c.ref === label)) return;
                    setVideoSeek(sec);
                    setHighlightedQuote({ ref: label, quote: "" });
                    if (matchMedia("(min-width:1024px)").matches) setSourceOpen(true);
                  }}
                  config={{
                    skill,
                    lang,
                    goal,
                    interview: activeSource ? undefined : plan.interview,
                    source: activeSource && {...activeSource, chunks: focusChunks("",activeSource.chunks)},
                    turn: plan.turn,
                    question,
                    difficulty,
                    returning: Boolean(n || hasVisited()),
                    dialogue: hints.slice(-4).map(({ask,lesson}) => ({ask,lesson})),
                    attempts: [],
                    voice: speaker,
                    hints: allowHints,
                    name: account?.name || JSON.parse(sessionStorage.getItem("pc.guest") || "{}").name,
                  }}
                  onClose={() => setLive(false)}
                  onAssessment={(m) =>
                    set((prev) => [...prev.slice(0, 1), { ...m, question, answer: m.answer || "Oral teach-back" }])
                  }
                />
              ) : (
                <><div className="thread" role="log" tabIndex={0} ref={thread}>
                {plan.interview && !activeSource && (
                  <small>Based on your interview · {goal || skill}</small>
                )}
                {original?.question && <details className="interviewOriginal" open ref={originalRef}>
                  <summary>{original.ref} · Original interview{original.truncated ? " excerpt" : ""}</summary>
                  <p dir="auto">{original.question}</p>
                  <blockquote dir="auto">{original.answer || "No recorded answer"}</blockquote>
                  {!n && original.answer && !original.truncated && <button disabled={locked || !!answer.trim()} onClick={() => review(true)}>
                    Check this answer for practice
                  </button>}
                </details>}
                {Array.from({ length: n + 1 }, (_, i) => {
                  const a = attempts[i];
                  return (
                    <div key={i}>
                      {(a || (!done && custom)) && (
                        <div className="message tutor">
                          {!a && n === 1 && latest.rubricVersion && <small>Try the same question again</small>}
                          {withCitations(a?.question || question)}
                        </div>
                      )}
                      {hints
                        .filter((m) => m.step === i)
                        .map((m, j) => (
                          <div key={j}>
                            <div className="message mine">{m.spoken && <small>Voice · </small>}{m.ask}</div>
                            <div className="message tutor">
                              {withCitations(m.lesson)}
                              {m.verifiedQuotes?.map(({ref, quote}, k) =>
                                <details key={k}>
                                  <summary>Original · {ref}</summary>
                                  <blockquote dir="auto">{quote}</blockquote>
                                  <button onClick={() => jumpToCite(ref)}>Open evidence</button>
                                </details>
                              )}
                              {m.unverifiedSource && <small role="status">Some references could not be matched. Check the original source.</small>}
                            </div>
                          </div>
                        ))}
                      {i === n && voiceLog
                        .filter((m) => m.text && !m.type && m.id !== "q-" + n && !hints.some((h) => h.ask === m.text || h.lesson === m.text))
                        .map((m) => (
                          <div key={"vl-" + m.id} className={"message " + (m.who === "You" ? "mine" : "tutor")}>
                            <small style={{ opacity: 0.72, display: "block", marginBottom: 2 }}>
                              {m.who === "You" ? "You · Voice" : "Tutor · Voice"}
                            </small>
                            {m.text}
                          </div>
                        ))}
                      {aguiCards
                        .filter((c) => c.step === i)
                        .map((c) =>
                          c.type === "quiz" ? (
                            <QuizCard key={c.id} quiz={c.payload as QuizPayload} onCite={jumpToCite} />
                          ) : (
                            <MermaidDiagram key={c.id} diagram={c.payload as DiagramPayload} onCite={jumpToCite} />
                          ),
                        )}
                      {a && (
                        <>
                          <div className="message mine">{a.answer}</div>
                          <div className="message tutor">
                            <b>
                              {i ? "Reassessment" : "First attempt"} · {a.score}
                              %
                            </b>
                            <p>{withCitations(a.lesson)}</p>
                            {a.unverifiedSource && <small>Some references could not be verified.</small>}
                            {a.uncertain?.some(Boolean) && <small>Some criteria need a second look. Check the evidence below.</small>}
                            <details>
                              <summary>Evidence and example</summary>
                              {criteria.map((c, j) => (
                                <p key={j}>
                                  {c} ·{" "}
                                  {a.evidence[j] || "No evidence recorded"}
                                </p>
                              ))}
                              <b>Example</b>
                              <p>{withCitations(a.example)}</p>
                            </details>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
                {done && (
                  <PracticeComparison first={attempts[0]} next={latest}
                    transfer={() => reset({ ...plan, goal: latest.lesson, transferFrom: latest.question })} />
                )}
                {!custom && !busy && !done && (
                  <button onClick={() => coach()}>Retry question</button>
                )}
                {!done && custom && (
                  <div className="suggestions">
                    <button
                      disabled={!ready}
                      onClick={() => chat("Give me a hint without solving it.", false, false)}
                    >
                      <Lightbulb />
                      Get a hint
                    </button>
                    {canSpeak && (
                      <button disabled={!ready} onClick={() => replay()}>
                        <RotateCcw />
                        Repeat
                      </button>
                    )}
                    {skill === demo && !answer && !n && (
                      <button
                        disabled={!ready}
                        onClick={() =>
                          write("Use ROW_NUMBER partitioned by order ID.")
                        }
                      >
                        Try a sample answer
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="composer">
                <div className="voiceDock" role="status">
                  {(voice || mic || playing) && (
                    <div
                      aria-hidden
                      className={"orb " + (playing || mic ? "pulse" : "")}
                    />
                  )}
                  {error ||
                    busy ||
                    (mic
                      ? "Listening · stop to review"
                      : playing
                        ? "Tutor speaking"
                        : voice && !done
                          ? "Voice ready"
                          : "")}
                  {playing && (
                    <button
                      className="stopSound"
                      onClick={() => {
                        turn.current++;
                        stop();
                      }}
                    >
                      <Square />
                      Stop audio
                    </button>
                  )}
                </div>
                {!done ? (
                  <>
                    <div
                      className={
                        "inputLine" + (answer.trim() ? " hasDraft" : "")
                      }
                    >
                      <button
                        className="circle"
                        title="Practice tools"
                        aria-label="Practice tools"
                        aria-haspopup="dialog"
                        disabled={locked}
                        onClick={() => show("tools")}
                      >
                        <Plus />
                      </button>
                      <textarea
                        aria-label="Your response"
                        rows={1}
                        ref={input}
                        maxLength={1800}
                        value={answer}
                        disabled={!!busy}
                        placeholder={mic ? "Listening…" : "Type to chat…"}
                        onChange={(e) => write(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            !e.nativeEvent.isComposing &&
                            !e.shiftKey &&
                            ready &&
                            answer.trim()
                          ) {
                            e.preventDefault();
                            if (e.metaKey || e.ctrlKey) review();
                            else chat(answer, true);
                          }
                        }}
                      />
                      {!playing && (
                        <button
                          className={"circle " + (mic ? "capturing" : "")}
                          title={
                            mic ? "Stop clip" : voice ? "Speak" : "Dictate"
                          }
                          aria-label={
                            mic ? "Stop clip" : voice ? "Speak" : "Dictate"
                          }
                          disabled={!!busy}
                          onClick={dictate}
                        >
                          {mic ? <Square fill="currentColor" /> : <Mic />}
                        </button>
                      )}
                      {!voice && !mic && (
                        <button type="button" className="circle startLive"
                          aria-label="Live voice" title="Start live voice · uses your microphone"
                          disabled={locked} onClick={() => { stop(); setLive(true); }}>
                          <AudioLines />
                        </button>
                      )}
                      {voice && (
                        <button
                          className="circle exitVoice"
                          disabled={!!busy}
                          aria-label="End voice mode"
                          title="End voice mode"
                          onClick={switchMode}
                        >
                          <X />
                        </button>
                      )}
                      {answer.trim() && (
                        <>
                          <button
                            className="circle sendQuestion"
                            title="Ask tutor · Enter"
                            aria-label="Ask tutor"
                            disabled={!ready}
                            onClick={() => chat(answer, true)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            className="primary"
                            disabled={!ready}
                            onClick={() => review()}
                          >
                            {n ? "Reassess" : "Check my answer"}
                          </button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                    <button onClick={() => window.print()}>
                      Print comparison
                    </button>
                    {attempts.length >= 2 && comparable(attempts[0], latest) && (
                      <ProgressCardButton
                        skill={skill}
                        before={attempts[0].score}
                        after={attempts[1].score}
                        criteria={[
                          Boolean(attempts[1].evidence?.[0]),
                          Boolean(attempts[1].evidence?.[1]),
                          Boolean(attempts[1].evidence?.[2]),
                        ]}
                        beforeCriteria={[
                          Boolean(attempts[0].evidence?.[0]),
                          Boolean(attempts[0].evidence?.[1]),
                          Boolean(attempts[0].evidence?.[2]),
                        ]}
                        languages={languages[lang] || lang}
                        languageCode={lang}
                        nextChallenge="Unseen production edge case"
                        showPilotExport
                      />
                    )}
                    <button
                      className="primary"
                      disabled={locked}
                      onClick={() => reset(plan)}
                    >
                      Practise again
                    </button>
                  </div>
                )}
                <div className="privacy">
                  <label>
                    <input
                      type="checkbox"
                      checked={keep}
                      disabled={locked}
                      onChange={(e) => remember(e.target.checked)}
                    />{" "}
                    {account ? "Sync progress" : "Save on device"}
                  </label>
                  <button onClick={() => show("history")}>
                    History & plan
                  </button>
                  <small>
                    Sarvam processes text and voice. AI can make mistakes.
                  </small>
                </div>
              </div>
            </>)}</div>
            <aside className="sideProgress">
              {!activeSource && <div className="sideToolbar">
                <button onClick={() => show("skills")}>
                  <SlidersHorizontal />
                  Skills
                </button>
              </div>}
              <div className="sideScroll">{progress}</div>
            </aside>
          </div>
        </main>
      )}
      <dialog ref={dialog} className="coachDialog">
        <div className="chatTop">
          <b>
            {
              {
                skills: "Choose a skill",
                tools: "Practice tools",
                diagrams: "Visual diagrams · " + skill,
                notes: "Workpad · " + skill,
                sql: "SQL lab",
                history: "Practice history & plan",
                progress: activeSource ? "Study guide" : "Progress",
              }[pane]
            }
          </b>
          <button aria-label="Close" onClick={() => dialog.current.close()}>
            <X />
          </button>
        </div>
        {pane === "tools" ? (
          <div className="toolList">
            <button disabled={!ready} onClick={() => open("notes")}>
              <NotebookPen />
              Workpad
            </button>
            <button onClick={() => open("diagrams")}>
              Visual diagrams
            </button>
            <button disabled={!ready} onClick={() => chat("Give me one concrete worked example and ask me to explain the trade-off.")}>
              Give an example
            </button>
            <button disabled={!ready} onClick={() => chat("Explain why I lost marks using only my exact answer words and what single idea is missing.")}>
              Why did I lose marks?
            </button>
            {sql && (
              <button disabled={!ready} onClick={() => open("sql")}>
                <Database />
                SQL lab
              </button>
            )}
            <button onClick={() => open("history")}>History &amp; plan</button>
            <p>
              Enter asks your tutor. Ctrl or ⌘ + Enter scores your answer. Shift
              + Enter starts a new line.
            </p>
            <small>
              Voice clips stop after 25 seconds for review. Add more before
              scoring. Spoken feedback is available in English and ten Indian languages.
            </small>
          </div>
        ) : pane === "skills" ? (
          skill ? (
            picker
          ) : null
        ) : pane === "diagrams" ? (
          <TeachingDiagrams initial={sql ? "sql" : "failover"} />
        ) : pane === "notes" ? (
          <div className="sqlLab">
            <p>
              Draft a solution, code or an explanation. The tutor can review
              your work without running it or scoring your answer.
            </p>
            <textarea
              aria-label="Workpad"
              placeholder="Paste your work here…"
              value={notes}
              maxLength={1580}
              onChange={(e) => note(e.target.value)}
            />
            <div className="row">
              <button
                disabled={!notes.trim() || !ready}
                onClick={() =>
                  chat(
                    "Review my work for this lesson. Identify a specific strength, a potential issue and a concrete way to test my solution. Do not run code.\n" +
                      notes,
                  )
                }
              >
                Review my work
              </button>
              <button
                disabled={!notes.trim() || !!answer}
                onClick={() => {
                  write(notes);
                  dialog.current.close();
                }}
              >
                Use as answer
              </button>
            </div>
          </div>
        ) : pane === "sql" ? (
          <QueryLab locked={!ready} discuss={chat} />
        ) : pane === "progress" ? (
          progress
        ) : (
          <div>
            <section>
              <h2>
                {finished.length} completed · {streak} day streak
              </h2>{" "}
              {history.map((h, i) => (
                <details key={i}>
                  <summary>
                    {h.skill} · {h.scores.join("% → ")}%
                  </summary>
                  <p>{new Date(h.date).toLocaleDateString()}</p>
                  {h.scores.map((s, j) => (
                    <progress key={j} max="100" value={s} />
                  ))}
                  <button disabled={locked} onClick={() => reset(h)}>
                    Revisit drill
                  </button>
                </details>
              ))}
              {!!history.length && !account && (
                <button
                  disabled={locked}
                  onClick={() => {
                    if (
                      confirm("Remove all saved study history on this browser?")
                    ) {
                      localStorage.removeItem(key);
                      sessionStorage.removeItem("pc.lesson");
                      save([]);
                      remember(false);
                    }
                  }}
                >
                  Clear saved history
                </button>
              )}
            </section>
            {days?.length > 0 && (
              <section>
                <h3>Seven-day plan</h3>
                {days.map((d, i) => (
                  <button
                    key={i}
                    disabled={locked}
                    onClick={() => reset({ ...plan, day: i, goal: d })}
                  >
                    Day {i + 1}{" "}
                    {finished.some((h) => h.days?.[i] === d && h.day === i)
                      ? "✓"
                      : ""}{" "}
                    · {d}
                  </button>
                ))}
              </section>
            )}
            {plan.links?.map(
              (l) =>
                /^https:\/\//.test(l.url) && (
                  <p key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.title} ↗
                    </a>
                  </p>
                ),
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
