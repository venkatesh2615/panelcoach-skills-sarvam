import test from "node:test";
import assert from "node:assert/strict";
import {
  chunkPages,
  chunkText,
  extractYouTubeId,
  groupTranscriptSegments,
  hybridRetrieve,
  packInt8,
  parseSrtOrVtt,
  quoteInChunks,
} from "./sourceChunks.js";

import { parseGradioComplete } from "./sources.js";

test("extractYouTubeId validates all standard YouTube URL shapes and rejects non-YouTube URLs", () => {
  assert.equal(extractYouTubeId("https://www.youtube.com/watch?v=jNQXAC9IVRw"), "jNQXAC9IVRw");
  assert.equal(extractYouTubeId("https://youtu.be/jNQXAC9IVRw?t=5"), "jNQXAC9IVRw");
  assert.equal(extractYouTubeId("https://youtube.com/shorts/jNQXAC9IVRw"), "jNQXAC9IVRw");
  assert.equal(extractYouTubeId("https://www.youtube-nocookie.com/embed/jNQXAC9IVRw"), "jNQXAC9IVRw");
  assert.equal(extractYouTubeId("https://evil.example/watch?v=jNQXAC9IVRw"), null);
  assert.equal(extractYouTubeId("https://youtu.be/short"), null);
});

test("parseSrtOrVtt merges adjacent captions and preserves MM:SS timestamps", () => {
  const srt = `1
00:00:02,000 --> 00:00:06,000
Replication lag happens when standby trails primary.

2
00:00:07,000 --> 00:00:12,000
Always check lag before promoting the standby database.`;
  const chunks = parseSrtOrVtt(srt);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].ref, "00:02");
  assert.equal(chunks[0].startSec, 2);
  assert.ok(chunks[0].text.includes("Replication lag"));
  assert.ok(chunks[0].text.includes("promoting the standby"));
});

test("chunkPages preserves exact page refs and quoteInChunks verifies verbatim substrings", () => {
  const chunks = chunkPages([
    { page: 1, text: "Use idempotency keys for payment retries to avoid double charges." },
    { page: 2, text: "Fence the old primary before routing writes to the promoted replica." },
  ]);
  assert.equal(chunks[0].ref, "p.1");
  assert.equal(chunks[1].ref, "p.2");
  assert.equal(quoteInChunks("Fence the old primary", chunks), "p.2");
  assert.equal(quoteInChunks("invented quote not in PDF", chunks), null);
});

test("hybridRetrieve ranks matching chunk first using packed Int8 embeddings and lexical overlap", () => {
  const chunks = [
    { ref: "p.1", text: "CSS grid layout aligns dashboard cards smoothly." },
    { ref: "p.2", text: "Postgres failover requires checking replication lag below 200ms." },
    { ref: "p.3", text: "HTTP caching uses ETag headers for conditional GET." },
  ];
  const vecs = packInt8([
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
  ]);
  const hits = hybridRetrieve(chunks, vecs, [0, 0.99, 0.01, 0], "database replication lag", 2);
  assert.equal(hits[0].ref, "p.2");
  assert.equal(hits.length, 2);
});

test("chunkText splits oversized paragraphs safely under maxChunk", () => {
  const out = chunkText("Word ".repeat(400), "p.", 300);
  assert.ok(out.length >= 6);
  assert.equal(out[0].ref, "p.1");
  assert.ok(out.every((c) => c.text.length <= 300));
});

test("parseGradioComplete extracts JSON payload from Gradio SSE complete event", () => {
  const sse = `event: heartbeat\ndata: null\n\nevent: complete\ndata: ["{\\"ok\\":true,\\"title\\":\\"Demo\\",\\"chunks\\":[{\\"ref\\":\\"00:01\\",\\"startSec\\":1,\\"text\\":\\"Hello\\"}]}"]\n\n`;
  const parsed = parseGradioComplete(sse);
  assert.equal(parsed?.ok, true);
  assert.equal(parsed?.title, "Demo");
  assert.equal(parsed?.chunks?.[0]?.ref, "00:01");

  const errSse = `event: error\ndata: "boom"\n\n`;
  assert.equal(parseGradioComplete(errSse), null);
});

test("parseSrtOrVtt handles UTF-8 BOM, inline VTT tags, and rolling duplicates", () => {
  const vtt = "\uFEFFWEBVTT\n\n00:00:01.000 --> 00:00:04.000\n<c>Hello</c> <00:00:02.000>world\n00:00:04.000 --> 00:00:06.000\nHello world\n00:00:06.000 --> 00:00:09.000\nNext concept.";
  const chunks = parseSrtOrVtt(vtt);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].ref, "00:01");
  assert.equal((chunks[0].text.match(/Hello world/g) || []).length, 1);
  assert.ok(chunks[0].text.includes("Next concept."));
});

test("groupTranscriptSegments merges Supadata/TranscriptAPI segments with timestamps and dedup", () => {
  const out = groupTranscriptSegments([
    { startSec: 0, durationSec: 4, text: "Welcome to the lecture" },
    { startSec: 4, durationSec: 4, text: "Welcome to the lecture" },
    { startSec: 95, durationSec: 5, text: "Now discuss replication lag" },
  ]);
  assert.equal(out.chunks.length, 2);
  assert.equal(out.chunks[0].ref, "00:00");
  assert.equal(out.chunks[0].startSec, 0);
  assert.equal(out.chunks[1].ref, "01:35");
  assert.equal(out.chunks[1].startSec, 95);
  assert.equal(out.durationSec, 100);
  assert.equal(out.truncated, false);
});
