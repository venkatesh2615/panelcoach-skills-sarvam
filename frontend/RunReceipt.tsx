import { Download, ShieldCheck } from "lucide-react";

export interface ReceiptEntry {
  at: string;
  step: string;
  provider: string;
  model: string;
  endpoint: string;
  latency_ms: number | null;
  status: "live" | "sample" | "error";
  lang: string;
}

export function RunReceipt({
  entries,
  mode,
  sourceMethod,
}: {
  entries: ReceiptEntry[];
  mode: string;
  sourceMethod?: string;
}) {
  function downloadReceipt() {
    const payload = {
      schema: "panelcoach-receipt/1",
      exportedAt: new Date().toISOString(),
      mode,
      sourceIngestMethod: sourceMethod || null,
      liveCallsCount: entries.filter((e) => e.status === "live").length,
      note: "Redacted telemetry receipt. Contains zero learner transcripts, prompts, documents, audio, or API keys.",
      steps: entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `panelcoach-receipt-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const liveCount = entries.filter((e) => e.status === "live").length;

  return (
    <details className="runReceiptBox">
      <summary>
        <ShieldCheck size={14} />
        <span>
          Who ran live · {liveCount} {liveCount === 1 ? "call" : "calls"}
        </span>
      </summary>
      <div className="runReceiptBody">
        {sourceMethod && (
          <div className="receiptRow">
            <b>Source</b>
            <span>{sourceMethod}</span>
          </div>
        )}
        {entries.length === 0 ? (
          <p className="receiptEmpty">
            Ask a question, generate a quiz, or draw a diagram to inspect real model calls.
          </p>
        ) : (
          <div className="receiptList">
            {entries.slice(-6).reverse().map((e, idx) => (
              <div className="receiptRow" key={e.at + idx}>
                <b>{e.step}</b>
                <span>
                  {e.model}
                  {e.latency_ms !== null ? ` · ${e.latency_ms}ms` : ""}
                  {e.status === "error" ? " · err" : ""}
                </span>
              </div>
            ))}
          </div>
        )}
        <button type="button" className="receiptDownloadBtn" onClick={downloadReceipt}>
          <Download size={13} /> Download receipt (.json)
        </button>
      </div>
    </details>
  );
}
