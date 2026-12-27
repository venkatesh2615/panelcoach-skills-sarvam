import { useEffect, useId, useState } from "react";
import { Code2, Download, Maximize2, X } from "lucide-react";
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
  const [expanded, setExpanded] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setTheme(root.dataset.theme));
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const [portrait, setPortrait] = useState(() => window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setPortrait(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSvg("");
    (async () => {
      try {
        const mod = await import("mermaid");
        const mermaid = mod.default;
        const style = getComputedStyle(document.documentElement);
        const token = (name: string) => style.getPropertyValue("--pc-" + name).trim();
        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          securityLevel: "strict",
          fontFamily: "Inter, system-ui, sans-serif",
          themeVariables: {
            darkMode: theme === "dark",
            background: token("canvas"),
            primaryColor: token("raised"),
            primaryTextColor: token("text"),
            primaryBorderColor: token("action"),
            secondaryColor: token("surface"),
            secondaryTextColor: token("text"),
            secondaryBorderColor: token("brand"),
            tertiaryColor: token("canvas"),
            tertiaryTextColor: token("text"),
            tertiaryBorderColor: token("control"),
            lineColor: token("muted"),
            fontSize: "13px",
          },
          flowchart: {
            curve: "basis",
            padding: portrait ? 6 : 14,
            nodeSpacing: portrait ? 14 : 34,
            rankSpacing: portrait ? 20 : 44,
          },
        });
        const clean = diagram.mermaid
          .replace(/^```(?:mermaid)?/i, "")
          .replace(/```$/i, "")
          .trim();
        const layout = portrait ? clean.replace(/^(flowchart|graph)\s+LR\b/i, "$1 TD") : clean;
        const { svg: rendered } = await mermaid.render(`pc_mmd_${uid}_${Date.now()}`, layout);
        if (active) setSvg(rendered);
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [diagram.mermaid, uid, portrait, theme]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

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
    <>
      <div className="aguiCard diagramCardClean" role="figure" aria-label={diagram.title}>
        <div className="diagramHeaderClean">
          <h3>{diagram.title}</h3>
          {diagram.ref && (
            <button type="button" className="citePill verified" onClick={() => onCite?.(diagram.ref!)}>
              {diagram.ref}
            </button>
          )}
        </div>

        <div className="mermaidViewport">
          <div className="diagramFloatTools">
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              title={showCode ? "Show diagram" : "View Mermaid code"}
              aria-label={showCode ? "Show diagram" : "View Mermaid code"}
            >
              <Code2 size={14} />
            </button>
            {svg && (
              <button
                type="button"
                onClick={downloadSvg}
                title="Download SVG"
                aria-label="Download SVG"
              >
                <Download size={14} />
              </button>
            )}
            {svg && !showCode && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="Expand diagram"
                aria-label="Expand diagram"
              >
                <Maximize2 size={14} />
              </button>
            )}
          </div>

          {!showCode && svg ? (
            <div
              className="mermaidCanvasClean"
              onClick={() => setExpanded(true)}
              title="Click to expand"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : !showCode && !failed ? (
            <div className="mermaidLoading">Rendering diagram…</div>
          ) : (
            <pre className="mermaidCode">{diagram.mermaid}</pre>
          )}
        </div>

        {diagram.caption && <p className="diagramCaptionClean">{diagram.caption}</p>}
      </div>

      {expanded && svg && (
        <div
          className="mermaidModalBackdrop"
          role="dialog"
          aria-modal="true"
          aria-label={diagram.title}
          onClick={() => setExpanded(false)}
        >
          <div className="mermaidModalCard" onClick={(e) => e.stopPropagation()}>
            <div className="mermaidModalHead">
              <div>
                <small>DIAGRAM PREVIEW</small>
                <h3>{diagram.title}</h3>
              </div>
              <div className="mermaidModalActions">
                <button type="button" onClick={downloadSvg}>
                  <Download size={14} /> SVG
                </button>
                <button type="button" onClick={() => setExpanded(false)} aria-label="Close preview">
                  <X size={16} /> Close
                </button>
              </div>
            </div>
            <div className="mermaidModalBody" dangerouslySetInnerHTML={{ __html: svg }} />
            {diagram.caption && <p className="diagramCaptionClean">{diagram.caption}</p>}
          </div>
        </div>
      )}
    </>
  );
}
