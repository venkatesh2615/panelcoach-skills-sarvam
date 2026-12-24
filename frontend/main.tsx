import {Learner,LearnerLink} from "./learner"
import Studio from "./studio";
import { createRoot } from "react-dom/client";
import { Practice } from "./practice";
import {
  ArrowRight,
  Headphones,
  ShieldCheck,
  Mic,
  Monitor,
  Clock3,
} from "lucide-react";
import { Brand, Face, Wave, path, go, people } from "./shared";
import Admin from "./admin";
import Candidate from "./candidate";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./style.css";
import "./learning.css";
import "./dashboard.css";
import "./fit.css";
function Home() {
  return (
    <div className="dark home">
      <header>
        <Brand />
        <LearnerLink/>
        <a href="/admin/personas" className="button">
          Admin workspace <ArrowRight size={16} />
        </a>
      </header>
      <main className="hero">
        <div>
          <div className="eyebrow">
            <span className="dot" /> Live voice coaching
          </div>
          <h1>
            Practise a skill. <em>See how you improve.</em>
          </h1>
          <p>
            Talk through a real project with three AI interviewers. Get feedback
            on your answers and a seven-day plan with courses and practice
            tasks.
          </p>
          <div className="labActions">
          <button className="primary launch" onClick={() => go("/learn")}>
            90-second guided demo <ArrowRight size={18} />
          </button>
          <button onClick={() => go("/practice")}>Full interview</button>
          </div>
          <a className="configure" href="/admin/interviews/new">
            Set up an interview for someone else <ArrowRight size={15} />
          </a>
          <div className="row muted">
            <span className="row">
              <Mic /> Mic & camera
            </span>
            <span className="row">
              <Monitor /> Full screen
            </span>
            <span className="row">
              <Headphones /> Headphones recommended
            </span>
          </div>
        </div>
        <section className="stage">
          <div className="spread">
            <small>Cloud engineering</small>
            <span className="badge">3 interviewers</span>
          </div>
          <h2>Senior Cloud Architect</h2>
          <div className="roster">
            {people.map((p) => (
              <div key={p.id}>
                <Face p={p} size={74} />
                <b>{p.name.split(" ")[0]}</b>
                <small>{p.role}</small>
              </div>
            ))}
          </div>
          <Wave />
          <div className="spread muted">
            <span className="row">
              <Clock3 /> Start anytime
            </span>
            <span className="row">
              <ShieldCheck /> Personal feedback
            </span>
          </div>
        </section>
      </main>
      <footer>
        Powered by Sarvam AI{" "}
        <span>Saaras v4　 /　 Sarvam 105B　 /　 Bulbul v4 Flash</span>
      </footer>
    </div>
  );
}
window.addEventListener("pageshow",event=>{
  if(event.persisted&&["/learner","/learn","/practice"].includes(path))location.reload()
})
createRoot(document.getElementById("root")!).render(
  path.startsWith("/admin") ? (
    <Admin />
  ) : path === "/learner" ? <Learner/> : path === "/learn" ? <Studio/> : path === "/practice" ? (
    <Practice />
  ) : path === "/" ? (
    <Home />
  ) : (
    <Candidate />
  ),
);
