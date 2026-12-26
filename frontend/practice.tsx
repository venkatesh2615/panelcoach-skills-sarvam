import { useState, useEffect } from "react";
import { ArrowRight, FileText, PenLine } from "lucide-react";
import { api, Brand, Face, go } from "./shared";
import "./practice.css";
import { validEmail } from "../worker/validation.js";
import { studyLanguages } from "../worker/languages.js";

type Panel = {
  id: string;
  title: string;
  jd: string;
  enabled: boolean;
  panel: { id: string; name: string; role: string; skills: string }[];
  rubric: [string, number][];
};

export function RoleDescription({ jd }: { jd: string }) {
  const [summary, ...sections] = jd.split("\n\n");
  return (
    <>
      <p>{summary}</p>
      {sections.length > 0 && (
        <details style={{ marginBottom: 16 }}>
          <summary>Full job description</summary>
          {sections.map((section, i) => {
            const [title, ...body] = section.split("\n");
            return (
              <p key={i} style={{ whiteSpace: "pre-line" }}>
                <b>{title}</b>
                {body.length > 0 && (
                  <>
                    <br />
                    {body.join("\n")}
                  </>
                )}
              </p>
            );
          })}
        </details>
      )}
    </>
  );
}
export function CoachingLanguage() {
  return (
    <label>
      Study notes
      <select name="coachingLanguage" defaultValue="en-IN">
        <option value="en-IN">English</option>
        {Object.entries(studyLanguages as Record<string,string>).filter(([code]) => code !== "en-IN").map(([code, label]) => (
          <option key={code} value={code}>
            English + {label}
          </option>
        ))}
      </select>
    </label>
  );
}
function useRoles(admin = false) {
  const [list, setList] = useState<Panel[]>([]);
  const [error, fail] = useState("");
  useEffect(() => {
    api(admin ? "admin/panels" : "panels")
      .then((rows) => {
        setList(rows);
        if (!rows.length)
          fail("There are no practice roles available right now.");
      })
      .catch((e) => fail(e.message));
  }, [admin]);
  return { list, setList, error, fail };
}

export function Practice() {
  const { list, error, fail } = useRoles();
  const [id, choose] = useState("");
  const role = list.find((p) => p.id === id);
  const [pdf, upload] = useState(false);
  const [busy, wait] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [account,identify]=useState(null)
  useEffect(()=>{api("learner/me",undefined,"").then(p=>{const user=p||JSON.parse(sessionStorage.getItem("pc.guest")||"null");if(user){identify(p);setName(user.name);setEmail(user.email)}}).catch(()=>{})},[])
  useEffect(()=>{if(account&&list.length&&!id)choose(list.find(r=>r.title===JSON.parse(account.preferences).role)?.id||"")},[account,list])
  const [profile, setProfile] = useState("");
  const [consent, agree] = useState(false);
  const [pdfValid, setPdfValid] = useState(false);
  const ready =
    role &&
    name.trim() &&
    validEmail(email.trim()) &&
    consent &&
    (pdf ? pdfValid : profile.trim());
  async function checkFile(input: HTMLInputElement) {
    setPdfValid(false);
    fail("");
    const file = input.files?.[0];
    if (!file) return;
    const ok =
      file.size > 0 &&
      file.size <= 8000000 &&
      file.name.toLowerCase().endsWith(".pdf") &&
      (await file.slice(0, 5).text()) === "%PDF-";
    if (input.files?.[0] !== file || !input.isConnected) return;
    setPdfValid(ok);
    if (!ok) fail("Choose a valid PDF up to 8 MB.");
  }
  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !ready) return;
    const body = new FormData(e.currentTarget);
    const file = body.get("file");
    if (file instanceof File && file.size > 8000000) {
      fail("Choose a PDF up to 8 MB.");
      return;
    }
    wait(true);
    fail("");
    try {
      const result = await api("demo", body);
      go(result.link);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <div className="dark">
      <header>
        <Brand />
        <span className="badge">Self practice</span>
        <a href="/learner">My learning</a>
      </header>
      <main className="practice">
        <h1>Prepare for your interview</h1>
        {account&&<p>This practice report will be saved to <a href="/learner">My learning</a>.</p>}
        <div className="split">
          <section>
            <form onSubmit={start}>
              <fieldset disabled={busy}>
                <div className="identity">
                  <label>
                    Target role
                    <select
                      name="role"
                      value={id}
                      onChange={(e) => choose(e.target.value)}
                      required
                    >
                      <option value="" disabled>
                        {list.length ? "Choose a role" : "Loading roles…"}
                      </option>
                      {list.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <CoachingLanguage />
                </div>
                <div className="identity">
                  <label>
                    Full name
                    <input
                      name="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      name="email"
                      type="email"
                      value={email}
                      readOnly={!!account}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                    {email && !validEmail(email.trim()) && (
                      <small role="alert">
                        Enter a valid address like name@example.com.
                      </small>
                    )}
                  </label>
                </div>
                <div className="row">
                  <button
                    type="button"
                    aria-pressed={!pdf}
                    onClick={() => {
                      upload(false);
                      setPdfValid(false);
                      fail("");
                    }}
                  >
                    <PenLine />
                    Type or paste
                  </button>
                  <button
                    type="button"
                    aria-pressed={pdf}
                    onClick={() => upload(true)}
                  >
                    <FileText />
                    Upload PDF
                  </button>
                </div>
                {pdf && (
                  <label>
                    Résumé · PDF up to 8 MB
                    <input
                      type="file"
                      onChange={(e) => checkFile(e.currentTarget)}
                      accept="application/pdf,.pdf"
                      name="file"
                      required
                    />
                  </label>
                )}
                <label>
                  {pdf ? "Additional goals (optional)" : "Résumé or background"}
                  <textarea
                    name="profile"
                    value={profile}
                    onChange={(e) => setProfile(e.target.value)}
                    rows={pdf ? 2 : 3}
                    maxLength={20000}
                    required={!pdf}
                    placeholder="Describe your experience, projects, skills and what you want to practise."
                  />
                </label>
                {pdf && (
                  <small>
                    Sarvam Document AI reads your PDF when you continue.
                  </small>
                )}
                <label className="agreement">
                  <input
                    type="checkbox"
                    name="consent"
                    value="yes"
                    checked={consent}
                    onChange={(e) => agree(e.target.checked)}
                    required
                  />
                  I agree to Sarvam processing my details for coaching and
                  storage for admin review. Course searches use skill keywords
                  only.
                </label>
                {error && <p role="alert">{error}</p>}
                <button
                  className="primary full"
                  disabled={!ready || busy}
                  aria-live="polite"
                >
                  {busy
                    ? pdf
                      ? "Reading your résumé…"
                      : "Preparing your lobby…"
                    : "Continue to device checks"}
                  <ArrowRight />
                </button>
              </fieldset>
            </form>
          </section>
          <section className="role-preview" aria-live="polite">
            <h4>Your interview panel</h4>
            {role ? (
              <>
                <h2>{role.title}</h2>
                <RoleDescription key={role.id} jd={role.jd} />
                {role.panel.map((p) => (
                  <article key={p.id}>
                    <Face p={p} />
                    <div>
                      <b>
                        {p.name} · {p.role}
                      </b>
                      <small>{p.skills}</small>
                    </div>
                  </article>
                ))}
                <details>
                  <summary>Scoring criteria</summary>
                  {role.rubric.map(([k, w], i) => (
                    <div className="spread" key={i}>
                      <span>{k}</span>
                      <b>{w}%</b>
                    </div>
                  ))}
                </details>
              </>
            ) : (
              <>
                <h2>Bring a project you know well</h2>
                <p>
                  Choose a role to meet your panel. They’ll use your background
                  and the role requirements to ask about your decisions.
                </p>
                <h4>Make your answer count</h4>
                <p>
                  Describe the challenge, your contribution and one measurable
                  result. Explain a trade-off. Leave out confidential details
                  and passwords.
                </p>
                <h4>After the interview</h4>
                <p>
                  Review feedback by question, open suggested courses and
                  download a seven-day practice plan. Skipped questions are
                  unscored.
                </p>
              </>
            )}
            <details>
              <summary>How to join and answer</summary>
              <p>
                Use a computer with a camera, microphone and full-monitor
                sharing. Close private windows first. Pause to think, then say
                “Submit answer”. Ask for a repeat or clarification without
                losing your draft. End early for feedback on available evidence.
              </p>
            </details>
          </section>
        </div>
      </main>
    </div>
  );
}

export function PanelAdmin() {
  const { list, setList, error, fail } = useRoles(true);
  const [selected, select] = useState("");
  const [busy, wait] = useState(false);
  const [notice, show] = useState("");
  const role = list.find((p) => p.id === selected) ?? list[0];
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const payload = {
      id: role.id,
      title: data.get("title"),
      jd: data.get("jd"),
      enabled: data.has("enabled"),
      panel: role.panel.map((_, i) => ({
        role: data.get("role" + i),
        skills: data.get("skills" + i),
      })),
      rubric: role.rubric.map((_, i) => [
        data.get("criterion" + i),
        Number(data.get("weight" + i)),
      ]),
    };
    wait(true);
    fail("");
    show("");
    try {
      const result = await api("admin/panels", payload);
      setList(list.map((p) => (p.id === result.id ? result : p)));
      show("Saved. New practice sessions will use these settings.");
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="practice">
      <h1>Practice panels</h1>
      <p>
        Manage the roles learners can choose before device checks. Each panel
        has three interviewers with five questions each.
      </p>
      {role && (
        <>
          <label>
            Role library · {list.filter((p) => p.enabled).length} published
            <select
              disabled={busy}
              value={role.id}
              onChange={(e) => {
                select(e.target.value);
                show("");
                fail("");
              }}
            >
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                  {p.enabled ? "" : " (hidden)"}
                </option>
              ))}
            </select>
          </label>
          <form key={role.id} onSubmit={save} onChange={() => show("")}>
            <fieldset disabled={busy}>
              <div className="split">
                <div>
                  <section>
                    <label>
                      Target role
                      <input
                        name="title"
                        defaultValue={role.title}
                        required
                        maxLength={100}
                      />
                    </label>
                    <label>
                      Job requirements
                      <textarea
                        name="jd"
                        rows={10}
                        defaultValue={role.jd}
                        required
                        maxLength={5000}
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="enabled"
                        defaultChecked={role.enabled}
                      />{" "}
                      Show in self practice
                    </label>
                  </section>
                  <section>
                    <h4>Scoring weights · total 100%</h4>
                    {role.rubric.map(([label, w], i) => (
                      <div className="row" key={i}>
                        <input
                          name={"criterion" + i}
                          aria-label={"Criterion " + (i + 1)}
                          defaultValue={label}
                          required
                          maxLength={90}
                        />
                        <input
                          name={"weight" + i}
                          aria-label={"Weight " + (i + 1)}
                          type="number"
                          min={1}
                          max={100}
                          defaultValue={w}
                          required
                        />
                        %
                      </div>
                    ))}
                  </section>
                </div>
                <div>
                  {role.panel.map((p, i) => (
                    <section key={p.id}>
                      <div className="row">
                        <Face p={p} />
                        <b>{p.name}</b>
                      </div>
                      <label>
                        Interviewer role
                        <input
                          name={"role" + i}
                          required
                          maxLength={90}
                          defaultValue={p.role}
                        />
                      </label>
                      <label>
                        Expertise
                        <input
                          name={"skills" + i}
                          required
                          maxLength={240}
                          defaultValue={p.skills}
                        />
                      </label>
                    </section>
                  ))}
                </div>
              </div>
              <button className="primary">
                {busy ? "Saving…" : "Save panel"}
              </button>
              <p role="status">{notice}</p>
            </fieldset>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
