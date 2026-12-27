import { useState } from "react";
import "./voice-hud.css";

type NodeTone = "neutral" | "active" | "risk" | "ok";

type DiagramNode = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub: string;
  badge?: string;
  tone: NodeTone;
  detail: string;
};

type DiagramEdge = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  lx?: number;
  ly?: number;
  color?: string;
  dashed?: boolean;
};

type DiagramSpec = {
  id: string;
  title: string;
  caption: string;
  invariant: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  defaultFocus: string;
};

const TONE_STYLE: Record<NodeTone, { fill: string; stroke: string; badge: string; text: string }> = {
  neutral: { fill: "#132230", stroke: "#334d63", badge: "#334d63", text: "#cbd5e1" },
  active: { fill: "#0f2f35", stroke: "#14b8a6", badge: "#0d9488", text: "#99f6e4" },
  risk: { fill: "#2c1d0d", stroke: "#f59e0b", badge: "#d97706", text: "#fde68a" },
  ok: { fill: "#0d2b24", stroke: "#10b981", badge: "#059669", text: "#a7f3d0" },
};

export const DIAGRAMS: DiagramSpec[] = [
  {
    id: "failover",
    title: "Database Failover",
    caption: "Why blind standby promotion risks losing recent orders.",
    invariant: "Gate: verify replication lag < 200ms & reconcile order_id checksums before failover",
    defaultFocus: "standby",
    edges: [
      { x1: 112, y1: 92, x2: 112, y2: 120, color: "#14b8a6" },
      { x1: 186, y1: 146, x2: 244, y2: 146, color: "#f59e0b", dashed: true, label: "lag 850ms", lx: 215, ly: 136 },
      { x1: 398, y1: 146, x2: 454, y2: 146, color: "#10b981", label: "gate", lx: 426, ly: 136 },
    ],
    nodes: [
      { id: "lb", x: 34, y: 26, w: 156, h: 64, title: "Load Balancer", sub: "Health checks + routing", tone: "neutral", detail: "Reroutes traffic once readiness checks pass. Must wait for lag gate before switching writes." },
      { id: "primary", x: 34, y: 120, w: 152, h: 64, title: "Primary DB", sub: "Writes committed", badge: "OUTAGE", tone: "risk", detail: "If Primary fails abruptly, the last 850ms of committed writes may never reach the async standby." },
      { id: "standby", x: 244, y: 120, w: 154, h: 64, title: "Standby Replica", sub: "850ms behind primary", badge: "GAP", tone: "risk", detail: "Blind promotion silently drops un-replicated orders and causes split-brain if old primary recovers." },
      { id: "gate", x: 454, y: 120, w: 170, h: 64, title: "Verification Gate", sub: "Lag < 200ms + checksum", badge: "VERIFY", tone: "ok", detail: "Compare write-ahead log LSN, enforce lag SLA, fence old primary, and run canary read/write check." },
    ],
  },
  {
    id: "idempotency",
    title: "API Idempotency",
    caption: "Two identical payment requests arrive at the same millisecond.",
    invariant: "Verify: charge_count(ord_91) === 1 under concurrent load test",
    defaultFocus: "constraint",
    edges: [
      { x1: 184, y1: 60, x2: 242, y2: 100, color: "#14b8a6" },
      { x1: 184, y1: 156, x2: 242, y2: 118, color: "#f59e0b" },
      { x1: 416, y1: 96, x2: 468, y2: 64, color: "#10b981", label: "win", lx: 434, ly: 70 },
      { x1: 416, y1: 120, x2: 468, y2: 154, color: "#f59e0b", label: "dup", lx: 434, ly: 156 },
    ],
    nodes: [
      { id: "reqA", x: 28, y: 28, w: 156, h: 58, title: "Request A", sub: "POST /pay · key=ord_91", badge: "t=0ms", tone: "active", detail: "First arriving HTTP call. Without an atomic lock, both A and B pass a SELECT check simultaneously." },
      { id: "reqB", x: 28, y: 128, w: 156, h: 58, title: "Request B (retry)", sub: "POST /pay · key=ord_91", badge: "t=0ms", tone: "risk", detail: "Duplicate retry sent during network jitter or double-click at the exact same millisecond." },
      { id: "constraint", x: 242, y: 78, w: 174, h: 64, title: "UNIQUE Constraint", sub: "idempotency_key in DB", badge: "LOCK", tone: "active", detail: "Database atomically guarantees only one INSERT succeeds inside a transaction — no race window." },
      { id: "charge", x: 468, y: 28, w: 162, h: 58, title: "Charge Once", sub: "Stores 200 OK payload", badge: "200 OK", tone: "ok", detail: "Request A charges the payment provider exactly once and persists the cached response body." },
      { id: "replay", x: 468, y: 128, w: 162, h: 58, title: "Return Cached", sub: "Zero second charge", badge: "SAFE", tone: "ok", detail: "Request B catches unique-violation, reads Request A's stored result, and replies 200 cleanly." },
    ],
  },
  {
    id: "sql",
    title: "SQL Deduplication",
    caption: "Keep the newest row per order_id without dropping tie-breakers.",
    invariant: "Verify: COUNT(DISTINCT order_id) before === COUNT(*) after",
    defaultFocus: "window",
    edges: [
      { x1: 184, y1: 108, x2: 230, y2: 108, color: "#14b8a6" },
      { x1: 422, y1: 92, x2: 472, y2: 64, color: "#10b981", label: "rn=1", lx: 446, ly: 68 },
      { x1: 422, y1: 124, x2: 472, y2: 152, color: "#f59e0b", label: "rn=2", lx: 446, ly: 152 },
    ],
    nodes: [
      { id: "raw", x: 24, y: 76, w: 160, h: 64, title: "Raw orders Table", sub: "(101, Dec 2, r8 & r4)", tone: "neutral", detail: "Duplicate ingestion creates multiple rows with identical order_id and even identical order_date." },
      { id: "window", x: 230, y: 70, w: 192, h: 76, title: "ROW_NUMBER()", sub: "PARTITION BY order_id\nORDER BY date DESC, row_id DESC", badge: "TIE-BREAK", tone: "active", detail: "Secondary tie-breaker `row_id DESC` makes dedup deterministic when two events share a timestamp." },
      { id: "keep", x: 472, y: 28, w: 158, h: 58, title: "Row 8 · rn = 1", sub: "Newest authoritative row", badge: "KEEP", tone: "ok", detail: "Filtered via `WHERE rn = 1` in outer CTE. Preserves exactly one latest record per order_id." },
      { id: "drop", x: 472, y: 128, w: 158, h: 58, title: "Row 4 · rn = 2", sub: "Stale duplicate tie", badge: "DROP", tone: "risk", detail: "Safely excluded without accidental data loss. Assert final row count matches DISTINCT order_id." },
    ],
  },
  {
    id: "algorithm",
    title: "Algorithm Invariant",
    caption: "Loop invariants catch off-by-one bugs before runtime.",
    invariant: "Invariant: target ∈ [low, high] before every iteration · strictly shrinks range",
    defaultFocus: "mid",
    edges: [
      { x1: 196, y1: 108, x2: 246, y2: 108, color: "#14b8a6" },
      { x1: 400, y1: 92, x2: 454, y2: 64, color: "#10b981", label: "< target", lx: 426, ly: 66 },
      { x1: 400, y1: 124, x2: 454, y2: 152, color: "#f59e0b", label: "≥ target", lx: 426, ly: 152 },
    ],
    nodes: [
      { id: "bounds", x: 26, y: 76, w: 170, h: 64, title: "Search Range", sub: "[2, 5, 9, 14, 21, 33]", badge: "low..high", tone: "neutral", detail: "Keep loop condition `low <= high` aligned with inclusive bounds so edge elements are never skipped." },
      { id: "mid", x: 246, y: 76, w: 154, h: 64, title: "Midpoint Check", sub: "low + (high - low) // 2", badge: "NO OVERFLOW", tone: "active", detail: "Inspect `arr[mid]`. Overflow-safe formula works cleanly across fixed-width integers." },
      { id: "right", x: 454, y: 28, w: 176, h: 58, title: "Move low = mid + 1", sub: "Discards left half", badge: "SHRINKS", tone: "ok", detail: "Strictly increases `low`, guaranteeing O(log n) termination with zero infinite-loop risk." },
      { id: "left", x: 454, y: 128, w: 176, h: 58, title: "Move high = mid - 1", sub: "Discards right half", badge: "TERMINATES", tone: "risk", detail: "Forgetting the `- 1` or `+ 1` breaks termination when `low + 1 === high`." },
    ],
  },
  {
    id: "tradeoff",
    title: "Trade-Off Decision Tree",
    caption: "State the business constraint before picking sync vs. async replication.",
    invariant: "Rule: never name an architecture without stating what it trades away",
    defaultFocus: "sync",
    edges: [
      { x1: 230, y1: 92, x2: 300, y2: 60, color: "#f59e0b", label: "NO loss allowed", lx: 264, ly: 64 },
      { x1: 230, y1: 124, x2: 300, y2: 154, color: "#14b8a6", label: "eventual OK", lx: 264, ly: 152 },
    ],
    nodes: [
      { id: "root", x: 24, y: 74, w: 206, h: 68, title: "Business Constraint?", sub: "Can we lose any committed write?", badge: "DECISION", tone: "active", detail: "Start every system-design answer by naming RPO (data loss tolerance) and latency budget." },
      { id: "sync", x: 300, y: 24, w: 326, h: 64, title: "Synchronous Quorum Write", sub: "Payments · tickets · ledger · RPO = 0", badge: "+15–40ms LATENCY", tone: "risk", detail: "Awaits ack from majority replicas before returning 200 OK. Costs cross-AZ tail latency & availability during partition." },
      { id: "async", x: 300, y: 124, w: 326, h: 64, title: "Async Replica + DLQ Reconcile", sub: "Feeds · analytics · logs · low latency", badge: "RPO ≈ LAG", tone: "ok", detail: "Fast local commit; ship updates via queue/CDC. Monitor p95 lag and alert before SLA breach." },
    ],
  },
];

export function TeachingDiagrams({
  initial = "failover",
  compact = false,
}: {
  initial?: string;
  compact?: boolean;
}) {
  const [selected, setSelected] = useState(initial);
  const active = DIAGRAMS.find((d) => d.id === selected) || DIAGRAMS[0];
  const [focusId, setFocusId] = useState(active.defaultFocus);
  const focused =
    active.nodes.find((n) => n.id === focusId) ||
    active.nodes.find((n) => n.id === active.defaultFocus) ||
    active.nodes[0];

  function pickDiagram(id: string) {
    const next = DIAGRAMS.find((d) => d.id === id) || DIAGRAMS[0];
    setSelected(next.id);
    setFocusId(next.defaultFocus);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compact ? 8 : 10 }}>
      <div className="tourLangPills" role="tablist" aria-label="Engineering diagram templates">
        {DIAGRAMS.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={active.id === d.id}
            aria-pressed={active.id === d.id}
            onClick={() => pickDiagram(d.id)}
          >
            {d.title}
          </button>
        ))}
      </div>

      <div className="svgBoardWrap">
        <div className="svgBoardHead">
          <small>{active.caption}</small>
          <span>Click any node to inspect</span>
        </div>
        <div className="svgBoardScroll">
        <svg
          viewBox="0 0 656 212"
          className="svgBoard"
          role="img"
          aria-label={`${active.title}: ${active.caption}`}
        >
          <defs>
            <marker id="arr-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#14b8a6" />
            </marker>
            <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
            </marker>
            <marker id="arr-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#10b981" />
            </marker>
          </defs>

          {active.edges.map((e, i) => {
            const marker =
              e.color === "#f59e0b"
                ? "url(#arr-amber)"
                : e.color === "#10b981"
                  ? "url(#arr-ok)"
                  : "url(#arr-teal)";
            return (
              <g key={i}>
                <line
                  x1={e.x1}
                  y1={e.y1}
                  x2={e.x2}
                  y2={e.y2}
                  stroke={e.color || "#14b8a6"}
                  strokeWidth="2"
                  strokeDasharray={e.dashed ? "5 4" : undefined}
                  markerEnd={marker}
                />
                {e.label && (
                  <text
                    x={e.lx}
                    y={e.ly}
                    textAnchor="middle"
                    fill={e.color || "#94a3b8"}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                  >
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}

          {active.nodes.map((n) => {
            const st = TONE_STYLE[n.tone];
            const isSel = focused.id === n.id;
            const lines = n.sub.split("\n");
            return (
              <g
                key={n.id}
                className="svgNode"
                role="button"
                tabIndex={0}
                aria-label={`${n.title}: ${n.detail}`}
                onClick={() => setFocusId(n.id)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    setFocusId(n.id);
                  }
                }}
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.w}
                  height={n.h}
                  rx="10"
                  fill={st.fill}
                  stroke={isSel ? "#ffffff" : st.stroke}
                  strokeWidth={isSel ? 2.4 : 1.5}
                />
                {n.badge && (
                  <g>
                    <rect
                      x={n.x + n.w - Math.min(n.badge.length * 6.5 + 14, n.w - 16)}
                      y={n.y - 9}
                      width={Math.min(n.badge.length * 6.5 + 14, n.w - 16)}
                      height="16"
                      rx="8"
                      fill={st.badge}
                    />
                    <text
                      x={n.x + n.w - Math.min(n.badge.length * 6.5 + 14, n.w - 16) / 2}
                      y={n.y + 2}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                    >
                      {n.badge}
                    </text>
                  </g>
                )}
                <text
                  x={n.x + 12}
                  y={n.y + 24}
                  fill="#f8fafc"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {n.title}
                </text>
                {lines.map((line, li) => (
                  <text
                    key={li}
                    x={n.x + 12}
                    y={n.y + 41 + li * 13}
                    fill={st.text}
                    fontSize="10.2"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
        </div>

        <div className={`svgNodeDetail ${focused.tone}`}>
          <div>
            <strong>{focused.title}:</strong> {focused.detail}
          </div>
        </div>
        <p className="svgInvariant">{active.invariant}</p>
      </div>
    </div>
  );
}
