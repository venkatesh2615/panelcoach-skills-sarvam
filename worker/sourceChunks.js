// Pure, dependency-free chunking, SRT/VTT parsing, YouTube validation, and hybrid Int8 retrieval.

export const DIM = 256;
export const MAX_SOURCE_CHARS = 40000;
export const MAX_CHUNKS = 64;

export async function sha256Hex(input) {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractYouTubeId(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const trimmed = raw.trim();
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed);
    const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    let id = null;
    if (host === "youtu.be") {
      id = u.pathname.slice(1).split("/")[0];
    } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id =
        u.searchParams.get("v") ||
        u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ||
        null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function parseTimestamp(str) {
  const m = String(str || "").trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,]\d{1,3})?$/);
  if (!m) return null;
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Parse .srt, .vtt, or timestamped plain text into merged MM:SS study chunks. */
export function parseSrtOrVtt(raw) {
  const clean = String(raw || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/^WEBVTT[^\n]*\n?/i, "")
    .trim();
  if (!clean) return [];

  // Normalize single-newline separated cues (missing blank line before cue timestamp).
  const normalized = clean.replace(/\n(?=(?:\d+\n)?\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}\s*-->)/g, "\n\n");
  const blocks = normalized.split(/\n{2,}/);
  const moments = [];
  let lastLine = "";
  for (const blk of blocks) {
    const lines = blk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx >= 0) {
      const startPart = lines[arrowIdx].split("-->")[0].trim().split(" ")[0];
      const startSec = parseTimestamp(startPart);
      const text = lines
        .slice(arrowIdx + 1)
        .join(" ")
        .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, "")
        .replace(/<\/?c[^>]*>/g, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (startSec !== null && text && text !== lastLine) {
        moments.push({ startSec, text });
        lastLine = text;
      }
    } else {
      // Plain timestamped line like "[02:15] ..." or "02:15 ..."
      const lineMatch = lines.join(" ").match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s+(.+)$/);
      if (lineMatch) {
        const startSec = parseTimestamp(lineMatch[1]);
        const t = lineMatch[2].trim();
        if (startSec !== null && t && t !== lastLine) {
          moments.push({ startSec, text: t });
          lastLine = t;
        }
      }
    }
  }

  if (!moments.length) {
    return chunkText(clean, "seg ", 750).slice(0, MAX_CHUNKS);
  }

  // Group adjacent short captions into ~450-750 char study chunks keeping startSec of first line.
  const out = [];
  let cur = null;
  let total = 0;
  for (const m of moments) {
    if (total >= MAX_SOURCE_CHARS) break;
    if (!cur) {
      cur = { startSec: m.startSec, text: m.text };
    } else if (cur.text.length + m.text.length < 650 && m.startSec - cur.startSec < 90) {
      cur.text += " " + m.text;
    } else {
      out.push({ ref: formatTime(cur.startSec), startSec: cur.startSec, text: cur.text.trim() });
      total += cur.text.length;
      if (out.length >= MAX_CHUNKS) return out;
      cur = { startSec: m.startSec, text: m.text };
    }
  }
  if (cur && out.length < MAX_CHUNKS) {
    out.push({ ref: formatTime(cur.startSec), startSec: cur.startSec, text: cur.text.trim() });
  }
  return out;
}

/** Group timestamped transcript segments ({startSec, durationSec?, text}) into study chapters. */
export function groupTranscriptSegments(segments) {
  const out = [];
  let cur = null;
  let total = 0;
  let lastText = "";
  let maxEnd = 0;
  let truncated = false;
  for (const seg of segments || []) {
    const startSec = Math.max(0, Math.floor(Number(seg?.startSec) || 0));
    const dur = Math.max(0, Number(seg?.durationSec) || 0);
    if (startSec + dur > maxEnd) maxEnd = Math.round(startSec + dur);
    const text = String(seg?.text || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || text === lastText) continue;
    lastText = text;
    if (total >= MAX_SOURCE_CHARS) {
      truncated = true;
      break;
    }
    if (!cur) {
      cur = { startSec, text };
    } else if (cur.text.length + text.length < 650 && startSec - cur.startSec < 90) {
      cur.text += " " + text;
    } else {
      out.push({ ref: formatTime(cur.startSec), startSec: cur.startSec, text: cur.text.trim() });
      total += cur.text.length;
      if (out.length >= MAX_CHUNKS) {
        truncated = true;
        cur = null;
        break;
      }
      cur = { startSec, text };
    }
  }
  if (cur && out.length < MAX_CHUNKS) {
    out.push({ ref: formatTime(cur.startSec), startSec: cur.startSec, text: cur.text.trim() });
  }
  return { chunks: out, durationSec: maxEnd || undefined, truncated };
}

export function chunkText(text, refPrefix = "p.", maxChunk = 900) {
  const normalized = String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/-\n(?=[a-z])/g, "")
    .trim();
  if (!normalized) return [];
  const pieces = normalized.split(/(?<=[.!?।])\s+|\n{2,}/);
  const out = [];
  let cur = "";
  let total = 0;
  for (const raw of pieces) {
    const t = raw.trim();
    if (!t) continue;
    if (total >= MAX_SOURCE_CHARS || out.length >= MAX_CHUNKS) break;
    if (cur && cur.length + t.length + 1 <= maxChunk) {
      cur += " " + t;
    } else {
      if (cur) {
        out.push({ ref: `${refPrefix}${out.length + 1}`, text: cur });
        total += cur.length;
      }
      if (t.length > maxChunk) {
        for (let i = 0; i < t.length && out.length < MAX_CHUNKS && total < MAX_SOURCE_CHARS; i += maxChunk) {
          const slice = t.slice(i, i + maxChunk).trim();
          if (slice) {
            out.push({ ref: `${refPrefix}${out.length + 1}`, text: slice });
            total += slice.length;
          }
        }
        cur = "";
      } else {
        cur = t;
      }
    }
  }
  if (cur && out.length < MAX_CHUNKS && total < MAX_SOURCE_CHARS) {
    out.push({ ref: `${refPrefix}${out.length + 1}`, text: cur });
  }
  return out;
}

export function chunkPages(pages, maxChunk = 950) {
  const out = [];
  let total = 0;
  for (const p of pages || []) {
    const pageNo = Number(p.page) || 1;
    const text = String(p.text || "").trim();
    if (!text) continue;
    const parts = chunkText(text, `p.${pageNo}.`, maxChunk);
    for (const part of parts) {
      if (out.length >= MAX_CHUNKS || total >= MAX_SOURCE_CHARS) return out;
      const ref = parts.length === 1 ? `p.${pageNo}` : part.ref;
      out.push({ ref, text: part.text });
      total += part.text.length;
    }
  }
  return out;
}

/** Pack float embeddings truncated to DIM into compact signed Int8 base64 (1 byte per dim). */
export function packInt8(vectors) {
  if (!Array.isArray(vectors) || !vectors.length) return null;
  const buf = new Int8Array(vectors.length * DIM);
  vectors.forEach((vec, i) => {
    const slice = vec.slice(0, DIM);
    let sq = 0;
    for (let k = 0; k < slice.length; k++) sq += slice[k] * slice[k];
    const norm = Math.sqrt(sq) || 1;
    for (let k = 0; k < slice.length; k++) {
      buf[i * DIM + k] = Math.max(-127, Math.min(127, Math.round((slice[k] / norm) * 127)));
    }
  });
  let bin = "";
  const bytes = new Uint8Array(buf.buffer);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function unpackInt8(b64) {
  if (!b64 || typeof b64 !== "string") return null;
  try {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Int8Array(u8.buffer);
  } catch {
    return null;
  }
}

function tokenize(text) {
  return String(text || "")
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2);
}

/** Hybrid Reciprocal Rank Fusion over lexical overlap + packed Int8 cosine similarity. */
export function hybridRetrieve(chunks, vectorsB64, queryVec, queryText, topK = 4) {
  if (!Array.isArray(chunks) || !chunks.length) return [];
  const k = Math.max(1, Math.min(topK, chunks.length));

  // Lexical ranking
  const qTokens = new Set(tokenize(queryText));
  const lexOrder = chunks
    .map((c, idx) => {
      if (!qTokens.size) return { idx, score: 0 };
      const cTokens = tokenize(c.text + " " + c.ref);
      let hits = 0;
      for (const tok of cTokens) if (qTokens.has(tok)) hits++;
      return { idx, score: hits };
    })
    .sort((a, b) => b.score - a.score);

  // Vector ranking (optional)
  const packed = queryVec && vectorsB64 ? unpackInt8(vectorsB64) : null;
  let vecOrder = null;
  if (packed && packed.length >= chunks.length * DIM) {
    const qSlice = queryVec.slice(0, DIM);
    let qSq = 0;
    for (let j = 0; j < qSlice.length; j++) qSq += qSlice[j] * qSlice[j];
    const qNorm = Math.sqrt(qSq) || 1;
    vecOrder = chunks
      .map((_, idx) => {
        let dot = 0;
        const off = idx * DIM;
        for (let j = 0; j < qSlice.length; j++) {
          dot += (qSlice[j] / qNorm) * ((packed[off + j] || 0) / 127);
        }
        return { idx, score: dot };
      })
      .sort((a, b) => b.score - a.score);
  }

  const rrf = new Map();
  lexOrder.forEach((item, rank) => {
    if (item.score > 0 || !vecOrder) {
      rrf.set(item.idx, (rrf.get(item.idx) || 0) + 1 / (60 + rank));
    }
  });
  if (vecOrder) {
    vecOrder.forEach((item, rank) => {
      rrf.set(item.idx, (rrf.get(item.idx) || 0) + 1.25 / (60 + rank));
    });
  }

  return [...rrf.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([idx, score]) => ({ ...chunks[idx], score: Math.round(score * 10000) / 10000 }));
}

export function quoteInChunks(quote, chunks) {
  const q = String(quote || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  if (q.length < 8 || !Array.isArray(chunks)) return null;
  for (const c of chunks) {
    const text = String(c.text || "").normalize("NFC").replace(/\s+/g, " ").toLowerCase();
    if (text.includes(q)) return c.ref;
  }
  return null;
}
