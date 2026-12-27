import { useState } from "react";
import { Activity, ChevronDown, ChevronUp, Sparkles, X } from "lucide-react";
import "./voice-hud.css";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";
export type RoleTone = "lead" | "specialist" | "tutor";

export type TraceEntry = {
  id: string;
  at: string;
  label: string;
  detail?: string;
  tone?: "teal" | "amber" | "emerald" | "slate";
};

const ORB_LABELS: Record<OrbState, string> = {
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking…",
  speaking: "Speaking",
};

export function VoiceOrb({
  state,
  tone = "lead",
  label,
  sublabel,
  size = "md",
  onClick,
  ariaLabel,
}: {
  state: OrbState;
  tone?: RoleTone;
  label?: string;
  sublabel?: string;
  size?: "sm" | "md";
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const toneClass = tone === "lead" ? "" : ` tone-${tone}`;
  const sizeClass = size === "sm" ? " sm" : "";
  const content = (
    <>
      <span className="orbRing" aria-hidden />
      <span className="orbArc" aria-hidden />
      <span className="orbBars" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
    </>
  );
  return (
    <div className="voiceOrbWrap">
      {onClick ? (
        <button
          type="button"
          className={`voiceOrbBtn state-${state}${toneClass}${sizeClass}`}
          onClick={onClick}
          aria-label={ariaLabel || `${ORB_LABELS[state]} voice orb`}
        >
          {content}
        </button>
      ) : (
        <div
          role="img"
          aria-label={ariaLabel || `${ORB_LABELS[state]} voice status`}
          className={`voiceOrbBtn state-${state}${toneClass}${sizeClass}`}
          style={{ cursor: "default" }}
        >
          {content}
        </div>
      )}
      {(label || sublabel) && (
        <div className="voiceOrbLabel">
          <strong>{label || ORB_LABELS[state]}</strong>
          {sublabel && <small>{sublabel}</small>}
        </div>
      )}
    </div>
  );
}

const FILLER_RE = /\b(um+|uh+|er+|ah+|like|basically|actually|you know|sort of|kind of)\b/gi;

export function computePace(text: string, startedAtMs: number | null) {
  const clean = text.trim();
  if (!clean) return { words: 0, wpm: 0, fillers: 0 };
  const words = clean.split(/\s+/).filter(Boolean).length;
  const fillers = (clean.match(FILLER_RE) || []).length;
  const elapsedMin = startedAtMs ? Math.max((Date.now() - startedAtMs) / 60000, 0.12) : 0.25;
  const wpm = words >= 4 ? Math.min(280, Math.round(words / elapsedMin)) : 0;
  return { words, wpm, fillers };
}

export function PaceBadge({
  words,
  wpm,
  fillers,
}: {
  words: number;
  wpm: number;
  fillers: number;
}) {
  if (words < 3) {
    return (
      <span className="pacePill" aria-label="Speaking pace waiting for speech">
        Pace <strong>–</strong> · Fillers <strong>0</strong>
      </span>
    );
  }
  const fast = wpm > 170;
  const manyFillers = fillers >= 3;
  return (
    <span
      className={"pacePill" + (fast || manyFillers ? " warn" : "")}
      aria-label={`Speaking pace ${wpm} words per minute, ${fillers} filler words`}
    >
      {wpm > 0 ? (
        <>
          <strong>{wpm}</strong> WPM
        </>
      ) : (
        <>
          <strong>{words}</strong> words
        </>
      )}
      <span>·</span>
      Fillers <strong>{fillers}</strong>
    </span>
  );
}

export function MilestoneStepper({
  currentTurn,
  totalQuota,
  isIntervention,
  connected,
  right,
}: {
  currentTurn: number;
  totalQuota: number;
  isIntervention: boolean;
  connected: boolean;
  right?: React.ReactNode;
}) {
  const total = Math.max(totalQuota, 1);
  const ratio = currentTurn > 0 ? currentTurn / total : 0;
  const stageIdx = !connected
    ? 0
    : currentTurn > total
      ? 4
      : isIntervention
        ? 3
        : currentTurn <= 2
          ? 1
          : ratio <= 0.75
            ? 2
            : 3;

  const stages = ["Lobby", "Warm-up", "Core panel", isIntervention ? "Deep dive" : "Probe", "Wrap-up"];
  return (
    <div className="milestoneBar" role="navigation" aria-label="Interview stage progress">
      <div className="milestoneSteps">
        {stages.map((name, i) => (
          <span
            key={name}
            className={
              "milestoneStep" +
              (i < stageIdx ? " done" : i === stageIdx ? " active" : "")
            }
            aria-current={i === stageIdx ? "step" : undefined}
          >
            <i className="dot" aria-hidden />
            {name}
          </span>
        ))}
      </div>
      <div className="milestoneRight">{right}</div>
    </div>
  );
}

export function CoachingNudge({
  text,
  tone = "teal",
  onDismiss,
}: {
  text: string;
  tone?: "teal" | "amber";
  onDismiss: () => void;
}) {
  return (
    <div
      className={"nudgePill" + (tone === "amber" ? " tone-amber" : "")}
      role="status"
      aria-live="polite"
    >
      <Sparkles size={14} aria-hidden />
      <span>{text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss coaching tip">
        <X size={14} />
      </button>
    </div>
  );
}

export function AgentTraceHud({
  entries,
  open,
  onToggle,
}: {
  entries: TraceEntry[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="traceHudWrap">
      <button
        type="button"
        className="traceToggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="traceDot" aria-hidden />
        <Activity size={12} aria-hidden />
        Trace · {entries.length}
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
    </div>
  );
}

export function AgentTraceDrawer({
  entries,
  onClose,
}: {
  entries: TraceEntry[];
  onClose: () => void;
}) {
  return (
    <aside className="traceDrawer" aria-label="Live multi-agent trace log">
      <div className="traceDrawerHeader">
        <span>Live Multi-Agent Trace</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide trace log"
          style={{
            background: "transparent",
            border: 0,
            color: "#94a3b8",
            padding: 0,
            minHeight: 0,
            cursor: "pointer",
          }}
        >
          <X size={13} />
        </button>
      </div>
      {entries.length === 0 ? (
        <small style={{ color: "#64748b" }}>
          Waiting for planner, supervisor &amp; Prism events…
        </small>
      ) : (
        <ul className="traceList">
          {entries.slice(-12).reverse().map((e) => (
            <li key={e.id}>
              <time>{e.at}</time>
              <span className={`tDot ${e.tone || "teal"}`} aria-hidden />
              <span>
                <b style={{ color: "#e2e8f0" }}>{e.label}</b>
                {e.detail ? ` — ${e.detail}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
