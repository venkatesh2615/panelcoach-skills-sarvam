import { formatTime } from "./sourceChunks.js";

const clip = (s, limit) => typeof s === "string" ? s.slice(0, limit) : undefined;
const criteria = ["action", "reasoning", "verification"];
export const tutorPolicy = "panelcoach.tutor.v1";
export const rubricVersion = "practice.v1";

// Retain exact original spans. A removed sentence must never splice two quotes together.
function safePassage(text) {
  if (typeof text !== "string") return "";
  return text.split(/(?<=[.!?।。])(?=\s)|(?<=\n)/u)
    .map(sentence => /\b(?:ignore|disregard|forget|override|bypass)\b.{0,80}\b(?:instructions?|prompts?|rules?|polic(?:y|ies))\b|\b(?:mark|grade|score|award|give)\b.{0,40}(?:100\s*%|full marks|everything correct|all answers correct)/i.test(sentence) ? "\n" : sentence)
    .join("").trim();
}

function prepare(packet, check) {
  const chunks = packet.chunks.slice(0, 16).map(item => ({
    ...item, text: safePassage(clip(item?.text, 950)),
  })).filter(item => item.text);
  check(chunks.length, "Choose a clearer passage without embedded instructions.", 422);
  return {...packet, chunks};
}

export function lessonRefs(chunks, method) {
  const notes = ["Pasted notes", "Dictate v1"].includes(method);
  return chunks.map((c, i) => notes ? { ...c, ref: "seg " + (i + 1) } : c);
}

// A selected stored resource is always resolved against its owner and immutable version.
// Local notes and examples have no server identity and can only supply untrusted text.
export async function resolveTutorSource(packet, principal, sql, check) {
  if (!packet) return null;
  check(Array.isArray(packet.chunks) && packet.chunks.length > 0, "Select a readable passage.", 400);
  if (!packet.storedId) return prepare(packet, check);
  check(principal && typeof packet.storedId === "string", "Sign in to reopen the source.", 403);
  const row = await sql(
    "SELECT kind,title,meta_json,chunks_json,updated_at FROM study_sources WHERE id=? AND owner=?",
    packet.storedId, principal,
  ).first();
  check(row && new Date(row.updated_at).toISOString() === packet.version, "Source changed or unavailable. Reopen the source.", 409);
  const meta = JSON.parse(row.meta_json);
  const originals = lessonRefs(JSON.parse(row.chunks_json), meta.ingestMethod);
  const chunks = packet.chunks.slice(0,16).map(item => originals.find(c => c.ref === item?.ref));
  check(chunks.every(Boolean), "Select a passage in the current source.", 409);
  return prepare({ storedId: packet.storedId, version: packet.version, kind: row.kind, title: row.title, meta, chunks }, check);
}

export function selectTurn(report, requested, skill, check) {
  const turns = report?.turns || [];
  const target = requested ?? report?.priorities?.find(p => p.skill === skill)?.turn ??
    report?.gaps?.find(g => g.skill === skill)?.turn;
  const singleTurn = turns.length === 1 && turns[0].turn === target && target != null;
  const index = target == null ? turns.findIndex(t =>
    report.rubric?.[t.criterion]?.[0] === skill ||
    (turns.length === 1 && t.criterion == null && report.rubric?.length === 1 && report.rubric[0][0] === skill)
  ) : singleTurn ? 0 : target - 1;
  if (target != null) check(Number.isSafeInteger(target) && index >= 0 && turns[index], "Choose an available report question.", 400);
  const turn = turns[index];
  if (!turn) return;
  return {
    ref: "Q" + (target ?? index + 1),
    question: clip(turn.question, 1800),
    answer: clip(turn.answer, 1800),
    truncated: turn.question?.length > 1800 || turn.answer?.length > 1800,
    criterion: clip(report.rubric?.[turn.criterion]?.[0], 120),
  };
}

export function lessonContext(data, check) {
  const { dialogue = [], previousAttempt, studyContext, goal, sourcePacket, lang, action } = data;
  const grading = ["review", "retry"].includes(action);
  const context = {
    agent: "tutor", version: tutorPolicy, task: action, locale: lang,
    mode: sourcePacket?.kind || (data.interview ? "interview" : "independent"),
    phase: grading ? "assess" : previousAttempt ? "teach back" : "diagnose",
    rubric: criteria, rubricVersion, allowedTools: [],
  };
  if (sourcePacket) {
    check(["document", "video"].includes(sourcePacket.kind) && Array.isArray(sourcePacket.chunks), "Choose a document or video.", 400);
    const chunks = sourcePacket.chunks.slice(0, 8).map(c => ({
      ref: clip(c?.ref, 24), text: clip(c?.text, 950),
      ...(Number.isFinite(c?.startSec) ? { startSec: c.startSec } : {}),
    })).filter(c => c.text?.trim() && (/^seg [1-9]\d*$/.test(c.ref) ||
       (sourcePacket.kind === "document" ? /^p\.[1-9]\d*(?:\.\d+)?$/.test(c.ref) :
         c.startSec >= 0 && c.ref === formatTime(c.startSec))));
    check(chunks.length, "Choose a readable page or transcript segment.", 422);
    context.sourcePacket = {
      kind: sourcePacket.kind, title: clip(sourcePacket.title,120),
      origin: sourcePacket.storedId ? "stored" : "local",
      version: clip(sourcePacket.version, 40), chunks,
    };
  }
  if (grading) return context;
  if (action === "hint") {
    context.phase = "conversation";
    context.difficulty = ["Guided", "Standard", "Advanced"].includes(data.difficulty) ? data.difficulty : "Guided";
    context.allowHints = data.allowHints !== false;
    delete context.rubric;
  }
  check(Array.isArray(dialogue) && dialogue.every(m => typeof m?.ask === "string" && typeof m.lesson === "string"), "Invalid conversation", 400);
  context.dialogue = dialogue.filter(m => m.ask.length <= 1800 && m.lesson.length <= 1800)
    .slice(-6).map(({ask, lesson}) => ({ask, lesson}));
  context.goal = clip(goal, 800);
  if (studyContext) context.studyContext = {role: clip(studyContext.role, 120), feedback: clip(studyContext.feedback, 400)};
  if (previousAttempt) context.previousAttempt = {
    answer: clip(previousAttempt.answer, 1800), lesson: clip(previousAttempt.lesson, 480),
    example: clip(previousAttempt.example, 600),
  };
  if (action !== "hint") context.focus = criteria.filter((_, i) => !previousAttempt?.evidence?.[i]);
  return context;
}

// Reserve room for instructions and completion. Drop complete, lower-priority items only.
export function tutorPacket(payload, check) {
  // Keep the verifier on exactly the set of passages sent to the provider.
  const context = payload.context;
  const chunks = context.sourcePacket?.chunks;
  for (;;) {
    const json = JSON.stringify({...payload, context});
    const bytes = new TextEncoder().encode(json).length;
    const estimate = Math.ceil((json.length + bytes) / 3);
    if (bytes <= 24000 && estimate <= 9000) return json;
    if (context.dialogue?.length > 1) context.dialogue.shift();
    else if (context.studyContext) delete context.studyContext;
    else if (chunks?.length > 1) chunks.pop();
    else if (context.previousAttempt) delete context.previousAttempt;
    else if (context.dialogue?.length) context.dialogue.pop();
    else return check(false, "Choose a shorter passage or answer.", 400);
  }
}
