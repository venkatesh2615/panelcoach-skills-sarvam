// Document Coach & Video Coach API handler (works for both signed-in D1 users and Guests).
import { parsePages, sarvam } from "./sarvam.js";
import { voices } from "./catalog.js";
import {
  chunkPages,
  chunkText,
  extractYouTubeId,
  groupTranscriptSegments,
  hybridRetrieve,
  MAX_SOURCE_CHARS,
  packInt8,
  parseSrtOrVtt,
  sha256Hex,
} from "./sourceChunks.js";

const json = (x, status = 200) => Response.json(x, { status });
// Elevated limits for hackathon & panel evaluation testing; tighten per-plan before general production.
const MAX_DOCS_PER_OWNER = 100;
const MAX_DOC_BYTES = 8 * 1024 * 1024;
const MAX_DOC_PAGES = 12;

async function fetchYouTubeTitle(videoId) {
  try {
    const u = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const r = await fetch(u, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const d = await r.json();
    return typeof d?.title === "string" && d.title.trim() ? d.title.trim().slice(0, 100) : null;
  } catch {
    return null;
  }
}

async function fetchSupadataTranscript(apiKey, videoId) {
  if (!apiKey) return null;
  try {
    const url = `https://api.supadata.ai/v1/transcript?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&text=false&mode=native`;
    const r = await fetch(url, {
      headers: { "x-api-key": apiKey, "User-Agent": "panelcoach/1.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (r.status !== 200) return null;
    const data = await r.json();
    const content = Array.isArray(data?.content) ? data.content : [];
    if (!content.length) return null;
    const grouped = groupTranscriptSegments(
      content.map((c) => ({
        startSec: (Number(c?.offset) || 0) / 1000,
        durationSec: (Number(c?.duration) || 0) / 1000,
        text: c?.text || "",
      })),
    );
    if (!grouped.chunks.length) return null;
    return {
      ok: true,
      method: "Supadata captions",
      metric: "studio:yt_supadata",
      lang: data?.lang,
      ...grouped,
    };
  } catch {
    return null;
  }
}

async function fetchTranscriptApi(apiKey, videoId) {
  if (!apiKey) return null;
  try {
    const url = `https://transcriptapi.com/api/v2/youtube/transcript?video_url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json&include_timestamp=true`;
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}`, "User-Agent": "panelcoach/1.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (r.status !== 200) return null;
    const data = await r.json();
    const list = Array.isArray(data?.transcript) ? data.transcript : [];
    if (!list.length) return null;
    const grouped = groupTranscriptSegments(
      list.map((c) => ({
        startSec: Number(c?.start) || 0,
        durationSec: Number(c?.duration) || 0,
        text: c?.text || "",
      })),
    );
    if (!grouped.chunks.length) return null;
    return {
      ok: true,
      method: "TranscriptAPI captions",
      metric: "studio:yt_transcriptapi",
      lang: data?.language,
      ...grouped,
    };
  } catch {
    return null;
  }
}

function validDocMagic(bytes) {
  if (bytes.length < 8) return false;
  const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d; // %PDF-
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return pdf || png || jpg;
}

async function safeJson(req, check) {
  try {
    return await req.json();
  } catch {
    check(false, "Invalid JSON request body.", 400);
  }
}

async function signVideoToken(agentKey, ytUrl) {
  const ts = String(Math.floor(Date.now() / 1000));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(agentKey || ""),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${ts}:${ytUrl}`)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${ts}:${hex}`;
}

async function embedChunks(key, chunks) {
  if (!key || !chunks.length) return null;
  try {
    const allVectors = [];
    const target = chunks.slice(0, 64);
    for (let i = 0; i < target.length; i += 32) {
      const batch = target.slice(i, i + 32).map((c) => c.text.slice(0, 1200));
      const res = await sarvam(key, "v2/embeddings", {
        model: "embeddinggemma-2",
        input: batch,
      });
      const vectors = (res?.data || []).map((d) => d.embedding).filter(Array.isArray);
      if (vectors.length !== batch.length) return null;
      allVectors.push(...vectors);
    }
    return allVectors.length === target.length ? packInt8(allVectors) : null;
  } catch {
    return null;
  }
}

async function embedQuery(key, query) {
  if (!key || !query?.trim()) return null;
  try {
    const res = await sarvam(key, "v2/embeddings", {
      model: "embeddinggemma-2",
      input: [query.slice(0, 800)],
    });
    return Array.isArray(res?.data?.[0]?.embedding) ? res.data[0].embedding : null;
  } catch {
    return null;
  }
}

async function saveForOwner(sql, owner, packet, vectorsB64) {
  if (!owner) return packet;
  const existing = await sql(
    "SELECT id, kind, title, lang, meta_json, chunks_json, created_at, updated_at FROM study_sources WHERE owner=? AND sha256=?",
    owner,
    packet.sha256,
  ).first();
  if (existing) {
    return {
      id: existing.id,
      kind: existing.kind,
      title: existing.title,
      lang: existing.lang,
      sha256: packet.sha256,
      meta: JSON.parse(existing.meta_json),
      chunks: JSON.parse(existing.chunks_json),
      createdAt: new Date(existing.created_at).toISOString(),
      updatedAt: new Date(existing.updated_at).toISOString(),
      reused: true,
    };
  }
  const countRow = await sql("SELECT count(*) AS n FROM study_sources WHERE owner=?", owner).first();
  if ((countRow?.n || 0) >= MAX_DOCS_PER_OWNER) {
    throw new Response("You can keep up to 15 study sources. Delete one from Sources first.", { status: 409 });
  }
  const now = Date.now();
  await sql(
    "INSERT INTO study_sources(id,owner,kind,sha256,title,lang,meta_json,chunks_json,vectors_b64,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    packet.id,
    owner,
    packet.kind,
    packet.sha256,
    packet.title,
    packet.lang,
    JSON.stringify(packet.meta),
    JSON.stringify(packet.chunks),
    vectorsB64,
    now,
    now,
  ).run();
  return packet;
}

export function parseGradioComplete(sseText) {
  const lines = String(sseText || "").split(/\r?\n/);
  let inComplete = false;
  for (const line of lines) {
    if (line.startsWith("event:")) {
      inComplete = line.slice(6).trim() === "complete";
      continue;
    }
    if (inComplete && line.startsWith("data:")) {
      const payload = JSON.parse(line.slice(5).trim());
      if (Array.isArray(payload) && typeof payload[0] === "string") {
        return JSON.parse(payload[0]);
      }
      if (Array.isArray(payload) && payload[0] && typeof payload[0] === "object") {
        return payload[0];
      }
      return null;
    }
  }
  return null;
}

async function fetchVideoIngest(backend, agentKey, ytUrl, videoId) {
  // HF ZeroGPU serves the Gradio SPA shell / 405 on custom HTTP routes,
  // so call the Gradio API endpoint first (same pattern as agentOnline).
  const gradioBase = `${backend}/gradio_api/call/ingest_video`;
  try {
    const authToken = agentKey ? await signVideoToken(agentKey, ytUrl) : "";
    const start = await fetch(gradioBase, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [ytUrl, authToken] }),
      signal: AbortSignal.timeout(15000),
    });
    if (start.ok) {
      const { event_id } = await start.json();
      if (event_id) {
        const evt = await fetch(`${gradioBase}/${encodeURIComponent(event_id)}`, {
          signal: AbortSignal.timeout(90000),
        });
        if (evt.ok) {
          const parsed = parseGradioComplete(await evt.text());
          if (parsed && typeof parsed === "object") {
            return { ok: Boolean(parsed.ok), data: parsed };
          }
        }
      }
    }
  } catch {
    // Fall through to direct /ingest-video for non-Gradio local backends.
  }
  const res = await fetch(`${backend}/ingest-video`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${agentKey}`,
    },
    body: JSON.stringify({ url: ytUrl, videoId }),
    signal: AbortSignal.timeout(95000),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok && Boolean(data?.ok), data };
}

export async function handleSources(req, e, sql, check, path, day, owner, ipHash) {
  const bump = (key) =>
    sql("INSERT INTO limits VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET count=count+1 RETURNING count", key, day).first();

  if (path === "sources" && req.method === "GET") {
    check(owner, "Sign in to view saved sources", 401);
    const rows = (
      await sql(
        "SELECT id,kind,title,lang,meta_json,chunks_json,created_at,updated_at FROM study_sources WHERE owner=? ORDER BY updated_at DESC LIMIT 30",
        owner,
      ).all()
    ).results;
    return json(
      rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        lang: r.lang,
        meta: JSON.parse(r.meta_json),
        chunks: JSON.parse(r.chunks_json),
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      })),
    );
  }

  const idMatch = path.match(/^sources\/([a-f0-9-]{8,64})$/);
  if (idMatch) {
    check(owner, "Sign in required", 401);
    const id = idMatch[1];
    if (req.method === "GET") {
      const r = await sql(
        "SELECT id,kind,title,lang,meta_json,chunks_json,created_at,updated_at FROM study_sources WHERE id=? AND owner=?",
        id,
        owner,
      ).first();
      check(r, "Source not found", 404);
      return json({
        id: r.id,
        kind: r.kind,
        title: r.title,
        lang: r.lang,
        meta: JSON.parse(r.meta_json),
        chunks: JSON.parse(r.chunks_json),
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      });
    }
    if (req.method === "DELETE") {
      await sql("DELETE FROM study_sources WHERE id=? AND owner=?", id, owner).run();
      return json({ ok: true });
    }
  }

  if (path === "sources/retrieve" && req.method === "POST") {
    const limitKey = owner ? `ret-src:${owner}` : `ret-src-ip:${ipHash}`;
    // Elevated 50x for hackathon & panel evaluation testing; tighten per-plan before general production.
    check((await bump(limitKey)).count <= (owner ? 3000 : 1250), "Daily search limit reached", 429);
    const b = await safeJson(req, check);
    const query = String(b.query || "").trim();
    check(query.length >= 2 && query.length <= 600, "Enter a question to search", 400);
    let chunks = Array.isArray(b.chunks) ? b.chunks.slice(0, 64) : [];
    let vectorsB64 = null;
    if (b.sourceId && owner) {
      const row = await sql("SELECT chunks_json,vectors_b64 FROM study_sources WHERE id=? AND owner=?", b.sourceId, owner).first();
      if (row) {
        chunks = JSON.parse(row.chunks_json);
        vectorsB64 = row.vectors_b64;
      }
    }
    check(chunks.length > 0, "No passages available", 400);
    const qVec = vectorsB64 ? await embedQuery(e.SARVAM_API_KEY, query) : null;
    await bump("studio:source_retrieve");
    return json({ hits: hybridRetrieve(chunks, vectorsB64, qVec, query, 4) });
  }

  if (path === "sources/document" && req.method === "POST") {
    const limitKey = owner ? `doc-src:${owner}` : `doc-src-ip:${ipHash}`;
    const used = (await bump(limitKey)).count;
    // Elevated 50x for hackathon & panel evaluation testing; tighten per-plan before general production.
    check(used <= (owner ? 750 : 200), "Daily document coach limit reached. Try pasting notes instead.", 429);

    const form = await req.formData();
    const file = form.get("file");
    const lang = String(form.get("lang") || "en-IN");
    check(Object.hasOwn(voices, lang), "Choose a supported language", 400);
    check(file instanceof File && file.size > 0 && file.size <= MAX_DOC_BYTES, "Upload a PDF, PNG, or JPG up to 8 MB.", 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    check(validDocMagic(bytes), "Only valid PDF, PNG, or JPG files are supported.", 400);
    const sha256 = await sha256Hex(bytes);

    if (owner) {
      const dup = await sql(
        "SELECT id,kind,title,lang,meta_json,chunks_json,created_at,updated_at FROM study_sources WHERE owner=? AND sha256=?",
        owner,
        sha256,
      ).first();
      if (dup) {
        return json({
          id: dup.id,
          kind: dup.kind,
          title: dup.title,
          lang: dup.lang,
          sha256,
          meta: JSON.parse(dup.meta_json),
          chunks: JSON.parse(dup.chunks_json),
          createdAt: new Date(dup.created_at).toISOString(),
          updatedAt: new Date(dup.updated_at).toISOString(),
          reused: true,
        });
      }
    }

    let pages;
    let docPages = 0;
    try {
      pages = await parsePages(
        e.SARVAM_API_KEY,
        file,
        (u) => {
          docPages = Number(u?.pages || 0);
        },
        lang,
      );
      await bump("studio:doc_ai");
      if (docPages > 0) {
        await sql(
          "INSERT INTO limits VALUES(?,?,?) ON CONFLICT(ip,day) DO UPDATE SET count=count+?",
          "studio:doc_pages",
          day,
          docPages,
          docPages,
        ).first().catch(() => {});
      }
    } catch (err) {
      const msg = String(err?.message || "");
      throw new Response(
        msg.includes("No text")
          ? "No readable text found. Try a clearer scan or paste notes directly."
          : "Could not read this document (it may be encrypted, corrupt, or timed out). Try pasting notes instead.",
        { status: 422 },
      );
    }
    check(pages.length <= MAX_DOC_PAGES, `This document has ${pages.length} pages. Limit is ${MAX_DOC_PAGES} pages.`, 422);
    const chunks = chunkPages(pages, 950);
    check(chunks.length > 0, "No readable passages found in this document.", 422);
    const vectorsB64 = await embedChunks(e.SARVAM_API_KEY, chunks);
    const title = String(form.get("title") || file.name.replace(/\.(pdf|png|jpe?g)$/i, "")).trim().slice(0, 100) || "Study Document";
    const nowIso = new Date().toISOString();
    const packet = {
      id: crypto.randomUUID(),
      kind: "document",
      title,
      lang,
      sha256,
      meta: { pageCount: pages.length, docName: file.name.slice(0, 120), ingestMethod: "Document AI" },
      chunks,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return json(await saveForOwner(sql, owner, packet, vectorsB64));
  }

  if (path === "sources/note" && req.method === "POST") {
    const limitKey = owner ? `note-src:${owner}` : `note-src-ip:${ipHash}`;
    // Elevated 50x for hackathon & panel evaluation testing; tighten per-plan before general production.
    check((await bump(limitKey)).count <= (owner ? 1500 : 500), "Daily note limit reached", 429);
    const b = await safeJson(req, check);
    const title = String(b.title || "Study Note").trim().slice(0, 100) || "Study Note";
    const text = String(b.text || "").trim().slice(0, MAX_SOURCE_CHARS);
    const lang = Object.hasOwn(voices, b.lang) ? b.lang : "en-IN";
    check(text.length >= 20, "Enter at least a short paragraph of notes (20+ characters).", 400);
    const chunks = chunkText(text, "p.", 900);
    const sha256 = await sha256Hex("note|" + title + "|" + text);
    const vectorsB64 = await embedChunks(e.SARVAM_API_KEY, chunks);
    if (vectorsB64) await bump("studio:embed_chunks");
    await bump("studio:source_note");
    const nowIso = new Date().toISOString();
    const packet = {
      id: crypto.randomUUID(),
      kind: "document",
      title,
      lang,
      sha256,
      meta: { pageCount: 1, ingestMethod: b.dictated ? "Dictate v1" : "Pasted notes" },
      chunks,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return json(await saveForOwner(sql, owner, packet, vectorsB64));
  }

  if (path === "sources/transcript" && req.method === "POST") {
    const limitKey = owner ? `vid-src:${owner}` : `vid-src-ip:${ipHash}`;
    // Elevated 50x for hackathon & panel evaluation testing; tighten per-plan before general production.
    check((await bump(limitKey)).count <= (owner ? 1500 : 500), "Daily transcript limit reached", 429);
    const b = await safeJson(req, check);
    const raw = String(b.text || "").trim().slice(0, MAX_SOURCE_CHARS);
    check(raw.length >= 20, "Paste a transcript or upload an .srt/.vtt file (20+ characters).", 400);
    const videoId = extractYouTubeId(b.url || "");
    const title = String(b.title || (videoId ? `Video ${videoId}` : "Lecture Transcript")).trim().slice(0, 100);
    const lang = Object.hasOwn(voices, b.lang) ? b.lang : "en-IN";
    const chunks = parseSrtOrVtt(raw);
    check(chunks.length > 0, "Could not find readable sentences in this transcript.", 422);
    const sha256 = await sha256Hex("video|" + (videoId || "") + "|" + raw);
    const vectorsB64 = await embedChunks(e.SARVAM_API_KEY, chunks);
    const nowIso = new Date().toISOString();
    const packet = {
      id: crypto.randomUUID(),
      kind: "video",
      title,
      lang,
      sha256,
      meta: { videoId: videoId || undefined, ingestMethod: b.method || "Transcript / SRT" },
      chunks,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return json(await saveForOwner(sql, owner, packet, vectorsB64));
  }

  if (path === "sources/video" && req.method === "POST") {
    const limitKey = owner ? `yt-src:${owner}` : `yt-src-ip:${ipHash}`;
    const existingCount = (await sql("SELECT count FROM limits WHERE ip=? AND day=?", limitKey, day).first())?.count || 0;
    // Elevated 50x for hackathon & panel evaluation testing; tighten per-plan before general production.
    if (existingCount >= (owner ? 10000 : 2500)) {
      return json({
        code: "RATE_LIMITED",
        reason: "Daily YouTube import limit reached on this browser/IP. Paste the transcript or upload an .srt/.vtt file to continue right away.",
      }, 429);
    }
    const b = await safeJson(req, check);
    const videoId = extractYouTubeId(b.url || "");
    if (!videoId) {
      return json({
        code: "INVALID_URL",
        reason: "Paste a valid public YouTube link (youtube.com/watch?v=... or youtu.be/...).",
      }, 400);
    }
    const lang = Object.hasOwn(voices, b.lang) ? b.lang : "en-IN";

    // Check if this signed-in user already indexed this exact video (0 credits, instant).
    if (owner) {
      const cached = await sql(
        "SELECT id,kind,title,lang,sha256,meta_json,chunks_json,created_at,updated_at FROM study_sources WHERE owner=? AND kind='video' AND json_extract(meta_json,'$.videoId')=? LIMIT 1",
        owner,
        videoId,
      ).first();
      if (cached) {
        return json({
          id: cached.id,
          kind: cached.kind,
          title: cached.title,
          lang: cached.lang,
          sha256: cached.sha256,
          meta: JSON.parse(cached.meta_json),
          chunks: JSON.parse(cached.chunks_json),
          createdAt: new Date(cached.created_at).toISOString(),
          updatedAt: new Date(cached.updated_at).toISOString(),
          reused: true,
        });
      }
    }

    // Fastest → slowest waterfall:
    // 1. Supadata captions (~1-6s, Cloudflare edge, no YouTube IP block)
    // 2. TranscriptAPI captions (~1-3s, fast backup)
    // 3. HF Space (youtube-transcript-api -> youtubei -> yt-dlp -> Gemini Lite audio)
    let ingest = null;
    let metricKey = "studio:yt_captions";
    const oembedTitle = await fetchYouTubeTitle(videoId);

    const supa = await fetchSupadataTranscript(e.SUPADATA_API_KEY, videoId);
    if (supa) {
      ingest = { ...supa, title: oembedTitle || `YouTube ${videoId}` };
      metricKey = supa.metric;
    }

    if (!ingest) {
      const tr = await fetchTranscriptApi(e.TRANSCRIPT_API_KEY, videoId);
      if (tr) {
        ingest = { ...tr, title: oembedTitle || `YouTube ${videoId}` };
        metricKey = tr.metric;
      }
    }

    if (!ingest) {
      const backend = String(e.HF_PYTHON_BACKEND_URL || "").replace(/\/+$/, "");
      if (!backend) {
        return json({
          code: "VIDEO_NEEDS_TRANSCRIPT",
          videoId,
          title: oembedTitle || undefined,
          reason: "No captions returned by fast APIs and fallback extractor is unavailable. Paste the transcript or upload an .srt/.vtt file below.",
        }, 422);
      }
      try {
        const outcome = await fetchVideoIngest(
          backend,
          e.AGENT_KEY,
          `https://www.youtube.com/watch?v=${videoId}`,
          videoId,
        );
        const hfData = outcome.data;
        if (!outcome.ok) {
          return json({
            code: hfData?.code === "UNAUTHORIZED" ? "VIDEO_NEEDS_TRANSCRIPT" : hfData?.code || "VIDEO_NEEDS_TRANSCRIPT",
            videoId,
            title: hfData?.title || oembedTitle || undefined,
            reason:
              hfData?.code === "UNAUTHORIZED"
                ? "Video extractor authentication failed. Paste the transcript or upload an .srt/.vtt file."
                : hfData?.reason || "YouTube blocked automatic captions from the server. Paste the transcript or upload an .srt/.vtt file.",
          }, 422);
        }
        ingest = { ...hfData, title: hfData?.title || oembedTitle || `YouTube ${videoId}` };
        metricKey = String(hfData?.method || "").includes("Gemini") ? "studio:yt_gemini" : "studio:yt_captions";
      } catch {
        return json({
          code: "VIDEO_NEEDS_TRANSCRIPT",
          videoId,
          title: oembedTitle || undefined,
          reason: "Video extraction timed out. Paste the transcript or upload an .srt/.vtt file to start right away.",
        }, 422);
      }
    }

    const chunks = Array.isArray(ingest?.chunks) ? ingest.chunks.slice(0, 64) : [];
    if (!chunks.length) {
      return json({
        code: "VIDEO_NEEDS_TRANSCRIPT",
        videoId,
        title: ingest?.title,
        reason: "No spoken content found in this video. Paste the transcript or try another public lecture.",
      }, 422);
    }
    const title = String(ingest.title || `YouTube ${videoId}`).slice(0, 100);
    const sha256 = await sha256Hex("yt|" + videoId + "|" + (ingest.method || ""));
    const vectorsB64 = await embedChunks(e.SARVAM_API_KEY, chunks);
    await bump(limitKey);
    if (vectorsB64) await bump("studio:embed_chunks");
    await bump(metricKey);
    const nowIso = new Date().toISOString();
    const packet = {
      id: crypto.randomUUID(),
      kind: "video",
      title,
      lang,
      sha256,
      meta: {
        videoId,
        durationSec: ingest.durationSec || undefined,
        ingestMethod: ingest.method || "YouTube captions",
        truncated: Boolean(ingest.truncated) || undefined,
      },
      chunks,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return json(await saveForOwner(sql, owner, packet, vectorsB64));
  }

  return null;
}
