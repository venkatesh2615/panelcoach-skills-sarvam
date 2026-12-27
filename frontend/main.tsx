
import { I18nProvider } from "./i18n/I18nProvider";
import { Learner } from "./learner";
import Studio from "./studio";
import { SourceCoach } from "./SourceCoach";
import { createRoot } from "react-dom/client";
import { Practice } from "./practice";
import { JudgeTour } from "./tour";
import { path } from "./shared";
import Admin from "./admin";
import Candidate from "./candidate";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./style.css";
import "./learning.css";
import "./dashboard.css";
import "./fit.css";
import "./entry.css";
window.addEventListener("pageshow", (event) => {
  if (
    event.persisted &&
    ["/", "/learner", "/learn", "/practice"].includes(path)
  )
    location.reload();
});
createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    {path.startsWith("/admin") ? (
      <Admin />
    ) : path === "/tour" ? (
      <JudgeTour />
    ) : path === "/learner" ? (
      <Learner />
    ) : path === "/docs/new" ? (
      <SourceCoach mode="document" />
    ) : path === "/video/new" ? (
      <SourceCoach mode="video" />
    ) : path === "/learn" ? (
      <Studio />
    ) : path === "/practice" ? (
      <Practice />
    ) : path === "/" ? (
      <Learner />
    ) : (
      <Candidate />
    )}
  </I18nProvider>,
);
