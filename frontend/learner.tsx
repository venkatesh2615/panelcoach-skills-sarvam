import AskAI from "./AskAI";
import { useI18n } from "./i18n/I18nProvider";
import { LanguagePicker } from "./i18n/LanguagePicker";
import { Entry } from "./entry";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  GraduationCap,
  BookOpen,
  Flame,
  Target,
  History,
  LogOut,
  UserRound,
  FileText,
  PlaySquare,
  Trash2,
} from "lucide-react";
import { api, Brand, Face } from "./shared";
import { voices } from "../worker/catalog.js";
import { studyLanguages } from "../worker/languages.js";
import { languageLabel } from "./languageLabels";
import {
  clearGuestSources,
  deleteGuestSource,
  dueForRecall,
  readGuestHistory,
  readGuestSources,
  type SourcePacket,
} from "./sourceStore";
import "./learner.css";
const load = () => api("learner/dashboard", undefined, "");
const localKey = "pc.study.v1";
function resume(item, owner) {
  sessionStorage.setItem("pc.lesson", JSON.stringify({ ...item, owner }));
  location.assign("/learn?lesson");
}
const safe = (l) =>
  /^https:\/\/(www\.)?(youtube\.com|coursera\.org|freecodecamp\.org|nptel\.ac\.in)\//i.test(
    l.url,
  );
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
  const { t } = useI18n();
  const [data, set] = useState<any>(),
    [notice, note] = useState(""),
    [tab, select] = useState("Overview"),
    [guest, local] = useState<any[]>([]),
    [guestProfile, setGuestProfile] = useState<{ name: string; email: string } | null>(null),
    [sources, setSources] = useState<SourcePacket[]>([]),
    [pending, wait] = useState(false);
  useEffect(() => {
    let gp: { name: string; email: string } | null = null;
    try {
      gp = JSON.parse(sessionStorage.getItem("pc.guest") || "null");
    } catch {}
    setGuestProfile(gp);
    local(readGuestHistory());
    api("learner/me", undefined, "")
      .then((me) => {
        if (!me) {
          setSources(readGuestSources());
          return null;
        }
        sessionStorage.removeItem("pc.guest");
        sessionStorage.removeItem("pc.gap");
        setGuestProfile(null);
        api("sources", undefined, "")
          .then((rows) => {
            if (Array.isArray(rows)) setSources(rows);
          })
          .catch(() => {});
        return load();
      })
      .then(set)
      .catch(() =>
        note("Can’t reach your learning workspace. Refresh to retry."),
      );
  }, []);
  const isGuest = data === null && !!guestProfile;
  const ownerId = isGuest ? undefined : data?.profile?.id;
  const p =
    data?.profile ||
    (isGuest
      ? {
          id: "guest",
          name: guestProfile!.name,
          email: guestProfile!.email,
          picture: "",
          preferences: "{}",
        }
      : null),
    history = data?.history || (isGuest ? guest : []),
    interviews = data?.interviews || [],
    prefs = (() => {
      try {
        return JSON.parse(p?.preferences || "{}");
      } catch {
        return {};
      }
    })();
  const completed = history.filter((h) => h.scores?.length === 2),
    improved = completed.filter((h) => h.scores[1] > h.scores[0]);
  const recalls = dueForRecall(history);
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
        sessionStorage.removeItem("pc.guest");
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
  function endGuestSession() {
    sessionStorage.removeItem("pc.guest");
    sessionStorage.removeItem("pc.gap");
    sessionStorage.removeItem("pc.lesson");
    location.replace("/");
  }
  async function removeSource(id: string) {
    if (isGuest) {
      setSources(deleteGuestSource(id));
      return;
    }
    try {
      await api("sources/" + encodeURIComponent(id), undefined, "", "DELETE");
      setSources((prev) => prev.filter((s) => s.id !== id));
    } catch (e: any) {
      note(e.message || "Could not delete source.");
    }
  }
  function openSource(s: SourcePacket) {
    sessionStorage.setItem(
      "pc.lesson",
      JSON.stringify({
        skill: s.title,
        goal: `Study ${s.title} using grounded quotes from the ${s.kind}.`,
        sourceId: s.id,
        sourceKind: s.kind,
        day: -1,
      }),
    );
    location.assign("/learn?source=" + encodeURIComponent(s.id));
  }
  function exportData() {
    const payload = isGuest
      ? { profile: p, history, sources }
      : { ...data, sources };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    );
    a.download = "PanelCoach-learning.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const tabs = [
                ["Overview", t("dash.tabOverview")],
                ["Sources", t("dash.tabSources")],
                ["Skills", t("dash.tabProgress")],
                ["Interviews", t("dash.tabInterviews")],
                ["Resources", "Resources"],
                ["Settings", t("dash.tabSettings")],
              ];
  const nextLesson = recent || (priority && {
    skill: priority.skill,
    goal: priority.study,
    links: priority.resources,
    days: last.drills,
    interview: reports[0].id,
    day: -1,
  });
  if (data === null && !isGuest) return <Entry />;
  return (
    <div className="dark journey dashboardPage">
      <header>
        <Brand />
        <LanguagePicker />
        <details className="accountMenu">
          <summary aria-label="Account"><UserRound size={18} /></summary>
          <div>
            <strong>{p?.name}</strong>
            <a href="/tour">{t("home.watchDemo")}</a>
        {isGuest && (
          <>
            <span className="guestModePill">{t("dash.guestPill")}</span>
            <a className="button" href="/api/auth/google">
              {t("dash.signInSync")}
            </a>
            <button onClick={endGuestSession}>{t("dash.endGuest")}</button>
          </>
        )}
        {p && !isGuest && <a href="/admin">{t("common.admin")}</a>}
        {p && !isGuest && (
          <button disabled={pending} onClick={() => act("logout")}>
            <LogOut size={15} />
            {t("common.signOut")}
          </button>
        )}
          </div>
        </details>
        {p && <AskAI surface={isGuest?"guide":"learner"} owner={isGuest?undefined:p.id}/>}
      </header>
      <main>
        {notice && <p role="status">{notice}</p>}
        {data === undefined ? (
          notice ? (
            <button onClick={() => location.reload()}>Try again</button>
          ) : (
            "Loading workspace…"
          )
        ) : !p ? (
          <Entry />
        ) : (
          <>
            <div className="welcome dashWelcome">
              {nextLesson ? <>
                <div>
                  <h1>Continue · {nextLesson.skill}</h1>
                  <p>{recent ? `First attempt · ${recent.scores[0]}%` : priority.study}</p>
                </div>
                <button className="primary" onClick={() => resume(nextLesson, ownerId)}>Resume <ArrowRight size={16} /></button>
              </> : <h1>{t("dash.choose")}</h1>}
            </div>
            <section className="coachHub" aria-label={t("dash.welcomeSub")}>
              <a className="coachCard tone-teal" href="/practice">
                <div className="coachArt portraits" aria-hidden="true">
                  {["p0", "p1", "p3"].map(id => <Face key={id} p={{ id }} size={48} />)}
                </div>
                <h2>{t("dash.heroTitlePanel")}</h2>
                <p>{t("dash.heroDescPanel")}</p>
                <span className="coachCta">{t("dash.heroCtaPanel")} <ArrowRight size={15} /></span>
              </a>
              <a className="coachCard tone-amber" href="/docs/new">
                <div className="coachArt pageArt" aria-hidden="true">
                  <span><i /><i /><i /><i /></span>
                </div>
                <h2>{t("dash.heroTitleDoc")}</h2>
                <p>{t("dash.heroDescDoc")}</p>
                <span className="coachCta">{t("dash.heroCtaDoc")} <ArrowRight size={15} /></span>
              </a>
              <a className="coachCard tone-emerald" href="/video/new">
                <div className="coachArt waveformArt" aria-hidden="true">
                  {[12,22,34,18,25,12,28,40,30,14,21,32,16,24,12,30,24,16,10].map((height,i) =>
                    <i key={i} style={{height}} />)}
                  <span>02:14</span>
                </div>
                <h2>{t("dash.heroTitleVideo")}</h2>
                <p>{t("dash.heroDescVideo")}</p>
                <span className="coachCta">{t("dash.heroCtaVideo")} <ArrowRight size={15} /></span>
              </a>
            </section>
            <select className="sectionPicker" aria-label="Dashboard section" value={tab} onChange={e => select(e.target.value)}>
              {tabs.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <nav aria-label="Dashboard sections">
              {tabs.map(([tabKey, tabLabel]) => (
                <button
                  key={tabKey}
                  aria-pressed={tab === tabKey}
                  onClick={() => select(tabKey)}
                >
                  {tabLabel}
                  {tabKey === "Sources" && sources.length > 0 ? ` (${sources.length})` : ""}
                </button>
              ))}
            </nav>
            {!isGuest && pendingId && sessionStorage.getItem(pendingId) && (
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
            {!isGuest && guest.length > 0 && (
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
                {recalls.length > 0 && (
                  <section className="recallStrip">
                    <small>DUE FOR RECALL · RESTED &gt;= 8 HOURS</small>
                    <h2>Check what stuck from earlier sessions</h2>
                    <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                      {recalls.map((h) => (
                        <button
                          key={h.id || h.skill}
                          onClick={() => resume(h, isGuest ? undefined : p.id)}
                        >
                          {h.skill} · {h.lastScore}% → Retry
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {(reports.length + sources.length + history.length > 0) && <div className="metrics">
                  {[
                    [History, reports.length + sources.length, t("dash.kpiSources")],
                    [Target, completed.length, t("dash.kpiDrills")],
                    [
                      GraduationCap,
                      new Set(improved.map((h) => h.skill)).size,
                      t("dash.kpiImproved"),
                    ],
                    [Flame, streak, t("dash.kpiStreak")],
                  ].map(([Icon, value, label]: any) => (
                    <section key={label}>
                      <Icon size={19} />
                      <strong>{value}</strong>
                      {label}
                    </section>
                  ))}
                </div>}
                {(reports.length > 0 || sources.length > 0) && (
                  <section aria-label="Learning mix">
                    <small>COACHING MIX</small>
                    {(() => {
                      const nPanel = reports.length;
                      const nDoc = sources.filter((s) => s.kind === "document").length;
                      const nVid = sources.filter((s) => s.kind === "video").length;
                      const tot = Math.max(1, nPanel + nDoc + nVid);
                      return (
                        <>
                          <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", background: "#0e1d2b", marginBlock: "10px 8px" }}>
                            {nPanel > 0 && <div style={{ width: `${(nPanel / tot) * 100}%`, background: "#2dd4bf" }} title={`Panel: ${nPanel}`} />}
                            {nDoc > 0 && <div style={{ width: `${(nDoc / tot) * 100}%`, background: "#fbbf24" }} title={`Document: ${nDoc}`} />}
                            {nVid > 0 && <div style={{ width: `${(nVid / tot) * 100}%`, background: "#34d399" }} title={`Video: ${nVid}`} />}
                          </div>
                          <div className="row" style={{ gap: 16, fontSize: 12.5, color: "var(--pc-muted)", flexWrap: "wrap" }}>
                            <span><b style={{ color: "#2dd4bf" }}>●</b> Panel ({nPanel})</span>
                            <span><b style={{ color: "#fbbf24" }}>●</b> Document ({nDoc})</span>
                            <span><b style={{ color: "#34d399" }}>●</b> Video ({nVid})</span>
                          </div>
                        </>
                      );
                    })()}
                  </section>
                )}
                <div className="studyGrid">
                  <section className="feature">
                    <small>YOUR NEXT STEP</small>
                    <h2>
                      {recent?.skill ||
                        priority?.skill ||
                        prefs.role ||
                        "Choose a skill"}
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
                          ? resume(recent, ownerId)
                          : priority
                            ? resume(
                                {
                                  skill: priority.skill,
                                  goal: priority.study,
                                  links: priority.resources,
                                  days: last.drills,interview:reports[0].id,
                                  day: -1,
                                },
                                ownerId,
                              )
                            : prefs.role
                              ? resume({ skill: prefs.role, day: -1 }, ownerId)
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
                    <h2>Train an interview gap</h2>
                    <div className="row">{last.priorities?.map((v,i)=><button key={i} onClick={()=>resume({skill:v.skill,goal:v.study,links:v.resources,days:last.drills,day:-1,interview:reports[0].id},ownerId)}>{v.skill}</button>)}</div>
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
                              days: last.drills,interview:reports[0].id,
                              links: priority?.resources,
                            },
                            ownerId,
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
                        <button onClick={() => resume(h, ownerId)}>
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
                        <button onClick={()=>resume({interview:i.id,skill:"",day:-1},ownerId)}>Choose a skill</button>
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
            {tab === "Sources" && (
              <section>
                <h2>Saved documents &amp; videos</h2>
                <p>
                  {isGuest
                    ? "Stored privately in this browser. Sign in anytime to sync across devices."
                    : "Page- and timestamp-indexed study packs stored with your account."}
                </p>
                {!sources.length && (
                  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                    <a className="button" href="/docs/new">Upload a document →</a>
                    <a className="button" href="/video/new">Add a YouTube link →</a>
                  </div>
                )}
                {sources.map((s) => (
                  <article key={s.id} style={{ alignItems: "center" }}>
                    <div className="row" style={{ gap: 12, alignItems: "center" }}>
                      {s.meta?.videoId ? (
                        <img
                          src={`https://i.ytimg.com/vi/${s.meta.videoId}/default.jpg`}
                          alt=""
                          style={{ width: 72, height: 48, objectFit: "cover", borderRadius: 8, flexShrink: 0 }}
                        />
                      ) : (
                        <div className="coachCardIcon" style={{ width: 42, height: 42, flexShrink: 0 }}>
                          {s.kind === "document" ? <FileText size={18} /> : <PlaySquare size={18} />}
                        </div>
                      )}
                      <div>
                        <b>{s.title}</b>
                        <p>
                          {s.kind === "document" ? "Document" : "Video"} ·{" "}
                          {s.chunks?.length || 0} passages ·{" "}
                          {s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : ""}
                        </p>
                      </div>
                    </div>
                    <div className="sourceKindTag">{s.meta?.ingestMethod || s.kind}</div>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="primary" onClick={() => openSource(s)}>
                        Coach <ArrowRight size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${s.title}`}
                        onClick={() => removeSource(s.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
            {tab === "Settings" && (
              <section>
                <h2>{p.name}</h2>
                <p>{p.email}</p>
                {isGuest ? (
                  <>
                    <p>
                      You are exploring in guest mode. Your drills and saved
                      documents/videos stay in this browser.
                    </p>
                    <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                      <a className="button primary" href="/api/auth/google">
                        Sign in with Google to sync
                      </a>
                      <button onClick={exportData}>Download my data</button>
                      <button
                        onClick={() => {
                          if (confirm("Clear all guest drills and sources in this browser?")) {
                            localStorage.removeItem(localKey);
                            clearGuestSources();
                            local([]);
                            setSources([]);
                            note("Guest data cleared.");
                          }
                        }}
                      >
                        Clear guest data
                      </button>
                    </div>
                  </>
                ) : (
                <>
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
                    <select name="lang" defaultValue={prefs.lang || "en-IN"}>
                      {Object.keys(voices).map((v) => {
                        const name = (studyLanguages as Record<string, string>)[v] || v;
                        return (
                          <option key={v} value={v}>
                            {languageLabel(name)} · {v}
                          </option>
                        );
                      })}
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
                </>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
export function AdminLearners() {
  const [rows, set] = useState<any[] | null | false>(null),
    [q, search] = useState(""),
    [sort, setSort] = useState<"recent" | "interviews" | "drills" | "gain" | "cost">("recent");
  useEffect(() => {
    api("admin/learners")
      .then(set)
      .catch(() => set(false));
  }, []);
  if (!rows)
    return (
      <main className="learnerAdmin" style={{ padding: 32 }}>
        {rows === false ? "Could not load learners." : "Loading learners…"}
      </main>
    );
  const sum = (k: string) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const active7 = rows.filter(
    (r) => Math.max(r.active || 0, r.last_login || 0) > Date.now() - 7 * 86400000,
  ).length;
  const filtered = rows
    .filter((r) => (r.name + " " + r.email).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort === "interviews") return (b.interviews || 0) - (a.interviews || 0);
      if (sort === "drills") return (b.completed || 0) - (a.completed || 0);
      if (sort === "gain") return (b.gain ?? -999) - (a.gain ?? -999);
      if (sort === "cost") return (b.cost || 0) - (a.cost || 0);
      return (b.last_login || 0) - (a.last_login || 0);
    });

  function exportCsv() {
    const head = ["Name", "Email", "Interviews", "CompletedDrills", "TotalDrills", "MeanGain", "EstSpendINR", "LastLogin"];
    const body = filtered.map((r) => [
      r.name,
      r.email,
      r.interviews || 0,
      r.completed || 0,
      r.drills || 0,
      r.gain == null ? "" : r.gain.toFixed(1),
      (r.cost || 0).toFixed(2),
      r.last_login ? new Date(r.last_login).toISOString() : "",
    ]);
    const csv = [head, ...body]
      .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "panelcoach-learners.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  return (
    <main className="learnerAdmin">
      <div className="admPaneHeader">
        <div className="admTitleRow">
          <div>
            <h1>Learner management</h1>
            <p>Track account activity, paired drill progress, mean score gain, and estimated spend.</p>
          </div>
          <button type="button" className="admBtn" onClick={exportCsv} disabled={!filtered.length}>
            Export CSV
          </button>
        </div>
        <div className="admKpiStrip">
          <div className="admKpiCard">
            <div className="row">Total accounts</div>
            <strong>{rows.length}</strong>
            <small>Signed-in learners</small>
          </div>
          <div className="admKpiCard">
            <div className="row">Active (7 days)</div>
            <strong>{active7}</strong>
            <small>{rows.length ? Math.round((active7 * 100) / rows.length) : 0}% of cohort</small>
          </div>
          <div className="admKpiCard">
            <div className="row">Drills completed</div>
            <strong>{sum("completed")}</strong>
            <small>of {sum("drills")} started</small>
          </div>
          <div className="admKpiCard">
            <div className="row">Est. spend</div>
            <strong>₹{sum("cost").toFixed(2)}</strong>
            <small>Pre-tax interview usage</small>
          </div>
        </div>
        <div className="admFilterStrip">
          <input
            type="search"
            placeholder="Find learner by name or email…"
            aria-label="Find a learner"
            value={q}
            onChange={(e) => search(e.target.value)}
            style={{ flex: 1, margin: 0, height: 34 }}
          />
          <select
            aria-label="Sort learners"
            value={sort}
            onChange={(e) => setSort(e.target.value as any)}
            style={{ width: 180, margin: 0, height: 34 }}
          >
            <option value="recent">Sort: Last login</option>
            <option value="interviews">Sort: Most interviews</option>
            <option value="drills">Sort: Most drills</option>
            <option value="gain">Sort: Highest gain</option>
            <option value="cost">Sort: Highest spend</option>
          </select>
        </div>
      </div>

      <div className="admScrollBody" style={{ display: "flex", flexDirection: "column" }}>
        <div className="admLedgerCard">
          {!filtered.length ? (
            <div style={{ padding: 36, textAlign: "center", color: "#64748b" }}>
              {!rows.length
                ? "No learner accounts are visible in this view yet. Sign in as the workspace owner to review cohort metrics."
                : "No learners match your search."}
            </div>
          ) : (
            <div className="admTableWrap">
              <table className="admTable">
                <thead>
                  <tr>
                    <th>Learner</th>
                    <th>Interviews</th>
                    <th>Drills completed</th>
                    <th>Mean gain</th>
                    <th>Est. spend</th>
                    <th>Last login</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const isActive =
                      Math.max(r.active || 0, r.last_login || 0) > Date.now() - 7 * 86400000;
                    const pct = r.drills ? Math.round(((r.completed || 0) * 100) / r.drills) : 0;
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className="row" style={{ gap: 10 }}>
                            <div
                              className="face"
                              style={{
                                width: 32,
                                height: 32,
                                fontSize: 12,
                                background: isActive ? "#0f766e" : "#64748b",
                              }}
                            >
                              {String(r.name || "?").slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <b style={{ fontSize: 13 }}>{r.name}</b>
                              <small>{r.email}</small>
                            </div>
                          </div>
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>{r.interviews || 0}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <span className="admProgBar">
                            <i style={{ width: pct + "%" }} />
                          </span>
                          <small style={{ display: "inline" }}>
                            {r.completed || 0}/{r.drills || 0}
                          </small>
                        </td>
                        <td>
                          {r.gain == null ? (
                            <span style={{ color: "#94a3b8" }}>—</span>
                          ) : (
                            <span className={"admPill " + (r.gain > 0 ? "teal" : "amber")}>
                              {r.gain > 0 ? "+" : ""}
                              {r.gain.toFixed(1)} pts
                            </span>
                          )}
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>
                          ₹{(r.cost || 0).toFixed(2)}
                        </td>
                        <td>
                          <small>{r.last_login ? new Date(r.last_login).toLocaleString() : "—"}</small>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
