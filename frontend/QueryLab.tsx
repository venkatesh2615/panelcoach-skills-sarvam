import { useEffect, useState, useRef } from "react";
const seed = "SELECT * FROM orders ORDER BY order_id, row_id;";
export function QueryLab({ discuss, locked }) {
  const [sql, edit] = useState(seed),
    [result, set] = useState<any>(),
    [busy, wait] = useState(false);
  const worker = useRef<Worker>(),
    timer = useRef<number>();
  function dispose() {
    clearTimeout(timer.current);
    worker.current?.terminate();
  }
  function run(query: string) {
    dispose();
    wait(true);
    set(null);
    const task = new Worker(new URL("./query.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = task;
    function finish(data) {
      if (task !== worker.current) return;
      dispose();
      set({ ...data, query });
      wait(false);
    }
    task.onmessage = (e) => finish(e.data);
    task.onerror = () =>
      finish({ error: "Could not open SQLite. Retry the query." });
    timer.current = window.setTimeout(
      () => finish({ error: "Time limit reached. Simplify your query." }),
      5000,
    );
    task.postMessage(query);
  }
  useEffect(() => {
    run(seed);
    return dispose;
  }, []);
  return (
    <div className="sqlLab">
      <h2>Latest order per ID</h2>
      <p>
        Return all four columns. If dates tie, take the higher row_id. SQLite
        runs locally on five sample rows.
      </p>
      <textarea
        spellCheck={false}
        aria-label="SQL editor"
        value={sql}
        maxLength={1200}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="row">
        <button
          className="primary"
          disabled={busy || !sql.trim()}
          onClick={() => run(sql)}
        >
          Run query
        </button>
        <button
          onClick={() => {
            edit(seed);
            run(seed);
          }}
        >
          Reset
        </button>
      </div>
      <p role="status">
        {busy
          ? "Running…"
          : result?.error ||
            (result?.correct
              ? "All three expected rows match. Explain how you handled ties."
              : result?.query === seed
                ? "Orders · source rows"
                : "Check the selected rows, dates and tie-breaker.")}
      </p>
      {result?.rows && (
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                {result.columns.map((c, i) => (
                  <th key={i}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((x, j) => (
                    <td key={j}>{x}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button
        disabled={busy || locked || result?.query !== sql}
        onClick={() =>
          discuss(
            "Review my SQLite query for orders. Keep the latest order_date per order_id, then highest row_id. Explain my result and give one hint.\n" +
              sql +
              "\n" +
              JSON.stringify(
                result.error || {
                  matches: result.correct,
                  columns: result.columns,
                  rows: result.rows.slice(0, 5),
                },
              ).slice(0, 410),
          )
        }
      >
        Discuss result with tutor
      </button>
      <small>
        Shares your query and a result preview with Sarvam. This does not score
        your answer.
      </small>
    </div>
  );
}
