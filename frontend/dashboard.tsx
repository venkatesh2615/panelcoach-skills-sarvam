import { StudioStats } from "./studio";
import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Target,
  IndianRupee,
  ArrowRight,
  Plus,
  Download,
  BarChart3,
  Table2,
  Search,
} from "lucide-react";
import { api } from "./shared";
import { money } from "./observability";

type Entry = {
  id: string;
  scheduled: number;
  started: number | null;
  status: string;
  name: string;
  title: string;
  email?: string;
  inr: number | null;
  score: number | null;
  demo?: boolean;
};

export const sessionType = (x: Entry) =>
  x.demo
    ? "Self"
    : x.demo == null && x.name === "Guest learner"
      ? "Legacy demo"
      : "Assigned";

export async function historyRows() {
  const rows: Entry[] = [];
  let route = "admin/interviews";
  while (true) {
    const page: Entry[] = await api(route);
    rows.push(...page);
    if (page.length < 100) return rows;
    const last = page[page.length - 1];
    const next =
      "admin/interviews?before=" +
      last.scheduled +
      "&cursor=" +
      encodeURIComponent(last.id);
    if (route === next) throw Error("Please refresh the interview list.");
    route = next;
  }
}

function localDay(ms: number) {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

const statusOf = (x: Entry) =>
  x.status === "Live" && x.started && Date.now() - x.started > 10800000
    ? "Incomplete"
    : x.status === "Scheduled" && Date.now() - x.scheduled > 900000
      ? "Expired"
      : x.status;

function Bars({ title, items, base, color }: any) {
  return (
    <section>
      <h3 style={{ margin: "0 0 8px" }}>{title}</h3>
      {items.map(([label, n]: any) => (
        <div className="graph" key={label}>
          <span>{label}</span>
          <i>
            <i
              style={{
                width: (n * 100) / Math.max(base, 1) + "%",
                background: color,
              }}
            />
          </i>
          <b>{n}</b>
        </div>
      ))}
    </section>
  );
}

const defaults = { q: "", type: "", status: "", from: "", to: "", page: 0 };

function csvEscape(v: any) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function Dashboard({
  data,
  onNavigate,
}: {
  data: Entry[];
  onNavigate?: (to: string) => void;
}) {
  const [f, set] = useState({ ...defaults, ...history.state?.review });
  const [view, setView] = useState<"records" | "analytics">("records");

  function update(change: any) {
    const next = { ...f, page: 0, ...change };
    history.replaceState({ ...history.state, review: next }, "");
    set(next);
  }
  function field(k: string) {
    return { value: f[k], onChange: (e: any) => update({ [k]: e.target.value }) };
  }

  const rows = data.filter(
    (x) =>
      (!f.type || sessionType(x) === f.type) &&
      (!f.status || statusOf(x) === f.status) &&
      (!f.from || localDay(x.scheduled) >= f.from) &&
      (!f.to || localDay(x.scheduled) <= f.to) &&
      [x.name, x.email, x.title]
        .join(" ")
        .toLowerCase()
        .includes(f.q.trim().toLowerCase()),
  );

  const scores = rows.flatMap((x) => (x.score == null ? [] : [x.score]));
  const priced = rows.filter((x) => x.inr != null);
  const counts = (fn: (x: Entry) => string) => {
    const map = new Map<string, number>();
    for (const x of rows) map.set(fn(x), (map.get(fn(x)) || 0) + 1);
    return Array.from(map).sort((a, b) => b[1] - a[1]);
  };
  const n = rows.length,
    done = rows.filter((x) => x.status === "Completed").length;

  const cards = [
    [
      CalendarDays,
      "Interviews",
      n,
      rows.filter((x) => sessionType(x) === "Self").length + " self practice",
    ],
    [
      CheckCircle2,
      "Completed",
      done,
      n ? Math.round((done * 100) / n) + "% completion" : "No sessions",
    ],
    [
      Target,
      "Mean score",
      scores.length
        ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
        : "—",
      scores.length + " rated · /100",
    ],
    [
      IndianRupee,
      "Est. cost",
      priced.length
        ? "₹" + priced.reduce((a, x) => a + (x.inr || 0), 0).toFixed(2)
        : "—",
      priced.length + " metered · pre-tax",
    ],
  ] as const;

  const pages = Math.max(1, Math.ceil(n / 12)),
    page = Math.min(f.page, pages - 1);

  function exportCsv() {
    const head = ["Candidate", "Email", "Role", "Type", "Scheduled", "Status", "Score", "EstINR"];
    const body = rows.map((x) => [
      x.name,
      x.email || "",
      x.title,
      sessionType(x),
      new Date(x.scheduled).toISOString(),
      statusOf(x),
      x.score ?? "",
      x.inr ?? "",
    ]);
    const csv = [head, ...body].map((r) => r.map(csvEscape).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "panelcoach-interviews.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  return (
    <main className="reviews">
      <div className="admPaneHeader">
        <div className="admTitleRow">
          <div>
            <h1>Reviews & audits</h1>
            <p>
              Inspect interview evidence, rubric scores, recordings, and live Sarvam model telemetry.
            </p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <div className="admSegTabs">
              <button
                type="button"
                aria-pressed={view === "records"}
                onClick={() => setView("records")}
              >
                <Table2 size={13} /> Records ({n})
              </button>
              <button
                type="button"
                aria-pressed={view === "analytics"}
                onClick={() => setView("analytics")}
              >
                <BarChart3 size={13} /> Analytics
              </button>
            </div>
            <button type="button" className="admBtn" onClick={exportCsv} disabled={!n}>
              <Download size={14} /> CSV
            </button>
            <a
              className="button primary admBtn"
              href="/admin/interviews/new"
              onClick={(e) => {
                if (!onNavigate) return;
                e.preventDefault();
                onNavigate("/admin/interviews/new");
              }}
            >
              <Plus size={14} /> New interview
            </a>
          </div>
        </div>

        <div className="admKpiStrip">
          {cards.map(([Icon, k, v, h]) => (
            <div className="admKpiCard" key={k}>
              <div className="row">
                <Icon />
                {k}
              </div>
              <strong>{v}</strong>
              <small>{h}</small>
            </div>
          ))}
        </div>

        <div className="admCompactFilters">
          <div className="admSearchBox" style={{ minWidth: 0 }}>
            <Search />
            <input
              type="search"
              placeholder="Name, email or role…"
              {...field("q")}
            />
          </div>
          <input type="date" aria-label="From date" max={f.to} {...field("from")} />
          <input type="date" aria-label="Through date" min={f.from} {...field("to")} />
          <select aria-label="Type" {...field("type")}>
            <option value="">All types</option>
            {["Self", "Assigned", "Legacy demo"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label="Status" {...field("status")}>
            <option value="">All statuses</option>
            {["Completed", "Live", "Scheduled", "Incomplete", "Expired"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button
            type="button"
            className="admBtn"
            onClick={() => update(defaults)}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="admScrollBody" style={{ display: "flex", flexDirection: "column" }}>
        {view === "analytics" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <StudioStats />
            {n > 0 ? (
              <div className="charts">
                <Bars
                  title="Top roles"
                  items={counts((x) => x.title).slice(0, 6)}
                  base={n}
                  color="#4f46e5"
                />
                <Bars
                  title="Interview status"
                  items={counts(statusOf)}
                  base={n}
                  color="#0d9488"
                />
              </div>
            ) : (
              <div className="admEmpty">No interviews match these filters.</div>
            )}
          </div>
        ) : (
          <div className="admLedgerCard">
            {!n ? (
              <div style={{ padding: 36, textAlign: "center" }}>
                <p>
                  {f.to && f.from > f.to
                    ? "Choose an end date on or after the start date."
                    : "No interviews match these filters."}
                </p>
                <button onClick={() => update(defaults)}>Reset filters</button>
              </div>
            ) : (
              <>
                <div className="admTableWrap">
                  <table className="admTable">
                    <thead>
                      <tr>
                        <th>Candidate</th>
                        <th>Role</th>
                        <th>Scheduled</th>
                        <th>Status</th>
                        <th>Score</th>
                        <th>Est. cost</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(page * 12, page * 12 + 12).map((x) => {
                        const st = statusOf(x);
                        const href = "/admin/interviews/" + x.id + "/review";
                        return (
                          <tr key={x.id}>
                            <td>
                              <a
                                className="rowLink"
                                href={href}
                                onClick={(e) => {
                                  if (!onNavigate) return;
                                  e.preventDefault();
                                  onNavigate(href);
                                }}
                              >
                                {x.name}
                              </a>
                              <small>{x.email || "—"}</small>
                            </td>
                            <td>
                              {x.title}
                              <small>{sessionType(x)}</small>
                            </td>
                            <td>
                              {new Date(x.scheduled).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                              <small>
                                {new Date(x.scheduled).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </small>
                            </td>
                            <td>
                              <span
                                className={
                                  "admPill " +
                                  (st === "Completed"
                                    ? "teal"
                                    : st === "Live"
                                      ? "indigo"
                                      : st === "Expired" || st === "Incomplete"
                                        ? "amber"
                                        : "")
                                }
                              >
                                {st}
                              </span>
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {x.score == null ? "—" : x.score + "/100"}
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {x.inr == null ? "—" : money(x.inr)}
                            </td>
                            <td>
                              <ArrowRight size={14} color="#64748b" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="admTableFooter">
                  <span>
                    Showing {page * 12 + 1}–{Math.min(n, page * 12 + 12)} of {n} ·{" "}
                    {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="admChipBtn"
                      disabled={!page}
                      onClick={() => update({ page: page - 1 })}
                    >
                      Previous
                    </button>
                    <span>
                      Page {page + 1} / {pages}
                    </span>
                    <button
                      className="admChipBtn"
                      disabled={page + 1 >= pages}
                      onClick={() => update({ page: page + 1 })}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
