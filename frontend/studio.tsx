import { useState, useRef, useEffect } from "react";
import { api, Brand } from "./shared";
import { Mic, Volume2, ArrowRight, GraduationCap } from "lucide-react";
import "./studio.css";

const key = "pc.study.v1",
  demo = "SQL · Deduplication";
const criteria = ["Concrete action", "Why it works", "How to verify"];
const languages = {
  "en-IN": "English",
  "hi-IN": "Hindi",
  "ta-IN": "Tamil",
  "te-IN": "Telugu",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
};
const read = () => JSON.parse(localStorage.getItem(key) || "[]");
export function StudyLink({ r, v = r.priorities?.[0], day = -1 }) {
  const item = {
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
          {["review", "hint", "retry", "dictation", "read"]
            .map(
              (name, i) =>
                [
                  "First attempts",
                  "Tutor replies",
                  "Reassessments",
                  "Voice clips",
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
  const [plan, start] = useState(
    () =>
      (location.search.includes("lesson") &&
        JSON.parse(sessionStorage.getItem("pc.lesson") || "null")) || {
        skill: demo,
        day: -1,
      },
  );
  const [account, identify] = useState<any>(),
    [preferences, prefs] = useState<any>({});
  const [history, save] = useState([]),
    [keep, remember] = useState(false);
  const [lang, language] = useState("en-IN"),
    [answer, write] = useState(""),
    [attempts, set] = useState([]),
    [hints, teach] = useState([]),
    [busy, wait] = useState(""),
    [error, warn] = useState(""),
    [mic, record] = useState(false),
    [playing, play] = useState(false);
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
        remember(true);
        const pref = JSON.parse(p.preferences);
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
    mode(false);
    ask("");
    turn.current++;
    stop();
    start(item);
    write("");
    set([]);
    teach([]);
    warn("");
    window.scrollTo(0, 0);
  }
  async function call(body, label, ok) {
    stop();
    wait(label);
    warn("");
    try {
      if (body.action === "hint" && preferences.memory) {
        const previous = history.find((h) => h.skill === skill);
        body.studyContext = {
          role: preferences.role,
          scores: previous?.scores,
          feedback: previous?.lesson,
          practice: history
            .filter((h) => h.skill === skill)
            .slice(0, 3)
            .map((h) => ({ scores: h.scores, task: h.goal?.slice(0, 200) })),
        };
      }
      const result = await api("studio", body, "");
      await ok(result);
    } catch (e) {
      warn(
        e.message?.includes("limit")
          ? e.message
          : "Couldn’t finish that step. Your draft is here. Try again or use text.",
      );
    } finally {
      wait("");
    }
  }
  function review() {
    const action = n ? "retry" : "review";
    call(
      { action, question, answer, lang, skill },
      "Checking your evidence…",
      async (result) => {
        const next = [...attempts, { ...result, question, answer }];
        ask("");
        set(next);
        write("");
        teach([]);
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
    if (token !== turn.current) return;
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
  function coach() {
    const token = ++turn.current;
    spoken.current = latest;
    mode(true);
    call(
      {
        action: "scenario",
        skill,
        lang,
        question: latest?.question || "First exercise",
        answer:
          [goal, latest?.lesson].filter(Boolean).join(" ").slice(0, 1700) ||
          skill,
      },
      "Building a practice scenario…",
      async (r) => {
        if (token !== turn.current) return;
        ask(r.question);
        if (latest) await say(latest.lesson, token, false, r.question);
        else await say(r.question, token, true);
      },
    );
  }
  useEffect(() => {
    if (
      !voice ||
      !latest ||
      busy ||
      document.hidden ||
      spoken.current === latest
    )
      return;
    spoken.current = latest;
    ask("");
    if (!done) coach();
    else {
      wait("Preparing feedback…");
      say(latest.lesson, turn.current, false)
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
          rec.ondataavailable = (e) => {
            const form = new FormData();
            const type = e.data.type.split(";")[0];
            form.set(
              "file",
              new Blob([e.data], { type }),
              "answer." + type.split("/")[1],
            );
            call(form, "Transcribing…", (r) => {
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
  function speak() {
    if (playing) return stop();
    call(
      {
        action: "read",
        lang,
        answer: (hints.at(-1)?.lesson || latest?.lesson || question).slice(
          0,
          480,
        ),
      },
      "Preparing voice…",
      (r) => {
        const a = new Audio("data:audio/wav;base64," + r.audio);
        audio.current = a;
        play(true);
        a.onended = () => play(false);
        a.play().catch(() => {
          play(false);
          warn("Playback unavailable. Read the text above.");
        });
      },
    );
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
  if (account === undefined)
    return <div className="dark lab">Opening studio…</div>;
  return (
    <div className="dark lab">
      <header>
        <Brand />
        <a href="/learner">My learning</a>
      </header>
      <main>
        <div className="labTitle">
          <div>
            <small>
              SKILL STUDIO　 /　{" "}
              {day >= 0 ? "DAY " + (day + 1) : "GUIDED PRACTICE"}
            </small>
            <h1>{skill}</h1>
          </div>
          <label>
            Coach feedback
            <select
              disabled={locked}
              value={lang}
              onChange={(e) => {
                stop();
                mode(false);
                language(e.target.value);
              }}
            >
              {Object.entries(languages).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="labGrid">
          <div>
            <section>
              <div className="steps" role="group" aria-label="Practice progress">
                {["Try", "Learn & retry", "Compare"].map((s, i) => (
                  <strong key={i} aria-current={i === n ? "step" : undefined}>
                    {i + 1}　{s}
                  </strong>
                ))}
              </div>
              {!done &&
                ["hi-IN", "ta-IN", "en-IN"].includes(lang) &&
                !voice &&
                !answer &&
                !hints.length && (
                  <button
                    className="voiceStart"
                    disabled={locked}
                    onClick={coach}
                  >
                    <Mic size={16} /> Start voice tutor
                  </button>
                )}
              {voice && (
                <div className="voiceSession" role="status">
                  <small>
                    VOICE TUTOR ·{" "}
                    {playing
                      ? "SPEAKING"
                      : mic
                        ? "LISTENING"
                        : busy
                          ? "THINKING"
                          : done
                            ? "COMPLETE"
                            : "YOUR TURN"}
                  </small>
                  <p>
                    {done
                      ? "Compare the evidence in your two answers."
                      : "Your mic starts after the question. Stop each clip to review it. Add more or send your answer when ready."}
                  </p>
                  {playing && (
                    <button
                      onClick={() => {
                        turn.current++;
                        stop();
                      }}
                    >
                      Stop audio
                    </button>
                  )}
                  {!done && !playing && (
                    <button
                      disabled={locked}
                      onClick={() => {
                        wait("Preparing voice…");
                        say(question, turn.current, true)
                          .catch(() => warn("Read the question below."))
                          .finally(() => wait(""));
                      }}
                    >
                      Repeat question
                    </button>
                  )}
                  {!done && !playing && (
                    <button
                      disabled={!!busy}
                      className="primary"
                      onClick={dictate}
                    >
                      {mic ? "Stop clip" : answer ? "Add more" : "Speak"}
                    </button>
                  )}
                  {!done && (
                    <button
                      disabled={locked}
                      onClick={() => {
                        mode(false);
                        stop();
                      }}
                    >
                      Use text
                    </button>
                  )}
                </div>
              )}
              {attempts.map((a, i) => (
                <details key={i} open={done || (!voice && i === n - 1)}>
                  <summary>
                    {i ? "Reassessment" : "First attempt"} · {a.score}%
                  </summary>
                  <p>{a.question}</p>
                  <blockquote>{a.answer}</blockquote>
                  {criteria.map((c, j) => (
                    <p key={c}>
                      <b>{c}</b> ·{" "}
                      {a.evidence[j] || "No distinct evidence found"}
                    </p>
                  ))}
                  <h3>Coach feedback</h3>
                  <p>{a.lesson}</p>
                  <details>
                    <summary>See a stronger answer</summary>
                    <p>{a.example}</p>
                  </details>
                </details>
              ))}
              {done ? (
                <>
                  <button disabled={locked} onClick={() => window.print()}>
                    Print comparison / Save PDF
                  </button>
                  <h2>
                    {attempts[0].score}% → {latest.score}%
                  </h2>
                  <p>
                    {latest.score > attempts[0].score
                      ? "You demonstrated more of the rubric this time."
                      : "Compare the evidence above and practise the least clear step."}{" "}
                    These are AI practice scores across two examples.
                  </p>
                  <button
                    className="primary"
                    disabled={locked}
                    onClick={() => reset(plan)}
                  >
                    Practise again
                  </button>
                </>
              ) : (
                <>
                  <h2 aria-live="polite">{question}</h2>
                  <p>
                    Explain what you’d do, why it works and how you’d check it.
                  </p>
                  {hints.map((h, i) => (
                    <blockquote key={i}>
                      {h.ask}
                      <p>{h.lesson}</p>
                    </blockquote>
                  ))}
                  <div className="draftTools">
                    <b>Your response</b>
                    {!voice && !answer && !n && skill === demo && (
                      <button
                        disabled={locked}
                        onClick={() =>
                          write("Use ROW_NUMBER partitioned by order ID.")
                        }
                      >
                        Try a sample answer
                      </button>
                    )}
                  </div>
                  <textarea
                    aria-label="Your response"
                    aria-describedby="answer-help"
                    disabled={!!busy}
                    maxLength={1800}
                    value={answer}
                    onKeyDown={(e) => {
                      if (
                        !locked &&
                        answer.trim() &&
                        (e.ctrlKey || e.metaKey) &&
                        e.key === "Enter" &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        review();
                      }
                    }}
                    onChange={(e) => write(e.target.value)}
                    placeholder="Write your answer or ask the tutor a question…"
                  />
                  <div className="labActions studioControls">
                    <button
                      className="primary"
                      disabled={locked || !answer.trim()}
                      onClick={review}
                    >
                      {n ? "Reassess" : "Check my answer"}{" "}
                      <ArrowRight size={17} />
                    </button>
                    <button
                      disabled={locked}
                      onClick={() =>
                        call(
                          {
                            skill,
                            lang,
                            question,
                            action: "hint",
                            answer: answer.trim() || "Give a hint",
                            previous: hints
                              .slice(-1)
                              .map((h) => h.lesson.slice(0, 800)),
                            feedback: latest?.lesson?.slice(0, 600),
                          },
                          "Thinking…",
                          async (r) => {
                            teach([
                              ...hints,
                              { ask: answer || "Hint", lesson: r.lesson },
                            ]);
                            write("");
                            if (voice) await say(r.lesson, turn.current, true);
                          },
                        )
                      }
                    >
                      {answer.trim() ? "Ask tutor" : "Get a hint"}
                    </button>
                    {!voice &&
                      navigator.mediaDevices?.getUserMedia &&
                      window.MediaRecorder && (
                        <button disabled={!!busy} onClick={dictate}>
                          <Mic size={16} />
                          {mic ? "Stop clip" : "Dictate"}
                        </button>
                      )}
                  </div>
                </>
              )}
              {!voice && ["hi-IN", "ta-IN", "en-IN"].includes(lang) && (
                <button
                  className="listen"
                  disabled={!!busy || mic}
                  onClick={speak}
                >
                  <Volume2 size={16} />
                  {playing
                    ? "Stop audio"
                    : latest || hints.length
                      ? "Listen to feedback"
                      : "Listen to prompt"}
                </button>
              )}
              <p id="answer-help" role="status" aria-live="polite">
                {error ||
                  busy ||
                  (mic
                    ? "Listening · 25 seconds per clip. You can add another clip."
                    : done
                      ? "Comparison ready."
                      : "Pause anytime. Press Ctrl+Enter or Command+Enter to submit, or select Check or Reassess.")}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={keep}
                  disabled={locked}
                  onChange={(e) => remember(e.target.checked)}
                />{" "}
                {account
                  ? "Sync scores, feedback, study tasks and links to my account"
                  : "Save scores, study tasks and links on this device"}
              </label>
              <p className="fine">
                Sarvam processes text and voice clips. Avoid personal details.
                AI feedback can be wrong.
              </p>
            </section>
          </div>
          <div className="studySide">
            <section>
              <small>MY LEARNING JOURNEY</small>
              <h2>
                {finished.length} completed · {streak} day streak
              </h2>
              {!history.length && (
                <p>
                  Save progress to revisit drills here. Complete both examples
                  to compare your scores.
                </p>
              )}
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
            <section>
              <small>FOCUS SKILL</small>
              <label>
                Choose a drill
                <select
                  value={skill}
                  disabled={locked}
                  onChange={(e) => reset({ skill: e.target.value, day: -1 })}
                >
                  {Array.from(
                    new Set([
                      demo,
                      "System design",
                      "Data visualization",
                      "Conflict resolution",
                      skill,
                    ]),
                  ).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const s = String(
                    new FormData(e.currentTarget).get("skill"),
                  ).trim();
                  if (s) reset({ skill: s, day: -1 });
                }}
              >
                <input
                  name="skill"
                  aria-label="Custom skill"
                  maxLength={90}
                  placeholder="Or enter a skill"
                  required
                />
                <button disabled={locked}>
                  <GraduationCap size={16} /> Start drill
                </button>
              </form>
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
        </div>
      </main>
    </div>
  );
}
