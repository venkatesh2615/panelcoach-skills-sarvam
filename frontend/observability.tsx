import { useState } from "react";
import { Activity, RefreshCw, Download } from "lucide-react";
import "./observability.css";

export const money = (n: number) => "₹" + n.toFixed(5);
const sum = (events: any[], key = "inr") =>
  events.reduce((s, e) => s + (e[key] ?? 0), 0);
const label = (s: string) =>
  ({
    handback: "Hand-back",
    review: "Answer scoring",
    primary: "Primary question",
    screen: "Repetition & persona check",
    prism: "Prism · evidence gap",
    resource_search: "Learning resources",
    translation: "Study notes",
    evaluator: "Final evaluation",
    recognition: "Transcription",
    synthesis: "Voice synthesis",
    planner: "Interview plan",
    delivered: "Report saved",
    recommendation: "Supervisor decision",
    guardrail: "Guardrail check",
    verification: "Gemma 4 audit",
    jd_grounding: "JD semantic match",
    dictate: "Dictate cleanup",
    language_switch: "Language switch",
  })[s] || s[0].toUpperCase() + s.slice(1);
function units(e: any) {
  if (e.probability != null)
    return (
      (e.input ?? 0) +
      " tokens · " +
      Math.round(e.probability * 100) +
      "% gap probability"
    );
  if (e.stage === "resource_search")
    return e.source + " · " + (e.action || e.error);
  if (e.input != null)
    return e.input + " in · " + (e.cached ?? 0) + " cached · " + (e.output ?? 0) + " out";
  if (e.seconds != null) return e.seconds + " s audio";
  if (e.characters != null) return e.characters + " characters";
  if (e.pages != null) return e.pages + " pages";
  if (e.pdf_bytes) return (e.pdf_bytes / 1024).toFixed(1) + " KB";
  if (e.action) return label(e.action);
  if (e.criticality != null)
    return (
      (e.raise_hand ? "Hand requested" : "Continue") + " · " + e.criticality
    );
  if (e.skipped) return "Skipped";
  if (e.interrupted) return "Interrupted";
  return e.verdict || e.voice || e.error || "—";
}
export function Observability({ data, refresh }) {
  const [expanded, toggle] = useState(false),
    [filter, select] = useState(""),
    [query, search] = useState("");
  const events: any[] = data.trace || [],
    metered = events.filter((e) => e.model),
    unknown = metered.filter((e) => e.inr == null);
  const isIssue = (e) => e.status === "retry" || e.status === "error";
  const issues = events.filter(isIssue);
  const total = sum(metered);
  const models = Array.from(new Set<string>(metered.map((e) => e.model)));
  const rows = events.filter(
    (e) =>
      (!filter || (filter === "issues" ? isIssue(e) : e.stage === filter)) &&
      [e.persona, e.model, e.turn, e.request_id, e.reason, e.action, e.error]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(events, null, 2)], { type: "application/json" }),
    );
    a.download =
      "interview-" + location.pathname.split("/")[3] + "-events.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  return (
    <section className="observability">
      <div className="spread">
        <h2 className="row">
          <Activity /> Interview observability
        </h2>
        <div className="row">
          <button onClick={refresh}>
            <RefreshCw />
            Refresh
          </button>
          {events.length > 0 && (
            <button onClick={save}>
              <Download />
              Event log
            </button>
          )}
        </div>
      </div>
      {!events.length ? (
        <p>
          No agent usage recorded for this interview. Earlier interviews have no
          historical cost data.
        </p>
      ) : (
        <>
          <div className="metrics">
            <div>
              Estimated Sarvam cost
              <strong>
                {metered.some((e) => e.inr != null) ? money(total) : "Pending"}
              </strong>
            </div>
            <div>
              Input tokens
              <strong>{sum(events, "input").toLocaleString()}</strong>
              <small>{sum(events, "cached").toLocaleString()} cached</small>
            </div>
            <div>
              Output tokens
              <strong>{sum(events, "output").toLocaleString()}</strong>
            </div>
            <div>
              Model events
              <strong>{metered.length}</strong>
            </div>
            <div>
              Retries & errors
              <strong className={issues.length ? "warn" : ""}>
                {issues.length}
              </strong>
            </div>
          </div>
          {unknown.length > 0 && (
            <p className="warn">
              {unknown.length} request(s) have no usage data and are excluded
              from the estimate.
            </p>
          )}
          <div className="costs">
            {models.map((m) => {
              const a = metered.filter((e) => e.model === m),
                cost = sum(a);
              return (
                <div key={m}>
                  <div className="spread">
                    <b>{m}</b>
                    <b>
                      {a.every((e) => e.inr == null)
                        ? "Unavailable"
                        : money(cost)}
                    </b>
                  </div>
                  <div className="track">
                    <i
                      style={{
                        width: (total ? (cost / total) * 100 : 0) + "%",
                      }}
                    />
                  </div>
                  <small>
                    {m === "sarvam-prism" || m === "embeddinggemma-2"
                      ? sum(a, "input").toLocaleString() + " input tokens"
                      : m === "sarvam-105b" || m === "gemma4"
                        ? (sum(a, "input") + sum(a, "output")).toLocaleString() + " tokens"
                        : m === "saaras:v4" || m === "dictate-v1"
                          ? sum(a, "seconds").toFixed(1) + " seconds"
                          : m === "Document AI"
                            ? sum(a, "pages") + " pages"
                            : sum(a, "characters").toLocaleString() +
                              " characters"}
                  </small>
                </div>
              );
            })}
          </div>
          <details>
            <summary>How costs are calculated</summary>
            <p>
              Estimates use{" "}
              <a
                href="https://docs.sarvam.ai/api/getting-started/pricing"
                target="_blank"
                rel="noreferrer"
              >
                Sarvam pay-as-you-go rates
              </a>{" "}
              before GST. The estimate excludes subscriptions, free credits,
              other infrastructure, and standalone voice previews. Expand an
              event to see its applied rate and usage source. Speech usage comes
              from LiveKit where available, otherwise submitted characters and
              elapsed time. Calls without usage are unpriced.
            </p>
            {models.map((m) => {
              const r = metered.find((e) => e.model === m).rate;
              return (
                <p key={m}>
                  {m} ·{" "}
                  {Object.entries(r)
                    .filter(([k]) => k !== "per")
                    .map(([k, v]) => "₹" + v + " " + k)
                    .join(" / ")}{" "}
                  per {r.per.toLocaleString()} units
                </p>
              );
            })}
          </details>
          <button aria-expanded={expanded} onClick={() => toggle(!expanded)}>
            {expanded ? "Hide" : "Show"} agent timeline · {events.length} events
          </button>
          {expanded && (
            <>
              <div className="filters">
                <input
                  placeholder="Search by turn, persona, model or request ID"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select value={filter} onChange={(e) => select(e.target.value)}>
                  <option value="">All stages</option>
                  <option value="issues">Retries & errors</option>
                  {Array.from(new Set(events.map((e) => e.stage))).map((s) => (
                    <option key={s} value={s}>
                      {label(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="timeline">
                <div className="event headings">
                  <span>Local time</span>
                  <span>Turn</span>
                  <span>Stage</span>
                  <span>Actor</span>
                  <span>Usage / action</span>
                  <span>Latency</span>
                  <span>Est. cost</span>
                </div>
                {!rows.length && <p>No matching events.</p>}
                {rows.map((e) => (
                  <details key={e.id}>
                    <summary className="event">
                      <span data-label="Local time">
                        {new Date(e.at).toLocaleTimeString([], {
                          hour12: false,
                        })}
                      </span>
                      <span data-label="Turn">{e.turn || "—"}</span>
                      <span data-label="Stage">
                        {label(e.stage)}{" "}
                        {e.status !== "ok" && (
                          <strong className="warn">{e.status}</strong>
                        )}
                      </span>
                      <span data-label="Actor">
                        {e.persona || e.document || e.model || "System"}
                      </span>
                      <span data-label="Usage / action">{units(e)}</span>
                      <span data-label="Latency">
                        {e.ms != null ? e.ms + " ms" : "—"}
                      </span>
                      <span data-label="Est. cost">
                        {e.inr != null
                          ? money(e.inr)
                          : e.model
                            ? "Unknown"
                            : "—"}
                      </span>
                    </summary>
                    {e.history != null && (
                      <p>
                        Context · {e.history} history entries ·{" "}
                        {e.context_chars.toLocaleString()} characters ·{" "}
                        {e.plan ? "Plan included" : "Creating plan"}
                      </p>
                    )}
                    {(e.reason || e.intervention?.reason) && (
                      <p>{e.reason || e.intervention.reason}</p>
                    )}
                    <pre>{JSON.stringify(e, null, 2)}</pre>
                  </details>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
