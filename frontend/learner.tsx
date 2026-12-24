import { useEffect, useState } from "react";
import {
  ArrowRight,
  GraduationCap,
  BookOpen,
  Flame,
  Target,
  History,
  LogOut,
} from "lucide-react";
import { api, Brand } from "./shared";
import "./learner.css";
const load = () => api("learner/dashboard", undefined, "");
const localKey = "pc.study.v1";
export function LearnerLink() {
  const [me, set] = useState(null);
  useEffect(() => {
    api("learner/me", undefined, "")
      .then(set)
      .catch(() => {});
  }, []);
  return (
    <a className="button" href="/learner">
      <GraduationCap size={18} />
      {me ? "My learning" : "Learner login"}
    </a>
  );
}
function resume(item, owner) {
  sessionStorage.setItem("pc.lesson", JSON.stringify({ ...item, owner }));
  location.assign("/learn?lesson");
}
const safe = (l) =>
  /^https:\/\/(www\.)?(youtube\.com|coursera\.org|freecodecamp\.org|nptel\.ac\.in)\//i.test(
    l.url,
  );
function access() {
  return (
    <div className="loginBox">
      <GraduationCap size={44} />
      <small>LEARNER WORKSPACE</small>
      <h1>Pick up where you left off.</h1>
      <p>
        Keep your practice scores, interview reports and learning plans together
        across devices.
      </p>
      {location.search.includes("failed") && (
        <p role="alert">
          Sign-in expired or was cancelled. Try again in this browser.
        </p>
      )}
      <a className="googleLogin" href="/api/auth/google">
        <img src="/google-signin.png" width="40" height="40" alt="" />
        Continue with Google
      </a>
      <p>
        PanelCoach saves your Google name, email and profile photo. Signed-in
        practice is linked to your account. Administrators see progress
        summaries. Manage data and tutor memory in Settings.
      </p>
      <a href="/learn">Practise as a guest →</a>
    </div>
  );
}
function Radar({ completed }) {
  const skills = completed
    .filter(
      (h, i) => completed.findIndex((item) => item.skill === h.skill) === i,
    )
    .slice(0, 6);
  if (skills.length < 3)
    return (
      <p>
        Complete paired exercises in three different skills to unlock your
        comparison chart.
      </p>
    );
  function point(index, value) {
    const a = (index * 2 * Math.PI) / skills.length - Math.PI / 2;
    return [126 + Math.cos(a) * value, 126 + Math.sin(a) * value];
  }
  const polygon = (get) =>
    skills.map((h, i) => point(i, get(h)).join(",")).join(" ");
  return (
    <div className="studyGrid">
      <svg
        role="img"
        aria-label="First attempt and reassessment by skill"
        viewBox="0 0 252 252"
        style={{ maxWidth: 300, width: "100%" }}
      >
        {[25, 50, 75, 100].map((v) => (
          <polygon
            key={v}
            points={polygon(() => v)}
            stroke="#466175"
            fill="none"
          />
        ))}
        {["#a4bcff", "#3cdeba"].map((color, j) => (
          <polygon
            key={j}
            points={polygon((h) => h.scores[j])}
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity=".16"
          />
        ))}
        {skills.map((h, i) => (
          <text
            key={i}
            x={point(i, 115)[0]}
            y={point(i, 115)[1] + 5}
            fontSize="12"
            fill="white"
            textAnchor="middle"
          >
            {i + 1}
          </text>
        ))}
      </svg>
      <div>
        <p>Latest pairs · Blue first · Green retry</p>
        {skills.map((h, i) => (
          <p key={i}>
            {i + 1}. {h.skill} · {h.scores.join("% → ")}%
          </p>
        ))}
      </div>
    </div>
  );
}
export function Learner() {
  const [data, set] = useState<any>(),
    [notice, note] = useState(""),
    [tab, select] = useState("Overview"),
    [guest, local] = useState([]),
    [pending, wait] = useState(false);
  useEffect(() => {
    api("learner/me", undefined, "")
      .then((me) => (me ? load() : null))
      .then(set)
      .catch(() => note("Can’t load your workspace. Refresh to retry."));
    try {
      local(JSON.parse(localStorage.getItem(localKey) || "[]"));
    } catch {}
  }, []);
  const p = data?.profile,
    history = data?.history || [],
    interviews = data?.interviews || [],
    prefs = JSON.parse(p?.preferences || "{}");
  const completed = history.filter((h) => h.scores.length === 2),
    improved = completed.filter((h) => h.scores[1] > h.scores[0]);
  const days = new Set(history.map((h) => h.date.slice(0, 10)));
  let streak = 0;
  while (
    days.has(
      new Date(Date.now() - 86400000 * streak).toISOString().slice(0, 10),
    )
  )
    streak++;
  const reports = interviews.filter((i) => i.report);
  const recent = history.find(
    (h) => h.scores.length === 1 && !h.imported && h.next,
  );
  const last = reports[0]?.report;
  const priority = last?.priorities?.[0];
  const links = [
    ...new Map(
      [
        ...history.flatMap((h) => h.links || []),
        ...reports.flatMap(
          (i) => i.report.priorities?.flatMap((v) => v.resources || []) || [],
        ),
      ]
        .filter(safe)
        .map((l) => [l.url, l] as const),
    ).values(),
  ];
  const pendingId = sessionStorage.getItem("pc.link");
  async function act(route, values = {}, after = () => {}) {
    wait(true);
    note("");
    try {
      await api("learner/" + route, { ...values, owner: p.id }, "");
      after();
      if (["logout", "delete"].includes(route)) {
        sessionStorage.removeItem("pc.lesson");
        sessionStorage.removeItem("pc.link");
        location.replace("/");
        return;
      }
      set(await load());
      note("Changes saved.");
    } catch (e) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  function exportData() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "PanelCoach-learning.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <div className="dark journey">
      <header>
        <Brand />
        <a href="/learn">Skill Studio</a>
        {p && (
          <button disabled={pending} onClick={() => act("logout")}>
            <LogOut size={15} />
            Sign out
          </button>
        )}
      </header>
      <main>
        {notice && <p role="status">{notice}</p>}
        {data === undefined ? (
          "Loading workspace…"
        ) : !p ? (
          access()
        ) : (
          <>
            <div className="welcome">
              {p.picture && (
                <img referrerPolicy="no-referrer" src={p.picture} alt="" />
              )}
              <div>
                <small>MY LEARNING JOURNEY</small>
                <h1>Welcome, {p.name.split(" ")[0]}</h1>
              </div>
              <a className="button primary" href="/practice">
                Practice interview <ArrowRight size={16} />
              </a>
            </div>
            <nav>
              {[
                "Overview",
                "Skills",
                "Interviews",
                "Resources",
                "Settings",
              ].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => select(t)}
                >
                  {t}
                </button>
              ))}
            </nav>
            {pendingId && sessionStorage.getItem(pendingId) && (
              <section>
                Attach your recent interview with the same verified email?{" "}
                <button
                  disabled={pending}
                  onClick={() =>
                    act(
                      "link",
                      { proof: sessionStorage.getItem(pendingId) },
                      () => sessionStorage.removeItem("pc.link"),
                    )
                  }
                >
                  Link report
                </button>
              </section>
            )}
            {guest.length > 0 && (
              <section>
                <b>{guest.length} guest exercises on this browser</b>
                <p>
                  Only import your own practice. This moves the saved scores,
                  study tasks and references into this account.
                </p>
                <button
                  disabled={pending}
                  onClick={() =>
                    act(
                      "save",
                      {
                        imported: true,
                        entries: guest.map((h, i) => ({
                          ...h,
                          id: "guest-" + h.date + "-" + i,
                        })),
                      },
                      () => {
                        localStorage.removeItem(localKey);
                        local([]);
                      },
                    )
                  }
                >
                  Import guest practice
                </button>
              </section>
            )}
            {tab === "Overview" && (
              <>
                <div className="metrics">
                  {[
                    [History, reports.length, "Interview reports"],
                    [Target, completed.length, "Drills completed"],
                    [
                      GraduationCap,
                      new Set(improved.map((h) => h.skill)).size,
                      "Skills improved",
                    ],
                    [Flame, streak, "Day streak · UTC"],
                  ].map(([Icon, value, label]: any) => (
                    <section key={label}>
                      <Icon size={19} />
                      <strong>{value}</strong>
                      {label}
                    </section>
                  ))}
                </div>
                <div className="studyGrid">
                  <section className="feature">
                    <small>YOUR NEXT STEP</small>
                    <h2>
                      {recent?.skill ||
                        priority?.skill ||
                        prefs.role ||
                        "SQL · Deduplication"}
                    </h2>
                    <p>
                      {recent?.lesson ||
                        priority?.study ||
                        "Explain one decision, get feedback and apply it to a second example."}
                    </p>
                    <button
                      className="primary"
                      onClick={() =>
                        recent
                          ? resume(recent, p.id)
                          : priority
                            ? resume(
                                {
                                  skill: priority.skill,
                                  goal: priority.study,
                                  links: priority.resources,
                                  days: last.drills,
                                  day: -1,
                                },
                                p.id,
                              )
                            : prefs.role
                              ? resume({ skill: prefs.role, day: -1 }, p.id)
                              : location.assign("/learn")
                      }
                    >
                      {recent ? "Resume reassessment" : "Start practice"}{" "}
                      <ArrowRight size={16} />
                    </button>
                  </section>
                  <section>
                    <small>LAST SEVEN DAYS · UTC</small>
                    <div className="calendar">
                      {Array.from({ length: 7 }, (_, i) =>
                        new Date(Date.now() - (6 - i) * 86400000)
                          .toISOString()
                          .slice(0, 10),
                      ).map((d) => (
                        <span
                          key={d}
                          title={d}
                          className={days.has(d) ? "activeDay" : ""}
                        >
                          {d.slice(-2)}
                        </span>
                      ))}
                    </div>
                    <b>Achievements</b>
                    <p>
                      {[
                        completed.length && "First reassessment",
                        improved.length && "Skill gain",
                        streak >= 3 && "Three-day streak",
                        reports.length && "Panel practice",
                      ]
                        .filter(Boolean)
                        .join(" · ") ||
                        "Finish a second example to earn your first badge."}
                    </p>
                  </section>
                </div>
                {last?.drills?.length > 0 && (
                  <section>
                    <h2>Seven-day practice plan</h2>
                    {last.drills.map((goal, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          resume(
                            {
                              skill: priority?.skill || "Communication",
                              goal,
                              day: i,
                              days: last.drills,
                              links: priority?.resources,
                            },
                            p.id,
                          )
                        }
                      >
                        {completed.some(
                          (h) => h.days?.[i] === goal && h.day === i,
                        )
                          ? "✓ "
                          : ""}
                        Day {i + 1} · {goal}
                      </button>
                    ))}
                  </section>
                )}
              </>
            )}
            {["Overview", "Skills"].includes(tab) && (
              <section>
                <h2>Skill progress</h2>
                {tab === "Skills" && <Radar completed={completed} />}
                <p>
                  First attempt and reassessment · practice scores out of 100
                </p>
                {!history.length && (
                  <a href="/learn">Try your first exercise →</a>
                )}
                {(tab === "Overview" ? history.slice(0, 4) : history).map(
                  (h) => (
                    <article key={h.id}>
                      <div>
                        <b>{h.skill}</b>
                        <p>
                          {new Date(h.date).toLocaleDateString()}{" "}
                          {h.imported ? "· Imported" : ""}
                        </p>
                      </div>
                      <div>
                        {h.scores.map((score, i) => (
                          <div className="bar" key={i}>
                            <progress
                              aria-label={i ? "Retry" : "First"}
                              value={score}
                              max={100}
                            />
                            {score}%
                          </div>
                        ))}
                      </div>
                      <div>
                        <button onClick={() => resume(h, p.id)}>
                          {h.next && h.scores.length === 1
                            ? "Continue"
                            : "Try again"}
                        </button>
                        {tab === "Skills" && h.scores.length === 2 && (
                          <button
                            onClick={() => {
                              const doc = window.open("", "_blank");
                              if (!doc) return;
                              doc.opener = null;
                              doc.document.title =
                                "PanelCoach practice completion";
                              const card =
                                doc.document.createElement("section");
                              card.style.cssText =
                                "border:6px double #08776a;padding:48px;margin:28px;text-align:center;font:18px/1.65 system-ui;color:#17344b";
                              for (const [tag, text] of [
                                ["small", "SARVAM PANELCOACH"],
                                ["h1", "Certificate of practice"],
                                ["h2", p.name],
                                [
                                  "p",
                                  "Completed two practice attempts in " +
                                    h.skill,
                                ],
                                ["strong", h.scores.join("% → ") + "%"],
                                ["p", new Date(h.date).toLocaleDateString()],
                                [
                                  "small",
                                  "Personal learning record · self-reported practice · no accredited qualification",
                                ],
                              ]) {
                                const line = doc.document.createElement(tag);
                                line.textContent = String(text);
                                card.appendChild(line);
                              }
                              doc.document.body.appendChild(card);
                              doc.print();
                            }}
                          >
                            Print certificate
                          </button>
                        )}
                      </div>
                    </article>
                  ),
                )}
              </section>
            )}
            {tab === "Interviews" && (
              <section>
                <h2>Interview history</h2>
                {!interviews.length && (
                  <p>New signed-in interviews will appear here.</p>
                )}
                {interviews.map((i) => (
                  <article key={i.id}>
                    <div>
                      <b>{i.title}</b>
                      <p>
                        {new Date(i.scheduled).toLocaleString()} ·{" "}
                        {i.demo ? "Self practice" : "Assigned"}
                      </p>
                    </div>
                    {i.report ? (
                      <>
                        <b>
                          {i.report.score == null
                            ? "Unrated"
                            : i.report.score + "/100"}
                        </b>
                        <a href={"/api/learner/pdf/" + i.id}>Download PDF</a>
                      </>
                    ) : (
                      i.status
                    )}
                  </article>
                ))}
              </section>
            )}
            {tab === "Resources" && (
              <section>
                <h2>Learning library</h2>
                <p>References from your drills and interview plans</p>
                {links.map((l: any) => (
                  <p key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      <BookOpen size={16} /> {l.title || l.url} ↗
                    </a>
                  </p>
                ))}
              </section>
            )}
            {tab === "Settings" && (
              <section>
                <h2>{p.name}</h2>
                <p>{p.email}</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    act("preferences", {
                      role: f.get("role"),
                      lang: f.get("lang"),
                      memory: f.has("memory"),
                    });
                  }}
                >
                  <label>
                    Target role
                    <input
                      name="role"
                      maxLength={100}
                      defaultValue={prefs.role}
                    />
                  </label>
                  <label>
                    Coach language
                    <select name="lang" defaultValue={prefs.lang}>
                      {[
                        "en-IN",
                        "hi-IN",
                        "ta-IN",
                        "te-IN",
                        "kn-IN",
                        "ml-IN",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="memory"
                      defaultChecked={prefs.memory}
                    />{" "}
                    Personalize tutor hints with my target role, previous
                    same-skill feedback and scores. Sarvam processes this
                    context.
                  </label>
                  <button className="primary" disabled={pending}>
                    Save preferences
                  </button>
                </form>
                <h2>Account and data</h2>
                <button onClick={exportData}>Download my data</button>
                <button
                  disabled={pending}
                  onClick={() => act("logout", { all: true })}
                >
                  Sign out everywhere
                </button>
                <button
                  disabled={pending}
                  onClick={() =>
                    confirm("Erase all synced drills and progress?") &&
                    act("clear")
                  }
                >
                  Clear drill history
                </button>
                <p>
                  Deletion removes your account, synced progress and
                  self-practice reports. Assigned interview records remain with
                  the administrator. Downloaded files and guest data stay on
                  this device.
                </p>
                <button
                  disabled={pending}
                  onClick={() =>
                    prompt("Type DELETE to permanently remove your account") ===
                      "DELETE" && act("delete", { confirm: "DELETE" })
                  }
                >
                  Delete account
                </button>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
export function AdminLearners() {
  const [rows, set] = useState(null),
    [q, search] = useState("");
  useEffect(() => {
    api("admin/learners")
      .then(set)
      .catch(() => set(false));
  }, []);
  if (!rows)
    return (
      <main>
        {rows === false ? "Could not load learners" : "Loading learners…"}
      </main>
    );
  const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  return (
    <main className="learnerAdmin">
      <h1>Learner management</h1>
      <p>
        {rows.length} accounts ·{" "}
        {
          rows.filter(
            (r) => Math.max(r.active, r.last_login) > Date.now() - 7 * 86400000,
          ).length
        }{" "}
        active in 7 days · {sum("completed")} of {sum("drills")} drills
        completed · ₹{sum("cost").toFixed(2)} estimated interview spend
      </p>
      <input
        type="search"
        placeholder="Find a learner by name or email"
        aria-label="Find a learner"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {rows
        .filter((r) =>
          (r.name + r.email).toLowerCase().includes(q.toLowerCase()),
        )
        .map((r) => (
          <section key={r.id}>
            <b>
              {r.name} · {r.email}
            </b>
            <p>
              {r.interviews} interviews · {r.completed}/{r.drills} drills
              completed ·{" "}
              {r.gain == null
                ? "No comparison"
                : r.gain.toFixed(1) + " point mean change"}{" "}
              · ₹{(r.cost || 0).toFixed(2)} est.
            </p>
            <small>Last login {new Date(r.last_login).toLocaleString()}</small>
          </section>
        ))}
    </main>
  );
}
