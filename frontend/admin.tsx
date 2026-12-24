import {AdminLearners} from "./learner"
import { Learning, Breakdown } from "./learning";
import { useState as state, useEffect, useRef } from "react";
import {
  Users,
  CalendarPlus,
  ClipboardList,
  Play,
  Plus,
  LogOut,
  Send,
  ArrowUp,
  Trash2,
  Download,
} from "lucide-react";
import { api, Brand, Face, path, download, Wave } from "./shared";
import { PanelAdmin, RoleDescription, CoachingLanguage } from "./practice";
import { UsersRound } from "lucide-react";
const links = [
  ["/admin/personas", "Persona library", Users],
  ["/admin/panels", "Practice panels", UsersRound],
  ["/admin/interviews/new", "New interview", CalendarPlus],
  ["/admin/reviews", "Reviews & audits", ClipboardList],
  ["/admin/learners", "Learners", Users],
] as const;
const show = (e) => alert(e.message);
export default function Admin() {
  const [data, set] = state<any>(),
    [key, enter] = state(""),
    [err, error] = state("");
  useEffect(() => {
    if (sessionStorage.admin)
      Promise.all([api("admin/personas"), api("health")])
        .then(([a, h]) => set({ ...a, ...h }))
        .catch((e) => error(e.message));
  }, []);
  if (!sessionStorage.admin)
    return (
      <main className="login">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              sessionStorage.admin = (await api("admin/login", {}, key)).token;
              location.reload();
            } catch {
              error("Check your administrator key.");
            }
          }}
        >
          <Brand />
          <h2>Admin workspace</h2>
          <label>
            Administrator key
            <input
              type="password"
              required
              value={key}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <button className="primary">Sign in</button>
          <p>{err}</p>
        </form>
      </main>
    );
  return (
    <div className="admin">
      <aside>
        <Brand />
        {links.map(([to, label, Icon]) => (
          <a
            key={to}
            href={to}
            className={
              path === to ||
              (label.startsWith("Reviews") && path.endsWith("review"))
                ? "selected"
                : ""
            }
          >
            <Icon />
            {label}
          </a>
        ))}
        <button
          onClick={() => {
            sessionStorage.removeItem("admin");
            location.reload();
          }}
        >
          <LogOut />
          Sign out
        </button>
      </aside>
      <div className="workspace">
        <div className="crumb">
          Admin workspace　 /　{" "}
          {path === "/admin/panels"
            ? "Practice panels"
            : path.includes("personas")
              ? "Persona library"
              : path.endsWith("new")
                ? "New interview"
                : path==="/admin/learners"?"Learners":"Reviews & audits"}
        </div>
        {!data ? (
          err || "Loading…"
        ) : path === "/admin/panels" ? (
          <PanelAdmin />
        ) : path.endsWith("new") ? (
          <Builder data={data} />
        ) : path.includes("persona") ? (
          <Library data={data} set={set} />
        ) : (
          path==="/admin/learners"?<AdminLearners/>:<Reviews />
        )}
      </div>
    </div>
  );
}
function Library({ data, set }) {
  const [q, search] = state(""),
    [p, edit] = state<any>(null),
    [playing, play] = state(""),
    audio = useRef<HTMLAudioElement>();
  const update = (k, v) => edit({ ...p, [k]: v });
  async function preview(profile) {
    audio.current?.pause();
    try {
      play(profile.name);
      const { audios } = await api("admin/voice-preview", profile);
      const a = (audio.current = new Audio(
        "data:audio/wav;base64," + audios[0],
      ));
      a.onended = () => play("");
      await a.play();
    } catch (e) {
      play("");
      show(e);
    }
  }
  return (
    <div className="library">
      <main>
        <h1>AI interviewer persona library</h1>
        <p>Configure your panel and preview Bulbul v4 Flash voices.</p>
        <div className="spread">
          <input
            type="search"
            placeholder="Search by name, role or skill"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <button
            className="primary"
            onClick={() =>
              edit({
                ...data.list[0],
                name: "",
                skills: "",
                role: "",
                id: crypto.randomUUID(),
              })
            }
          >
            <Plus /> Create persona
          </button>
        </div>
        <div className="cards">
          {data.list
            .filter((p) =>
              [p.name, p.role, p.skills]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
            )
            .map((x) => (
              <section key={x.id}>
                <button className="profile" onClick={() => edit(x)}>
                  <Face p={x} size={68} />
                  <div>
                    <h3>{x.name}</h3>
                    <p>
                      {x.role} · {x.years} yrs
                    </p>
                    <span className="badge">
                      {
                        ["Supportive", "Balanced", "Deep dive", "Strict"][
                          x.level - 1
                        ]
                      }
                    </span>
                    　{x.lang}
                  </div>
                </button>
                <div className="tags">
                  {x.skills.split(",").map((s, i) => (
                    <span key={i}>{s}</span>
                  ))}
                </div>
                <small>Bulbul v4 Flash · {x.voice}</small>
                <div className="row">
                  <Wave active={playing === x.name} />
                  <button onClick={() => preview(x)}>
                    <Play /> Preview voice
                  </button>
                  <button onClick={() => edit(x)}>Edit</button>
                </div>
              </section>
            ))}
        </div>
      </main>
      {p && (
        <form
          className="drawer"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              set({ ...data, ...(await api("admin/personas", p)) });
              edit(null);
            } catch (e) {
              show(e);
            }
          }}
        >
          <div className="spread">
            <h2>Persona & voice</h2>
            <button type="button" onClick={() => edit(null)}>
              ×
            </button>
          </div>
          {Object.entries({
            name: "Name",
            role: "Role / title",
            years: "Experience in years",
            skills: "Skills, separated by commas",
            gender: "Gender",
          }).map(([k, v]) => (
            <label key={k}>
              {v}
              <input
                required
                type={k === "years" ? "number" : "text"}
                value={p[k]}
                onChange={(e) => update(k, e.target.value)}
              />
            </label>
          ))}
          <label>
            Language
            <select
              value={p.lang}
              onChange={(e) =>
                edit({
                  ...p,
                  lang: e.target.value,
                  voice: data.voices[e.target.value][0],
                })
              }
            >
              {Object.keys(data.voices).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Voice
            <select
              value={p.voice}
              onChange={(e) => update("voice", e.target.value)}
            >
              {data.voices[p.lang].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Test phrase
            <input
              value={p.text || ""}
              onChange={(e) => update("text", e.target.value)}
            />
          </label>
          <button type="button" onClick={() => preview(p)}>
            <Play /> Test voice
          </button>
          <label>
            Strictness · {p.level}/4
            <input
              type="range"
              min="1"
              max="4"
              value={p.level}
              onChange={(e) => update("level", +e.target.value)}
            />
          </label>
          <button className="primary">Save changes</button>
        </form>
      )}
    </div>
  );
}
import { validEmail } from "../worker/validation.js";
function Builder({ data }) {
  const [custom, pick] = state(false),
    [role, choose] = state(""),
    [roles, list] = state<any[]>([]),
    [title, rename] = state(""),
    [name, identify] = state(""),
    [email, address] = state(""),
    [slot, schedule] = state(""),
    [delivery, deliver] = state("Email invitation");
  useEffect(() => {
    api("admin/panels")
      .then((r) => list(r.filter((x) => x.enabled)))
      .catch(show);
  }, []);
  const selected = roles.find((x) => x.id === role),
    emailing = delivery === "Email invitation";

  const usageIds = useRef<Record<string, string>>({});
  const [modes, mode] = state({ jd: "text", resume: "text" });
  const [panel, set] = state<any[]>(data.list.slice(0, 3)),
    [rubric, weights] = state<any[]>(data.rubric),
    [anchors, scale] = state<string[]>(data.anchors),
    [docs, save] = state({ jd: "", resume: "" }),
    [result, done] = state<any>(),
    [busy, wait] = state(false);
  const total = rubric.reduce((s, x) => s + x[1], 0);
  const people = custom ? panel : selected?.panel || [];
  const valid =
    name.trim() &&
    (!emailing || validEmail(email.trim())) &&
    new Date(slot).getTime() >= Date.now() - 900000 &&
    !Object.values(docs).includes("Parsing…") &&
    (modes.resume !== "pdf" || docs.resume.trim()) &&
    (custom
      ? title.trim() &&
        docs.jd.trim() &&
        docs.resume.trim() &&
        total === 100 &&
        rubric.every(([k]) => k.trim()) &&
        anchors.every((a) => a.trim())
      : selected);
  async function file(k, f) {
    if (!f) return;
    const b = new FormData();
    b.append("file", f);
    b.append("kind", k);
    save((d) => ({ ...d, [k]: "Parsing…" }));
    try {
      const r = await api("admin/parse", b);
      usageIds.current[k] = r.usageId;
      save((d) => ({ ...d, [k]: r.text }));
    } catch (e) {
      save((d) => ({ ...d, [k]: "" }));
      show(e);
    }
  }
  const upload = (k, t) => (
    <div className="doc">
      <b>{t}</b>
      <div className="row">
        {["text", "pdf"].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={modes[k] === m}
            disabled={docs[k] === "Parsing…"}
            onClick={() => {
              if (m === modes[k]) return;
              mode({ ...modes, [k]: m });
              save({ ...docs, [k]: "" });
            }}
          >
            {m === "text" ? "Type or paste" : "Upload PDF"}
          </button>
        ))}
      </div>
      {modes[k] === "text" ? (
        <>
          <textarea
            aria-label={t}
            required={custom || k === "jd"}
            rows={5}
            value={docs[k]}
            onChange={(e) => save({ ...docs, [k]: e.target.value })}
            placeholder={
              k === "jd"
                ? "Paste role requirements, responsibilities and skills…"
                : "Paste experience, projects, strengths and learning goals…"
            }
          />
          <small>No Document AI charge for pasted text.</small>
        </>
      ) : (
        <>
          <input
            type="file"
            aria-label={t + " PDF"}
            disabled={docs[k] === "Parsing…"}
            accept=".pdf"
            required
            onChange={(e) => file(k, e.target.files[0])}
          />
          {docs[k] && (
            <small>
              {docs[k] === "Parsing…"
                ? "Parsing…"
                : "✓ Document AI · " + docs[k].length + " characters"}
            </small>
          )}
        </>
      )}
    </div>
  );
  if (result)
    return (
      <main className="builder">
        <h1>{result.sent ? "Invitation sent" : "Invitation link ready"}</h1>
        <section role="status">
          <h3>
            {name} · {custom ? title : selected?.title}
          </h3>
          <p>
            {new Date(slot).toLocaleString()} ·{" "}
            {result.sent
              ? email
              : result.emailing
                ? "Email delivery failed. Share the link directly."
                : "Share this private link with the candidate."}
          </p>
          <input
            aria-label="Invitation link"
            readOnly
            value={result.link}
            onClick={(e) => e.currentTarget.select()}
          />
          <div className="row">
            <a className="button" href={path}>
              New invitation
            </a>
            <a
              className="button"
              href={"/admin/interviews/" + result.id + "/review"}
            >
              View interview
            </a>
          </div>
        </section>
      </main>
    );
  return (
    <main className="builder">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy || result) return;
          const f = Object.fromEntries(new FormData(e.currentTarget));
          wait(true);
          try {
            const created = await api("admin/interviews", {
              ...f,
              ...docs,
              name: name.trim(),
              email: emailing ? email.trim() : "",
              roleId: custom ? undefined : role,
              usageIds: usageIds.current,
              scheduled: new Date(String(f.scheduled)).getTime(),
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              recording: !!f.recording,
              panel,
              rubric,
              anchors,
            });
            done({ ...created, emailing });
          } catch (e) {
            show(e);
          } finally {
            wait(false);
          }
        }}
      >
        <h1>New interview</h1>
        <p>
          Choose a ready-made panel or configure an interview for one candidate.
        </p>
        <fieldset disabled={busy}>
          <div className="choices">
            {["Use existing role", "Create custom role"].map((title, i) => (
              <button
                type="button"
                key={title}
                aria-pressed={custom === !!i}
                onClick={() => pick(!!i)}
              >
                {i ? <Plus /> : <Users />}
                {title}
              </button>
            ))}
          </div>
          <div className="setup">
            <div>
              <section>
                <h3>Interview role</h3>
                {custom ? (
                  <>
                    <label>
                      Role title
                      <input
                        required
                        name="title"
                        value={title}
                        onChange={(e) => rename(e.target.value)}
                      />
                    </label>
                    {upload("jd", "Job description")}
                  </>
                ) : (
                  <>
                    <label>
                      Practice panel
                      <select
                        required
                        value={role}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">Choose a role…</option>
                        {roles.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    {selected && (
                      <RoleDescription key={selected.id} jd={selected.jd} />
                    )}
                  </>
                )}
              </section>
              <section>
                <h3>Candidate & invitation</h3>
                <div className="fields">
                  <label>
                    Candidate name
                    <input
                      required
                      maxLength={100}
                      name="name"
                      value={name}
                      onChange={(e) => identify(e.target.value)}
                    />
                  </label>
                  <label>
                    Delivery
                    <select
                      value={delivery}
                      onChange={(e) => deliver(e.target.value)}
                    >
                      <option>Email invitation</option>
                      <option>Link only</option>
                    </select>
                  </label>
                  {emailing && (
                    <label>
                      Email address
                      <input
                        type="email"
                        required
                        name="email"
                        value={email}
                        onChange={(e) => address(e.target.value)}
                      />
                      {email && !validEmail(email.trim()) && (
                        <small role="alert">Enter a valid email address.</small>
                      )}
                    </label>
                  )}
                  <label>
                    Interview time
                    <input
                      required
                      type="datetime-local"
                      name="scheduled"
                      value={slot}
                      onChange={(e) => schedule(e.target.value)}
                    />
                  </label>
                  <CoachingLanguage />
                </div>
                <small>
                  {Intl.DateTimeFormat().resolvedOptions().timeZone} · Join from
                  10 minutes before to 15 minutes after the start.
                </small>
                {slot && new Date(slot).getTime() < Date.now() - 900000 && (
                  <p role="alert">This join window has closed.</p>
                )}
                <details open={custom}>
                  <summary>
                    Learner background {custom ? "" : "(optional)"}
                  </summary>
                  <label>
                    Profile notes
                    <textarea
                      name="profile"
                      rows={2}
                      placeholder="Experience and learning goals"
                    />
                  </label>
                  {upload("resume", "Resume or learner background")}
                </details>
              </section>
              {custom && (
                <>
                  <h3>Panel order & question quotas</h3>
                  {panel.map((p, i) => (
                    <section className="sequence" key={p.id}>
                      <div className="spread">
                        <b>Sequence {i + 1}</b>
                        <div className="row">
                          {i > 0 && (
                            <button
                              type="button"
                              title="Move earlier"
                              onClick={() => {
                                const a = [...panel];
                                a.splice(i, 1);
                                a.splice(i - 1, 0, p);
                                set(a);
                              }}
                            >
                              <ArrowUp />
                            </button>
                          )}
                          {panel.length > 1 && (
                            <button
                              type="button"
                              title="Remove"
                              onClick={() => set(panel.filter((x) => x !== p))}
                            >
                              <Trash2 />
                            </button>
                          )}
                        </div>
                      </div>
                      <select
                        aria-label={"Panelist " + (i + 1)}
                        value={p.id}
                        onChange={(e) =>
                          set(
                            panel.map((x) =>
                              x === p
                                ? data.list.find((y) => y.id === e.target.value)
                                : x,
                            ),
                          )
                        }
                      >
                        {data.list.map((x) => (
                          <option
                            key={x.id}
                            disabled={panel.some(
                              (y) => y.id === x.id && y !== p,
                            )}
                            value={x.id}
                          >
                            {x.name}
                          </option>
                        ))}
                      </select>
                      <p>{p.role}</p>
                      <select
                        aria-label={"Quota " + (i + 1)}
                        value={p.quota}
                        onChange={(e) =>
                          set(
                            panel.map((x) =>
                              x === p ? { ...p, quota: +e.target.value } : x,
                            ),
                          )
                        }
                      >
                        {[5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n} questions
                          </option>
                        ))}
                      </select>
                    </section>
                  ))}
                  {panel.length < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        set([
                          ...panel,
                          data.list.find(
                            (x) => !panel.some((y) => y.id === x.id),
                          ),
                        ])
                      }
                    >
                      + Add panelist
                    </button>
                  )}

                  <h3 className="rubricHeading">
                    Scoring rubric · {total}% of 100%
                  </h3>
                  <section>
                    {rubric.map(([s, v], i) => (
                      <div key={i} className="weight">
                        <input
                          required
                          aria-label={"Criterion " + (i + 1)}
                          value={s}
                          onChange={(e) =>
                            weights(
                              rubric.map((x, j) =>
                                i === j ? [e.target.value, v] : x,
                              ),
                            )
                          }
                        />
                        <div className="row">
                          <input
                            type="range"
                            aria-label={s + " weight"}
                            value={v}
                            onChange={(e) =>
                              weights(
                                rubric.map((x, j) =>
                                  i === j ? [s, +e.target.value] : x,
                                ),
                              )
                            }
                          />
                          {v}%
                        </div>
                      </div>
                    ))}
                    Total weight · {total}% / 100%
                  </section>
                  <section>
                    <b>Question scoring anchors</b>
                    {anchors.map((s, i) => (
                      <label key={i} className="row">
                        {i + 1}
                        <textarea
                          rows={2}
                          value={s}
                          required
                          onChange={(e) =>
                            scale(
                              anchors.map((x, j) =>
                                i === j ? e.target.value : x,
                              ),
                            )
                          }
                        />
                      </label>
                    ))}
                  </section>
                </>
              )}
            </div>
            <div className="inviteSummary">
              <section>
                <h4>Invitation summary</h4>
                <h2>
                  {custom
                    ? title || "Custom role"
                    : selected?.title || "Select a role"}
                </h2>
                {(custom || selected) && (
                  <>
                    <p>
                      {people.length} panelists ·{" "}
                      {people.reduce((n, p) => n + p.quota, 0)} questions
                    </p>
                    {people.map((p) => (
                      <article key={p.id}>
                        <b>{p.name}</b>
                        <small>{p.role}</small>
                      </article>
                    ))}
                    <h4>Rubric · {custom ? total : 100}%</h4>
                    {(custom ? rubric : selected.rubric).map(([k, w], i) => (
                      <div className="pair" key={i}>
                        <span>{k}</span>
                        <b>{w}%</b>
                      </div>
                    ))}
                  </>
                )}
                <div>
                  <label>
                    <input
                      type="checkbox"
                      name="recording"
                      disabled={!data.recording}
                    />{" "}
                    {data.recording
                      ? "Record for 5 days"
                      : "Recording disabled · R2 unavailable"}
                  </label>
                  <p>
                    Camera, microphone, and full-monitor sharing are required
                    even when recording is off.
                  </p>
                </div>

                <button
                  className="primary"
                  disabled={busy || !!result || !valid}
                >
                  <Send />
                  {busy
                    ? "Creating…"
                    : emailing
                      ? "Send invitation"
                      : "Create link"}
                </button>
                {!valid && (
                  <small>
                    Complete the role, candidate and time
                    {custom ? " details, background and 100% rubric" : ""}.
                  </small>
                )}
              </section>
            </div>
          </div>
        </fieldset>
      </form>
    </main>
  );
}
import { Observability } from "./observability";
import { Dashboard, historyRows, sessionType } from "./dashboard";
function Reviews() {
  const [tab, select] = state(""),
    [error, fail] = state("");
  const [data, set] = state<any>(),
    video = useRef<HTMLVideoElement>(null),
    [loading, wait] = state(false);
  useEffect(() => {
    (path.endsWith("review") ? api(path.slice(1)) : historyRows())
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  if (error)
    return (
      <main role="alert">
        {error}
        <button onClick={() => location.reload()}>Try again</button>
      </main>
    );
  if (!data) return <main>Loading reviews…</main>;
  if (Array.isArray(data)) return <Dashboard data={data} />;
  const r = data.report,
    current = tab || (r ? "Scorecard" : "Profile & audit");
  const tabs = [
    ...(r
      ? ["Scorecard", "Conversation", ...(r.drills ? ["Learning plan"] : [])]
      : []),
    "Profile & audit",
    "Usage & logs",
  ];

  async function load() {
    wait(true);
    try {
      const parts = [];
      for (const u of data.video) {
        const res = await fetch(u);
        if (!res.ok) throw Error("Recording expired");
        parts.push(await res.blob());
      }
      video.current.src = URL.createObjectURL(
        new Blob(parts, { type: "video/webm" }),
      );
      await video.current.play();
    } catch (e) {
      show(e);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="reviewDetail">
      <a href="/admin/reviews">← Reviews & audits</a>
      <div className="spread">
        <h1>
          {data.config.name} · {data.config.title}
        </h1>
        {r && (
          <button className="primary" onClick={() => download(data.pdf)}>
            <Download /> Official PDF report
          </button>
        )}
      </div>
      <p>
        {r
          ? r.verdict + (r.score == null ? "" : " · " + r.score + "/100")
          : data.status}
      </p>
      <div className="row">
        <span className="badge">{sessionType(data.config)}</span>
        <span style={{ overflowWrap: "anywhere" }}>{data.config.email}</span>
        {data.config.inputMethod && (
          <small>Background · {data.config.inputMethod}</small>
        )}
      </div>
      <nav className="reviewTabs">
        {tabs.map((k) => (
          <button
            key={k}
            aria-pressed={current === k}
            onClick={() => select(k)}
          >
            {k}
          </button>
        ))}
      </nav>
      {current === "Usage & logs" && (
        <Observability
          data={data}
          refresh={() => api(path.slice(1)).then(set).catch(show)}
        />
      )}
      {current === "Profile & audit" && (
        <div>
          <section>
            <h4>Interview configuration</h4>
            <p>
              {new Date(data.config.scheduled).toLocaleString()} · {data.status}
            </p>
            {data.config.panel.map((p) => (
              <p key={p.id}>
                <b>{p.name}</b> · {p.role} · {p.quota} questions · {p.voice}
              </p>
            ))}
            {data.config.rubric.map(([k, w]) => (
              <span className="badge" key={k}>
                {k} · {w}%
              </span>
            ))}
          </section>
          <section>
            <h4>5-day screen & webcam audit</h4>
            {data.video.length ? (
              <>
                <video controls ref={video} />
                <button disabled={loading} onClick={load}>
                  {loading ? "Loading…" : "Load recording"}
                </button>
              </>
            ) : (
              <p>
                {data.config.recording
                  ? "Recording unavailable or expired"
                  : "Recording disabled"}
              </p>
            )}
            {[
              ...data.events,
              ...(r?.turns || []).filter((x) => x.intervention),
            ].map((x, i) => (
              <button
                key={i}
                onClick={() => {
                  if (video.current) video.current.currentTime = x.offset;
                }}
              >
                {x.offset}s · {x.label || x.intervention}
              </button>
            ))}
          </section>
          <section>
            <h4>Learner background</h4>
            <p>{data.config.profile}</p>
            <details>
              <summary>Resume</summary>
              <p>{data.config.resume}</p>
            </details>
            <details>
              <summary>Job requirements</summary>
              <p style={{ whiteSpace: "pre-line" }}>{data.config.jd}</p>
            </details>
          </section>
        </div>
      )}
      {current === "Learning plan" && <Learning r={r} />}
      {current === "Scorecard" && (
        <>
          <section>
            <Breakdown r={r} />
          </section>
          <section>
            <h4>Persona evaluations</h4>
            {r.panel.map((p) => (
              <div key={p.name}>
                <b>
                  {p.name} · {p.score}/5
                </b>
                <p>{p.feedback}</p>
              </div>
            ))}
          </section>
        </>
      )}
      {current === "Conversation" && (
        <section>
          <h4>
            Conversation · {r.turns.length}{" "}
            {r.turns.length === 1 ? "question" : "questions"}
          </h4>
          {!r.turns.length && <p>No answers were recorded.</p>}
          {r.turns.map((t, i) => (
            <details key={i} open={i === 0}>
              <summary>
                {i + 1}. {t.name} ·{" "}
                {t.score == null ? "Not scored" : t.score + "/5"}{" "}
                {t.intervention && " · Intervention"}
              </summary>
              <b>{t.question}</b>
              {t.clarifications?.map((q, j) => (
                <p key={j}>Clarification · {q}</p>
              ))}
              <p>{t.answer || "No response"}</p>
              {r.rubric?.[t.criterion]?.[0]} {t.feedback}
            </details>
          ))}
        </section>
      )}
    </main>
  );
}
