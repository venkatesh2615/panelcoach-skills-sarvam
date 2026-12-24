import {StudioStats} from "./studio"
import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Target,
  IndianRupee,
  ArrowRight,
  Plus,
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
const status = (x: Entry) =>
  x.status === "Live" && x.started && Date.now() - x.started > 10800000
    ? "Incomplete"
    : x.status === "Scheduled" && Date.now() - x.scheduled > 900000
      ? "Expired"
      : x.status;
function Bars({ title, items, base, color }) {
  return (
    <section>
      <h3>{title}</h3>
      {items.map(([label, n]) => (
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
export function Dashboard({ data }: { data: Entry[] }) {
  const [f, set] = useState({ ...defaults, ...history.state?.review });
  function update(change) {
    const next = { ...f, page: 0, ...change };
    history.replaceState({ ...history.state, review: next }, "");
    set(next);
  }
  function field(k: string) {
    return { value: f[k], onChange: (e) => update({ [k]: e.target.value }) };
  }
  const rows = data.filter(
    (x) =>
      (!f.type || sessionType(x) === f.type) &&
      (!f.status || status(x) === f.status) &&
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
      n ? Math.round((done * 100) / n) + "% of interviews" : "No sessions",
    ],
    [
      Target,
      "Mean score",
      scores.length
        ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
        : "—",
      scores.length + " rated · out of 100",
    ],
    [
      IndianRupee,
      "Estimated cost",
      priced.length
        ? "₹" + priced.reduce((a, x) => a + x.inr, 0).toFixed(2)
        : "—",
      priced.length + " with usage · pre-tax",
    ],
  ] as const;
  const pages = Math.max(1, Math.ceil(n / 10)),
    page = Math.min(f.page, pages - 1);
  return (
    <main className="reviews">
      <div className="spread">
        <h1>Reviews & audits</h1>
        <a className="button create" href="/admin/interviews/new">
          <Plus />
          New interview
        </a>
      </div>
      <StudioStats/>
      <div className="filters">
        <label>
          Find an interview
          <input
            type="search"
            placeholder="Name, email or role"
            {...field("q")}
          />
        </label>
        <label>
          From
          <input type="date" max={f.to} {...field("from")} />
        </label>
        <label>
          Through
          <input type="date" min={f.from} {...field("to")} />
        </label>
        <label>
          Type
          <select {...field("type")}>
            <option value="">All types</option>
            {["Self", "Assigned", "Legacy demo"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select {...field("status")}>
            <option value="">All statuses</option>
            {["Completed", "Live", "Scheduled", "Incomplete", "Expired"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </label>
        <button onClick={() => update(defaults)}>Reset</button>
      </div>
      <small>
        Dates include the full scheduled day in{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}.
      </small>
      <div className="stats">
        {cards.map(([Icon, k, v, h]) => (
          <section key={k}>
            <div className="row">
              <Icon />
              {k}
            </div>
            <strong>{v}</strong>
            <small>{h}</small>
          </section>
        ))}
      </div>
      {n > 0 && (
        <div className="charts">
          <Bars
            title="Top roles"
            items={counts((x) => x.title).slice(0, 4)}
            base={n}
            color="#645bc7"
          />
          <Bars
            title="Interview status"
            items={counts(status)}
            base={n}
            color="#129883"
          />
        </div>
      )}
      <section className="ledger">
        <h3 aria-live="polite">Interview records · {n}</h3>
        {!n ? (
          <p>
            {f.to && f.from > f.to
              ? "Choose an end date on or after the start date."
              : "No interviews match these filters."}
          </p>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  {[
                    "Candidate",
                    "Role",
                    "Scheduled",
                    "Status",
                    "Score",
                    "Est. cost",
                    "",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 10, page * 10 + 10).map((x) => (
                  <tr key={x.id}>
                    <td>
                      <a href={"/admin/interviews/" + x.id + "/review"}>
                        {x.name}
                      </a>
                      <small>{x.email}</small>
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
                      <span className={"badge " + status(x)}>{status(x)}</span>
                    </td>
                    <td data-label="Score">
                      {x.score == null ? "—" : x.score + "/100"}
                    </td>
                    <td data-label="Est. cost">
                      {x.inr == null ? "—" : money(x.inr)}
                    </td>
                    <td>
                      <ArrowRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="spread">
              <button
                disabled={!page}
                onClick={() => update({ page: page - 1 })}
              >
                Previous
              </button>
              Page {page + 1} of {pages}
              <button
                disabled={page + 1 >= pages}
                onClick={() => update({ page: page + 1 })}
              >
                Next
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
