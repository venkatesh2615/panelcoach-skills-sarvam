import AskAI from "./AskAI";
import { useI18n } from "./i18n/I18nProvider";
import { LanguagePicker } from "./i18n/LanguagePicker";
import { useState, useRef, useEffect } from "react";
import { Brand, Face, GoogleSignInButton, api } from "./shared";
import { validEmail } from "../worker/validation.js";
import { Mic, Target, AudioLines, ArrowRight } from "lucide-react";

function Start() {
  return (
    <>
      <a className="button primary" href="/practice">
        Start a practice interview <ArrowRight size={17} />
      </a>
      <a href="/tour">Explore the sample panel (no login) →</a>
      <a href="/learn">Already know your gap? Open Skill Studio</a>
    </>
  );
}
export function Welcome({ id }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!localStorage.getItem("pc.welcome." + id)) {
      ref.current.showModal();
      localStorage.setItem("pc.welcome." + id, "1");
    }
  }, [id]);
  return (
    <dialog ref={ref} className="welcomeModal">
      <div className="entryCard">
        <small>YOUR FIRST SESSION</small>
        <h2>Find your first skill to practise</h2>
        <p>
          Choose a role and talk to your panel. Your report will guide your
          first tutor session.
        </p>
        <Start />
        <button onClick={() => ref.current.close()}>Explore dashboard</button>
      </div>
    </dialog>
  );
}
export function Entry() {
  const { t } = useI18n();
  const [guest, set] = useState(() =>
    JSON.parse(sessionStorage.getItem("pc.guest") || "null"),
  );
  const [form, open] = useState(false),
    [name, N] = useState(""),
    [email, E] = useState("");
  const ready = name.trim().length > 0 && validEmail(email.trim());
  const gap = guest && sessionStorage.getItem("pc.gap");
  function leave() {
    for (const key of ["pc.guest", "pc.lesson", "pc.gap", "pc.link"])
      sessionStorage.removeItem(key);
    location.replace("/");
  }
  return (
    <div className={guest || form ? "dark journey entry" : "dark journey entry publicEntry"}>
      <header>
        <Brand />
        <LanguagePicker />
        {guest ? (
          <button onClick={leave}>{t("home.endGuest")}</button>
        ) : (
          <a className="topQuietLink" href="/admin">{t("common.admin")} ↗</a>
        )}
      </header>
      <AskAI surface="home"/>
      <div className="languageBackdrop" aria-hidden="true">
        <div className="languageWall">
        {["தமிழ்", "हिन्दी", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "বাংলা", "ગુજરાતી", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ", "मराठी", "தமிழ்", "తెలుగు", "हिन्दी", "ಕನ್ನಡ", "ગુજરાતી", "বাংলা", "മലയാളം", "मराठी"].map((label, i) => <span key={i}>{label}</span>)}
        </div>
      </div>
      <main>
        <div>
          <small>{t("home.eyebrow")}</small>
          <h1>
            {guest
              ? t("home.welcomePrefix", { name: guest.name.split(" ")[0] })
              : t("home.headline")}
            <em>{guest ? "" : t("home.headlineEm")}</em>
          </h1>
          {!guest && !form && <>
            <p className="introCopy">{t("home.intro")}</p>
            <div className="introActions">
              <button className="primary startMainBtn" onClick={() => open(true)}>
                {t("home.startBtn")} <ArrowRight size={17} />
              </button>
              <a className="watchDemoLink" href="/tour#film">
                <AudioLines size={16} /> {t("home.watchDemo")}
              </a>
            </div>
            <p className="introCaption">{t("home.caption")}</p>
            <div className="homeModesStrip" aria-label="Three coaching modes">
              <span>{t("dash.heroTitlePanel")}</span>
              <span>{t("dash.heroTitleDoc")}</span>
              <span>{t("dash.heroTitleVideo")}</span>
            </div>
          </>}
          {(guest || form) && [
            [Mic, t("home.step1Title"), t("home.step1Copy")],
            [Target, t("home.step2Title"), t("home.step2Copy")],
            [AudioLines, t("home.step3Title"), t("home.step3Copy")],
          ].map(([Icon, title, copy]: any) => (
            <div className="stepLine" key={title}>
              <i>
                <Icon size={21} />
              </i>
              <div>
                <b>{title}</b>
                <p>{copy}</p>
              </div>
            </div>
          ))}
        </div>
        <section className="entryCard">
          {guest ? (
            <>
              <small>{t("home.guestBadge")}</small>
              <h2>
                {gap ? t("home.guestContinue") : t("home.guestReady")}
              </h2>
              {gap ? (
                <>
                  <p>{JSON.parse(gap).skill}</p>
                  <button
                    className="primary"
                    onClick={() => {
                      sessionStorage.setItem("pc.lesson", gap);
                      location.assign("/learn?lesson");
                    }}
                  >
                    {t("home.trainTutor")}
                  </button>
                  <a href="/learner">{t("home.openDashboard")}</a>
                </>
              ) : (
                <>
                  <p>{t("home.guestCopy")}</p>
                  <a className="button primary" href="/learner">
                    {t("home.openDashboard")} <ArrowRight size={17} />
                  </a>
                  <a href="/tour">{t("home.watchDemo")} →</a>
                </>
              )}
              <a href="/api/auth/google">{t("home.signInSave")}</a>
            </>
          ) : form ? (
            <form
              className="entryCard"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ready) return;
                const profile = { name: name.trim(), email: email.trim() };
                sessionStorage.setItem("pc.guest", JSON.stringify(profile));
                location.assign("/learner");
              }}
            >
              <h2>{t("home.guestFormTitle")}</h2>
              <label>
                {t("home.fullName")}
                <input
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <label>
                {t("home.emailAddress")}
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => E(e.target.value)}
                />
              </label>
              {email && !validEmail(email.trim()) && (
                <small>{t("home.emailInvalid")}</small>
              )}
              <p>{t("home.guestFormNote")}</p>
              <button className="primary" disabled={!ready}>
                {t("common.continue")}
              </button>
              <button type="button" onClick={() => open(false)}>
                {t("common.back")}
              </button>
            </form>
          ) : (
            <>
              <small>{t("home.sampleLabel")}</small>
              <div className="sampleFaces">
                {[t("home.roleLead"), t("home.roleSpecialist"), t("home.roleManager")].map((role,i) => (
                  <div key={i}><Face p={{id:["p0","p1","p3"][i]}} size={58} /><span>{role}</span></div>
                ))}
              </div>
              <h2>{t("home.sampleQuestion")}</h2>
              {location.search.includes("failed") && (
                <p role="alert">{t("home.signInFailed")}</p>
              )}
              <div className="authStack">
                <GoogleSignInButton href="/api/auth/google" full label={t("home.googleBtn")} />
                <div className="authDivider"><span>{t("common.or")}</span></div>
                <button type="button" className="guestBtn" onClick={() => open(true)}>
                  {t("home.guestBtn")}
                </button>
              </div>
              <p className="fine">{t("home.authFine")}</p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
export function Preview() {
  const [rows, set] = useState<any[]>([]),
    [id, choose] = useState(""),
    [err, fail] = useState("");
  useEffect(() => {
    api("panels", undefined, "")
      .then(set)
      .catch(() => fail("Could not load panels."));
  }, []);
  const role = rows.find((r) => r.id === id) || rows[0];
  return (
    <div className="dark journey">
      <header>
        <Brand />
        <GoogleSignInButton href="/api/auth/google?workspace=admin" />
      </header>
      <main>
        <section className="entryCard">
          <small>ADMIN PREVIEW · READ ONLY</small>
          <h1>Interview panels</h1>
          {location.search.includes("failed") && (
            <p role="alert">Sign-in failed. Try again.</p>
          )}
          <p>
            Sign in with Google to explore reviews, costs and agent activity.
            Reviewer edits stay in your own sandbox.
          </p>
          {role ? (
            <>
              <label>
                Practice role
                <select
                  value={role.id}
                  onChange={(e) => choose(e.target.value)}
                >
                  {rows.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>
              <h2>Interviewers</h2>
              {role.panel.map((p) => (
                <div key={p.id}>
                  <b>{p.name}</b> · {p.role}
                </div>
              ))}
              <h2>Scoring criteria</h2>
              {role.rubric.map(([k, w]) => (
                <div key={k} className="spread">
                  {k}
                  <b>{w}%</b>
                </div>
              ))}
            </>
          ) : (
            err || "Loading panels…"
          )}
        </section>
      </main>
    </div>
  );
}
