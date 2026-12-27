import { useEffect, useId, useState } from "react";
import { Code2, Download } from "lucide-react";
import "./agui-cards.css";

export interface DiagramPayload {
  title: string;
  caption?: string;
  mermaid: string;
  ref?: string;
}

export function MermaidDiagram({
  diagram,
  onCite,
}: {
  diagram: DiagramPayload;
  onCite?: (ref: string) => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSvg("");
    (async () => {
      try {
        const mod = await import("mermaid");
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "strict",
          fontFamily: "Inter, system-ui, sans-serif",
          flowchart: { curve: "basis" },
        });
        const clean = diagram.mermaid
          .replace(/^```(?:mermaid)?/i, "")
          .replace(/```$/i, "")
          .trim();
        const { svg: rendered } = await mermaid.render(`pc_mmd_${uid}_${Date.now()}`, clean);
        if (active) setSvg(rendered);
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [diagram.mermaid, uid]);

  function downloadSvg() {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(diagram.title || "diagram").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return (
    <div className="aguiCard diagramCard" role="figure" aria-label={diagram.title}>
      <div className="aguiHead">
        <div>
          <small>CONCEPT DIAGRAM</small>
          <b>{diagram.title}</b>
        </div>
        <div className="diagramTools">
          {diagram.ref && (
            <button type="button" className="citePill verified" onClick={() => onCite?.(diagram.ref!)}>
              {diagram.ref}
            </button>
          )}
          <button type="button" onClick={() => setShowCode((v) => !v)} title="Toggle Mermaid source">
            <Code2 size={14} /> {showCode ? "Diagram" : "Code"}
          </button>
          {svg && (
            <button type="button" onClick={downloadSvg} title="Download SVG">
              <Download size={14} /> SVG
            </button>
          )}
        </div>
      </div>

      {!showCode && svg ? (
        <div className="mermaidCanvas" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : !showCode && !failed ? (
        <div className="mermaidLoading">Rendering visual diagram…</div>
      ) : (
        <pre className="mermaidCode">{diagram.mermaid}</pre>
      )}
      {diagram.caption && <p className="diagramCaption">{diagram.caption}</p>}
    </div>
  );
}
