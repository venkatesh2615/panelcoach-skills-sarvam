import init from "sql.js";
import wasm from "sql.js/dist/sql-wasm.wasm?url";
self.onmessage = async ({ data }) => {
  try {
    const SQL = await init({ locateFile: () => wasm });
    const db = new SQL.Database();
    db.run(
      "CREATE TABLE orders(row_id INTEGER PRIMARY KEY,order_id INTEGER,order_date TEXT,amount INTEGER); INSERT INTO orders VALUES(1,1041,'2026-01-12',90),(2,1042,'2026-02-01',58),(3,1042,'2026-02-14',73),(4,1043,'2026-02-17',80),(5,1043,'2026-02-17',85); PRAGMA query_only=ON;",
    );
    const query = data.trim().replace(/;$/, "");
    if (
      !/^(select|with)\s/i.test(query) ||
      query.includes(";") ||
      /\b(randomblob|zeroblob|printf|format|load_extension|attach|pragma|recursive)\b/i.test(
        query,
      )
    )
      throw Error("Use a single SELECT or WITH query.");
    const result = db.exec("SELECT * FROM (" + query + ") LIMIT 31")[0];
    if (!result) throw Error("No rows returned. Check your filter.");
    const { columns, values } = result;
    const ids = values.map((row) => row[columns.indexOf("row_id")]).sort();
    const correct =
      JSON.stringify(ids) === "[1,3,5]" &&
      values.every((row) => {
        const id = row[columns.indexOf("row_id")];
        return (
          row[columns.indexOf("amount")] === { 1: 90, 3: 73, 5: 85 }[id] &&
          row[columns.indexOf("order_id")] ===
            { 1: 1041, 3: 1042, 5: 1043 }[id] &&
          row[columns.indexOf("order_date")] ===
            { 1: "2026-01-12", 3: "2026-02-14", 5: "2026-02-17" }[id]
        );
      });
    self.postMessage({
      columns: columns.slice(0, 10),
      rows: values
        .slice(0, 30)
        .map((row) => row.slice(0, 10).map((x) => String(x).slice(0, 80))),
      correct,
    });
    db.close();
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
