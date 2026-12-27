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
        {guest ? (
          <button onClick={leave}>End guest session</button>
        ) : (
          <a className="topQuietLink" href="/admin">Admin ↗</a>
        )}
      </header>
      <div className="languageWall" aria-hidden="true">
        {["தமிழ்", "हिन्दी", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "বাংলা", "ગુજરાતી", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ", "मराठी", "தமிழ்", "తెలుగు", "हिन्दी", "ಕನ್ನಡ", "ગુજરાતી", "বাংলা", "മലയാളം", "मराठी"].map((label, i) => <span key={i}>{label}</span>)}
      </div>
      <main>
        <div>
          <small>MULTILINGUAL PANEL INTERVIEWS</small>
          <h1>
            {guest
              ? "Welcome, " + guest.name.split(" ")[0]
              : "The interview that teaches you "}
            <em>{guest ? "" : "what you couldn’t answer."}</em>
          </h1>
          {!guest && !form && <>
            <p className="introCopy">Practise with three AI interviewers in English or ten Indian languages, then train your weakest gap with a live voice tutor.</p>
            <div className="introActions">
              <button className="primary startMainBtn" onClick={() => open(true)}>
                Start practising <ArrowRight size={17} />
              </button>
              <a className="watchDemoLink" href="/tour#film">
                <AudioLines size={16} /> Watch 60s demo
              </a>
            </div>
            <p className="introCaption">11 voice languages · 22 study languages · Free to try</p>
          </>}
          {(guest || form) && [
            [
              Mic,
              "Take a role interview",
              "Talk through real decisions with three AI interviewers.",
            ],
            [
              Target,
              "Find your skill gaps",
              "See where you lost points and what to practise first.",
            ],
            [
              AudioLines,
              "Train with your voice tutor",
              "Try a new scenario and compare your answers.",
            ],
          ].map(([Icon, title, copy]: any, i) => (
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
              <small>GUEST · THIS TAB</small>
              <h2>
                {gap
                  ? "Continue your training"
                  : "Ready for your first interview?"}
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
                    Train with your tutor
                  </button>
                  <a href="/practice">Start another interview</a>
                </>
              ) : (
                <>
                  <p>
                    Choose a role and share your experience. Have a camera,
                    and microphone ready. Screen sharing is optional.
                  </p>
                  <Start />
                </>
              )}
              <a href="/api/auth/google">Sign in to save future progress</a>
            </>
          ) : form ? (
            <form
              className="entryCard"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ready) return;
                const profile = { name: name.trim(), email: email.trim() };
                sessionStorage.setItem("pc.guest", JSON.stringify(profile));
                set(profile);
              }}
            >
              <h2>Guest details</h2>
              <label>
                Full name
                <input
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <label>
                Email address
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => E(e.target.value)}
                />
              </label>
              {email && !validEmail(email.trim()) && (
                <small>Enter a complete email address.</small>
              )}
              <p>
                These details stay in this tab until you submit an interview
                setup.
              </p>
              <button className="primary" disabled={!ready}>
                Continue
              </button>
              <button type="button" onClick={() => open(false)}>
                Back
              </button>
            </form>
          ) : (
            <>
              <small>SAMPLE PANEL · BACKEND ENGINEER</small>
              <div className="sampleFaces">
                {["Lead", "Specialist", "Manager"].map((role,i) => (
                  <div key={role}><Face p={{id:["p0","p1","p3"][i]}} size={58} /><span>{role}</span></div>
                ))}
              </div>
              <h2>“The database failed right after payment. How do you know the order is safe?”</h2>
              {location.search.includes("failed") && (
                <p role="alert">Google sign-in failed. Please retry.</p>
              )}
              <div className="authStack">
                <GoogleSignInButton href="/api/auth/google" full />
                <div className="authDivider"><span>or</span></div>
                <button type="button" className="guestBtn" onClick={() => open(true)}>
                  Continue as guest
                </button>
              </div>
              <p className="fine">
                Sign in to save scores &amp; 7-day plans across devices, or continue as guest in this tab.
              </p>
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
