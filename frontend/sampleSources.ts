import type { SourcePacket } from "./sourceStore";

export const SAMPLE_VIDEO_SOURCES: SourcePacket[] = [
  {
    id: "sample-vid-failover",
    kind: "video",
    title: "Database Failover & Replication Lag",
    lang: "en-IN",
    sha256: "sample-vid-failover-v1",
    meta: {
      videoId: "jNQXAC9IVRw",
      durationSec: 494,
      ingestMethod: "Sample lecture",
    },
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    chunks: [
      {
        ref: "00:00",
        startSec: 0,
        text: "When a primary Postgres database crashes right after a customer payment commits, the standby replica may lag by 500 to 900 milliseconds behind the primary WAL stream.",
      },
      {
        ref: "02:15",
        startSec: 135,
        text: "Before promoting the standby, always measure replication lag and fence the old primary to prevent split-brain writes. Promoting blindly risks losing committed transactions.",
      },
      {
        ref: "04:40",
        startSec: 280,
        text: "To verify no paid order was dropped, reconcile the payment gateway webhook ledger against the promoted database order IDs and alert on any mismatch immediately.",
      },
    ],
  },
  {
    id: "sample-vid-idempotency",
    kind: "video",
    title: "API Idempotency Keys (Hindi / English)",
    lang: "hi-IN",
    sha256: "sample-vid-idempotency-v1",
    meta: {
      durationSec: 380,
      ingestMethod: "Sample lecture",
    },
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    chunks: [
      {
        ref: "00:10",
        startSec: 10,
        text: "Network timeout ke baad client retry karta hai. Bina idempotency key ke customer ka payment do baar charge ho sakta hai.",
      },
      {
        ref: "02:05",
        startSec: 125,
        text: "Har payment request ke saath unique key bhejiye aur us key ko transaction result ke saath same database transaction mein UNIQUE constraint ke saath store kijiye.",
      },
      {
        ref: "04:18",
        startSec: 258,
        text: "Verification ke liye do identical concurrent requests bhejiye aur check kijiye ki database mein sirf ek hi row bani aur dono ko same HTTP response mila.",
      },
    ],
  },
];

export const SAMPLE_DOC_SOURCES: SourcePacket[] = [
  {
    id: "sample-doc-locks",
    kind: "document",
    title: "Distributed Locks & Leases Cheat Sheet",
    lang: "en-IN",
    sha256: "sample-doc-locks-v1",
    meta: {
      pageCount: 3,
      docName: "distributed-locks.pdf",
      ingestMethod: "Sample PDF",
    },
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    chunks: [
      {
        ref: "p.1",
        text: "A distributed lock ensures mutual exclusion across multiple worker nodes. Always attach a TTL lease so a crashed node does not hold the lock forever.",
      },
      {
        ref: "p.2",
        text: "TTL leases alone are unsafe under long GC pauses. Issue a monotonically increasing fencing token with each lock acquisition and have the storage layer reject stale tokens.",
      },
      {
        ref: "p.3",
        text: "Test correctness by pausing node A after it acquires token 33, letting node B acquire token 34 and write, then resuming node A and asserting its write is rejected.",
      },
    ],
  },
  {
    id: "sample-doc-sql",
    kind: "document",
    title: "SQL Deduplication & Window Functions",
    lang: "en-IN",
    sha256: "sample-doc-sql-v1",
    meta: {
      pageCount: 2,
      docName: "sql-dedup-notes.pdf",
      ingestMethod: "Sample PDF",
    },
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    chunks: [
      {
        ref: "p.1",
        text: "When webhook retries insert duplicate orders, use ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY order_date DESC, row_id DESC) and keep rn = 1.",
      },
      {
        ref: "p.2",
        text: "Always include a deterministic tie-breaker like row_id DESC so repeated runs produce the exact same row, and verify COUNT(*) equals COUNT(DISTINCT order_id).",
      },
    ],
  },
];
