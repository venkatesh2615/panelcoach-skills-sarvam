import AskAI, {useAskDraft} from "./AskAI";
import { useI18n } from "./i18n/I18nProvider";
import { LanguagePicker } from "./i18n/LanguagePicker";
import { languageLabel } from "./languageLabels";
import { useState, useEffect } from "react";
import { ArrowRight, FileText, PenLine, Plus } from "lucide-react";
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
  const { lang: uiLang, t } = useI18n();
  const [val, setVal] = useState(uiLang || "en-IN");
  useEffect(() => {
    if (uiLang) setVal(uiLang);
  }, [uiLang]);
  return (
    <label>
      {t("practice.studyNotes")}
      <select name="coachingLanguage" value={val} onChange={(e) => setVal(e.target.value)}>
        <option value="en-IN">English</option>
        {Object.entries(studyLanguages as Record<string,string>).filter(([code]) => code !== "en-IN").map(([code, label]) => (
          <option key={code} value={code}>
            English + {languageLabel(label)}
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
        setList(Array.isArray(rows) ? rows : []);
        if (!Array.isArray(rows) || !rows.length)
          fail("There are no practice roles available right now.");
      })
      .catch((e) => fail(e.message));
  }, [admin]);
  return { list, setList, error, fail };
}

export function Practice() {
  const { t } = useI18n();
  const { list, error, fail } = useRoles();
  const [id, choose] = useState("");
  useAskDraft("practice",draft=>{if(list.some(p=>p.id===draft.roleId))choose(draft.roleId)});
  const role = list.find((p) => p.id === id);
  const [pdf, upload] = useState(false);
  const [busy, wait] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [editIdentity, setEditIdentity] = useState(true);
  const [guided, setGuided] = useState(false);
  const [account,identify]=useState(null)
  useEffect(()=>{api("learner/me",undefined,"").then(p=>{const user=p||JSON.parse(sessionStorage.getItem("pc.guest")||"null");if(user){identify(p);setName(user.name);setEmail(user.email);setEditIdentity(!user.name || !validEmail(user.email))}}).catch(()=>{})},[])
  useEffect(()=>{if(!account||!list.length||id)return;let prefRole="";try{prefRole=JSON.parse(account.preferences||"{}").role||"";}catch{}choose(list.find(r=>r.title===prefRole)?.id||"")},[account,list])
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
        <LanguagePicker />
        <span className="badge">{t("practice.eyebrow")}</span>
        <a href="/learner">{t("practice.backDash")}</a>
        <AskAI surface="practice" owner={account?.id}/>
      </header>
      <main className="practice">
        <h1>{t("practice.title")}</h1>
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
                        {list.length ? "Choose a role" : error ? "No roles available" : "Loading roles…"}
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
                {!editIdentity && <div className="identitySummary">
                  <span>{name} · {email}</span>
                  <button type="button" onClick={() => setEditIdentity(true)}>Edit</button>
                </div>}
                <div className="identity" hidden={!editIdentity}>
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
                <label>
                  Interview style
                  <select name="interviewMode" defaultValue="adaptive" onChange={e => setGuided(e.target.value === "guided")} aria-describedby="styleHint">
                    <option value="adaptive">
                      Adaptive interview
                    </option>
                    <option value="guided">
                      Guided demonstration
                    </option>
                  </select>
                </label>
                <small id="styleHint">{guided
                  ? "The specialist steps in at a planned point in the demonstration."
                  : "The panel adapts to your answers. A specialist may ask a follow-up."}</small>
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
                {!ready && !error && <small role="status">
                  {!role ? "Choose a role to continue." : !name.trim() || !validEmail(email.trim()) ?
                    "Enter your name and a valid email." : !(pdf ? pdfValid : profile.trim()) ?
                    (pdf ? "Choose a résumé PDF." : "Add your résumé or background.") :
                    "Confirm consent to continue."}
                </small>}
                <button
                  className="primary full"
                  disabled={!ready || busy}
                  aria-live="polite"
                >
                  {busy
                    ? pdf
                      ? "Reading your résumé…"
                      : "Preparing your lobby…"
                    : "Continue to device check"}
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
                Use a phone, tablet or computer with a camera and microphone. Screen sharing is optional. Close private windows first. Pause to think, then say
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

export function PanelAdmin({
  notify, data, onCount,
  onNavigate,
}: {
  data: { sandbox?: boolean; list: any[]; rubric: [string, number][] };
  onCount: (count: number) => void;
  notify?: (msg: string, kind?: "ok" | "err" | "info") => void;
  onNavigate?: (to: string) => void;
}) {
  const { list, setList, error, fail } = useRoles(true);
  const [selected, select] = useState("");
  const [search, setSearch] = useState("");
  const [pubFilter, setPubFilter] = useState<"all" | "published" | "hidden">("all");
  const [tab, setTab] = useState<"jd" | "panel" | "rubric">("jd");
  const [busy, wait] = useState(false);
  const [notice, show] = useState("");
  const [title, setTitle] = useState("");
  const [jd, setJd] = useState("");
  const [jdDoc, setJdDoc] = useState<{ name: string; text: string } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [panelDraft, setPanelDraft] = useState<any[]>([]);
  const [rubricDraft, setRubricDraft] = useState<[string, number][]>([]);

  const [draft, setDraft] = useState<Panel | null>(null);
  const role = draft ?? list.find((p) => p.id === selected) ?? list[0];

  function createPanel() {
    setDraft({
      id: crypto.randomUUID(), title: "", jd: "", enabled: false,
      panel: data.list.slice(0, 3), rubric: data.rubric,
    });
    setTab("jd");
  }

  function choose(id: string) {
    if (draft && !confirm("Discard this new panel?")) return;
    setDraft(null);
    select(id);
    setTab("jd");
  }

  useEffect(() => {
    if (!role) return;
    setTitle(role.title);
    setJd(role.jd);
    setJdDoc(null);
    setEnabled(role.enabled);
    setPanelDraft(role.panel.map((p) => ({ ...p })));
    setRubricDraft(role.rubric.map(([k, w]) => [k, w]));
    show("");
    fail("");
  }, [role?.id]);

  useAskDraft("panels", draft=>{
    if(draft.selected && role?.id!==draft.selected){fail("Choose the original role before applying this draft.");return}
    if(!role || busy || !confirm("Apply these changes to "+role.title+" for review?"))return;
    if(draft.panel?.length===panelDraft.length)setPanelDraft(panelDraft.map((p,i)=>({...p,...draft.panel[i]})));
    if(draft.title)setTitle(draft.title);
    if(draft.jd)setJd(draft.jd);
    setRubricDraft(rubricDraft.map(([name],i)=>[name,draft.weights[i]]));
    setTab("rubric");
  },role?.id);
  async function uploadPanelPdf(file?: File) {
    if (!file) return;
    if (file.size > 8000000 || !file.name.toLowerCase().endsWith(".pdf")) {
      fail("Choose a valid PDF up to 8 MB.");
      return;
    }
    setParsing(true);
    fail("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "jd");
      const r = await api("admin/parse", fd);
      setJdDoc({ name: file.name, text: r.text || "" });
      notify?.(`Parsed ${file.name} with Document AI`);
    } catch (e: any) {
      fail(e.message);
      notify?.(e.message, "err");
    } finally {
      setParsing(false);
    }
  }

  const totalWeight = rubricDraft.reduce((s, [, w]) => s + (Number(w) || 0), 0);

  function normalize() {
    const sum = rubricDraft.reduce((s, [, w]) => s + Math.max(0, Number(w) || 0), 0);
    if (!sum) return;
    const next = rubricDraft.map(([k, w]): [string, number] => [
      k,
      Math.round((Math.max(0, Number(w) || 0) * 100) / sum),
    ]);
    next[0][1] = Math.max(0, next[0][1] + (100 - next.reduce((s, [, w]) => s + w, 0)));
    setRubricDraft(next);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!role || busy) return;
    if (draft && list.some(p => p.title.toLowerCase() === title.trim().toLowerCase())) {
      fail("A panel with that title already exists. Choose a different title."); setTab("jd"); return;
    }
    if (!title.trim()) {
      fail("Enter a target role title."); setTab("jd"); return;
    }
    if (panelDraft.length !== 3 || panelDraft.some(p => !p.role.trim() || !p.skills.trim())) {
      fail("Complete each interviewer’s role and expertise."); setTab("panel"); return;
    }
    if (rubricDraft.some(([k,w]) => !k.trim() || !Number.isInteger(w) || w < 1)) {
      fail("Name each criterion and give it a positive whole-number weight."); setTab("rubric"); return;
    }
    if (totalWeight !== 100) {
      fail("Rubric weights must total 100%.");
      setTab("rubric");
      return;
    }
    if (parsing) {
      fail("Wait for Document AI PDF parsing to finish.");
      return;
    }
    const combinedJd = [
      jd.trim(),
      jdDoc?.text?.trim()
        ? (jd.trim() ? `Uploaded Job Description (${jdDoc.name})\n` : "") + jdDoc.text.trim()
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!combinedJd) {
      fail("Enter a job description brief, upload a PDF, or provide both.");
      setTab("jd");
      return;
    }
    if (combinedJd.length > 12000) {
      fail("Shorten the combined job description to 12,000 characters."); setTab("jd"); return;
    }
    const payload = {
      id: role.id,
      title,
      jd: combinedJd,
      jdDocName: jdDoc?.name || (role as any).jdDocName || "",
      enabled,
      panel: panelDraft.map((p) => ({ id: p.id, quota: p.quota ?? 5, role: p.role, skills: p.skills })),
      rubric: rubricDraft.map(([k, w]) => [k, Number(w)]),
    };
    wait(true);
    fail("");
    show("");
    try {
      const result = await api("admin/panels", payload);
      if (draft) {
        setList([result, ...list]);
        onCount(list.length + 1);
        setSearch("");
        setPubFilter("all");
        select(result.id);
        setDraft(null);
      } else {
        setList(list.map((p) => (p.id === result.id ? result : p)));
      }
      show(result.enabled ? (data.sandbox ? "Saved in your reviewer workspace." : "Saved and published for self practice.") : "Saved as hidden. Publish to make it available for self practice.");
      notify?.(`Saved “${result.title}”`);
    } catch (e: any) {
      fail(e.message);
      notify?.(e.message, "err");
    } finally {
      wait(false);
    }
  }

  const visibleRoles = list.filter((p) => {
    if (pubFilter === "published" && !p.enabled) return false;
    if (pubFilter === "hidden" && p.enabled) return false;
    if (!search.trim()) return true;
    return p.title.toLowerCase().includes(search.trim().toLowerCase());
  });

  return (
    <main className="practice admPanels">
      <div className={"admRoleListPane" + (draft ? " creatingPanel" : "")}>
        <div className="admRoleListHead">
          <div className="spread" style={{margin:0, gap:4}}>
            <h1>Practice panels</h1>
            {draft ? <button type="button" disabled={busy || parsing} className="admBtn" onClick={() => choose(selected)}>Cancel</button>
              : <button type="button" className="primary admBtn" disabled={busy || parsing || data.list.length < 3}
                  onClick={createPanel}><Plus size={14}/> Create panel</button>}
          </div>
          <small>
            {list.filter((p) => p.enabled).length} published of {list.length} roles
          </small>
          <input
            type="search"
            placeholder="Filter roles…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ margin: 0, height: 34 }}
          />
          <div className="row" style={{ gap: 4 }}>
            {(
              [
                ["all", "All"],
                ["published", "Live"],
                ["hidden", "Hidden"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className="admChipBtn"
                aria-pressed={pubFilter === k}
                onClick={() => setPubFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        {!draft && <select className="admMobileRole" aria-label="Choose practice panel"
          value={visibleRoles.some(p => p.id === role?.id) ? role?.id : ""}
          disabled={parsing || busy} onChange={e => choose(e.target.value)}>
          <option disabled value="">{visibleRoles.length ? "Choose a panel" : "No matching panels"}</option>
          {visibleRoles.map(p => <option key={p.id} value={p.id}>{p.title}{p.enabled ? "" : " (hidden)"}</option>)}
        </select>}
        <div className="admRoleItems">
          {visibleRoles.map((p) => (
            <button
              key={p.id}
              type="button"
              className={"admRoleItem " + (role?.id === p.id ? "active" : "")}
              disabled={busy || parsing} onClick={() => choose(p.id)}
            >
              <span className="admRoleItemTop">
                <span className={"admStatusDot " + (p.enabled ? "on" : "")} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.title}
                </span>
              </span>
              <small>{p.panel.length} panelists · {p.enabled ? "Published" : "Hidden"}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="admRoleEditorPane">
        {!role ? (
          <div style={{ padding: 32 }}>{error || "Loading roles…"}</div>
        ) : (
          <form key={role.id} onSubmit={save}>
            <fieldset disabled={busy}>
              <div className="admEditorBar">
                <div>
                  <h2>{draft ? "New practice panel" : title || role.title}</h2>
                  <div className="row" style={{ gap: 10, marginTop: 4 }}>
                    <label className="admSwitch">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => setEnabled(e.target.checked)}
                      />
                      {data.sandbox ? "Available in reviewer workspace" : "Published in self practice"}
                    </label>
                    <span
                      className={"admPill " + (totalWeight === 100 ? "teal" : "rose")}
                    >
                      Rubric: {totalWeight}%
                    </span>
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <div className="admSegTabs">
                    <button
                      type="button"
                      aria-pressed={tab === "jd"}
                      onClick={() => setTab("jd")}
                    >
                      Role & JD
                    </button>
                    <button
                      type="button"
                      aria-pressed={tab === "panel"}
                      onClick={() => setTab("panel")}
                    >
                      Panelists ({panelDraft.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={tab === "rubric"}
                      onClick={() => setTab("rubric")}
                    >
                      Rubric ({totalWeight}%)
                    </button>
                  </div>
                  <button type="submit" disabled={parsing} className="primary admBtn">
                    {busy ? "Saving…" : "Save panel"}
                  </button>
                </div>
              </div>

              <div className="admScrollBody">
                {error && <p role="alert">{error}</p>}
                {notice && (
                  <p role="status" style={{ color: "#059669", margin: "0 0 10px", fontWeight: 600 }}>
                    {notice}
                  </p>
                )}

                {tab === "jd" && (
                  <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <label style={{ margin: 0 }}>
                      Target role title
                      <input
                        autoFocus={!!draft} value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                        maxLength={100}
                      />
                    </label>
                    <label style={{ margin: 0 }}>
                      Job description brief (optional if PDF uploaded)
                      <textarea
                        rows={8}
                        value={jd}
                        onChange={(e) => setJd(e.target.value)}
                        maxLength={10000}
                        placeholder="Write or paste the role summary, responsibilities, and evaluation brief…"
                      />
                      <small style={{ fontWeight: 400 }}>
                        {jd.length.toLocaleString()} chars · Use brief text, upload a PDF below, or combine both.
                      </small>
                    </label>
                    <div
                      className={"admDocDrop " + (jdDoc ? "done" : "")}
                      style={{ flexWrap: "wrap" }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <FileText size={18} />
                        <div>
                          <b style={{ display: "block", fontSize: 12.5 }}>
                            {parsing
                              ? "Parsing PDF with Sarvam Document AI…"
                              : jdDoc
                                ? `✓ ${jdDoc.name} · ${jdDoc.text.length.toLocaleString()} chars attached`
                                : "Upload Job Description PDF (optional)"}
                          </b>
                          <small>
                            {jdDoc
                              ? "Will be saved together with your brief text on Save panel."
                              : "Max 8 MB · Extracts requirements via Sarvam Document AI (no charge when skipped)."}
                          </small>
                        </div>
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        <label
                          className="button admBtn"
                          style={{ margin: 0, cursor: parsing ? "not-allowed" : "pointer" }}
                        >
                          {jdDoc ? "Replace PDF" : "Upload PDF"}
                          <input
                            type="file"
                            hidden
                            accept="application/pdf,.pdf"
                            disabled={parsing}
                            onChange={(e) => uploadPanelPdf(e.target.files?.[0])}
                          />
                        </label>
                        {jdDoc && (
                          <>
                            <button
                              type="button"
                              className="admChipBtn"
                              onClick={() => {
                                setJd((cur) => [cur.trim(), jdDoc.text.trim()].filter(Boolean).join("\n\n"));
                                setJdDoc(null);
                              }}
                            >
                              Move text into brief
                            </button>
                            <button
                              type="button"
                              className="admGhostBtn"
                              onClick={() => setJdDoc(null)}
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {tab === "panel" && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(270px, 100%), 1fr))", gap: 12 }}>
                    {panelDraft.map((p, i) => (
                      <section key={p.id}>
                        <div className="spread" style={{ margin: "0 0 10px", flexWrap: "nowrap", alignItems: "center" }}>
                          <div className="row" style={{ gap: 10, flexWrap: "nowrap", minWidth: 0 }}>
                            <Face p={p} size={44} rounded />
                            <div style={{ minWidth: 0 }}>
                              <b style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</b>
                              <small>Panelist {i + 1}</small>
                            </div>
                          </div>
                          {onNavigate && (
                            <button
                              type="button"
                              className="admChipBtn"
                              style={{ flexShrink: 0 }}
                              onClick={() => onNavigate("/admin/personas")}
                            >
                              Voice library
                            </button>
                          )}
                        </div>
                        <label>
                          Persona
                          <select aria-label={"Panelist " + (i + 1)} value={p.id}
                            onChange={e => {
                              const person = data.list.find(x => x.id === e.target.value);
                              setPanelDraft(panelDraft.map((x,j) => j === i ? {...person} : x));
                            }}>
                            {!data.list.some(x => x.id === p.id) && <option value={p.id}>{p.name} (unavailable)</option>}
                            {data.list.map(person => <option key={person.id} value={person.id}
                              disabled={panelDraft.some((x,j) => j !== i && x.id === person.id)}>
                              {person.name} ({person.lang})
                            </option>)}
                          </select>
                        </label>
                        <label>Questions
                          <select aria-label={"Questions for panelist " + (i + 1)} value={p.quota ?? 5} onChange={e => setPanelDraft(panelDraft.map((x,j) =>
                            i === j ? {...x, quota: Number(e.target.value)} : x))}>
                            {[5,6,7,8].map(n => <option key={n}>{n}</option>)}
                          </select>
                        </label>
                        <label>
                          Interviewer role
                          <input
                            value={p.role}
                            onChange={(e) =>
                              setPanelDraft(
                                panelDraft.map((x, j) =>
                                  j === i ? { ...x, role: e.target.value } : x,
                                ),
                              )
                            }
                            required
                            maxLength={90}
                          />
                        </label>
                        <label>
                          Expertise focus
                          <textarea
                            rows={2}
                            value={p.skills}
                            onChange={(e) =>
                              setPanelDraft(
                                panelDraft.map((x, j) =>
                                  j === i ? { ...x, skills: e.target.value } : x,
                                ),
                              )
                            }
                            required
                            maxLength={240}
                          />
                        </label>
                      </section>
                    ))}
                  </div>
                )}

                {tab === "rubric" && (
                  <section>
                    <div className="spread" style={{ margin: "0 0 4px" }}>
                      <h4 style={{ margin: 0 }}>
                        Scoring weights ·{" "}
                        <span style={{ color: totalWeight === 100 ? "#059669" : "#dc2626" }}>
                          {totalWeight}% of 100%
                        </span>
                      </h4>
                      <button
                        type="button"
                        className="admChipBtn"
                        onClick={normalize}
                      >
                        Auto-balance to 100%
                      </button>
                    </div>
                    <div className={"admWeightBar " + (totalWeight === 100 ? "" : "invalid")}>
                      <i style={{ width: Math.min(100, totalWeight) + "%" }} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {rubricDraft.map(([label, w], i) => (
                        <div
                          key={i}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(0,1.4fr) 1fr 78px",
                            gap: 10,
                            alignItems: "center",
                          }}
                        >
                          <input
                            aria-label={"Criterion " + (i + 1)}
                            value={label}
                            onChange={(e) =>
                              setRubricDraft(
                                rubricDraft.map((x, j) =>
                                  j === i ? [e.target.value, x[1]] : x,
                                ),
                              )
                            }
                            required
                            maxLength={90}
                            style={{ margin: 0 }}
                          />
                          <input
                            type="range"
                            min={1}
                            max={100}
                            value={w}
                            onChange={(e) =>
                              setRubricDraft(
                                rubricDraft.map((x, j) =>
                                  j === i ? [x[0], Number(e.target.value)] : x,
                                ),
                              )
                            }
                          />
                          <input
                            aria-label={"Weight " + (i + 1)}
                            type="number"
                            min={1}
                            max={100}
                            value={w}
                            onChange={(e) =>
                              setRubricDraft(
                                rubricDraft.map((x, j) =>
                                  j === i ? [x[0], Number(e.target.value)] : x,
                                ),
                              )
                            }
                            required
                            style={{ margin: 0 }}
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </main>
  );
}
