import { EventType as E, PROTOCOL_VERSION } from "@ag-ui/core";

type State = {
  cursor: number;
  threadId: string;
  runId: string;
  id: string;
  started?: boolean;
  rich?: boolean;
  card?: any;
  progress?: string;
  messageId?: string;
  answer?: string;
  ended?: boolean;
  finished?: boolean;
};
const strings = (x: any) =>
  Array.isArray(x) && x.every((v) => typeof v === "string");
function learnerCard(card: any, id: string) {
  if (
    card?.kind !== "learner.v1" ||
    card.id !== id ||
    !strings(card.activity) ||
    !strings(card.followups) ||
    !Array.isArray(card.links) ||
    !card.links.every(
      (l: any) =>
        typeof l?.label === "string" &&
        typeof l.url === "string" &&
        (l.url === "/learn" || /^https:\/\//.test(l.url)) &&
        (!l.domain ||
          (typeof l.domain === "string" && typeof l.retrieved === "string")),
    ) ||
    !card.metrics ||
    typeof card.metrics !== "object" ||
    (card.evidence &&
      (!Array.isArray(card.evidence) ||
        !card.evidence.every(
          (e: any) =>
            Number.isInteger(e?.turn) &&
            [e.question, e.answer, e.feedback].every(
              (v) => v == null || typeof v === "string",
            ),
        ))) ||
    (card.draft &&
      (typeof card.draft.skill !== "string" ||
        !strings(card.draft.days) ||
        card.draft.days.length !== 7))
  )
    return;
  const { activity, followups, links, metrics, evidence, draft } = card;
  return {
    activity,
    followups,
    links,
    metrics,
    evidence,
    draft: draft ? { skill: draft.skill, days: draft.days } : undefined,
  };
}
export class IncompleteRun extends Error {
  constructor() {
    super("Connection interrupted. Check chat history before retrying.");
  }
}

// Snapshot-only transport. Never apply arbitrary patches or execute tool arguments.
export function reduceAsk(state: State, cursor: number, event: any): State {
  if (!Number.isSafeInteger(cursor) || cursor < 1) throw new IncompleteRun();
  if (cursor <= state.cursor) return state;
  if (
    cursor !== state.cursor + 1 ||
    state.finished ||
    (!state.started && event.type !== E.RUN_STARTED)
  )
    throw new IncompleteRun();
  const next = { ...state, cursor };
  switch (event.type) {
    case E.RUN_STARTED:
    case E.RUN_FINISHED:
      if (event.runId !== state.runId || event.threadId !== state.threadId)
        throw new IncompleteRun();
      if (event.type === E.RUN_STARTED) {
        if (state.started) throw new IncompleteRun();
        next.started = true;
        next.rich =
          event.protocolVersion === PROTOCOL_VERSION &&
          event.metadata?.capabilities?.custom?.cards?.includes("learner.v1");
      } else {
        if (!state.ended || event.outcome?.type !== "success")
          throw new IncompleteRun();
        next.finished = true;
      }
      break;
    case E.RUN_ERROR:
      throw Error(
        "Could not complete the reply. Check history before retrying.",
      );
    case E.STATE_SNAPSHOT:
      next.card = state.rich
        ? learnerCard(event.snapshot?.cards?.[0], state.id)
        : undefined;
      break;
    case E.STATE_DELTA:
      throw new IncompleteRun();
    case E.ACTIVITY_SNAPSHOT:
      if (
        event.activityType === "progress" &&
        typeof event.content?.label === "string"
      )
        next.progress = event.content.label;
      break;
    case E.TEXT_MESSAGE_START:
      if (state.messageId || event.role !== "assistant" || !event.messageId)
        throw new IncompleteRun();
      next.messageId = event.messageId;
      break;
    case E.TEXT_MESSAGE_CONTENT:
    case E.TEXT_MESSAGE_END:
      if (
        !state.messageId ||
        state.ended ||
        event.messageId !== state.messageId
      )
        throw new IncompleteRun();
      if (event.type === E.TEXT_MESSAGE_END) {
        if (!state.answer) throw new IncompleteRun();
        next.ended = true;
      } else {
        if (typeof event.delta !== "string") throw new IncompleteRun();
        next.answer = (state.answer || "") + event.delta;
      }
  }
  return next;
}

export async function consumeAsk(
  response: Response,
  run: Omit<State, "cursor">,
  progress: (label: string) => void,
) {
  const reader = response.body
    ?.pipeThrough(new TextDecoderStream())
    .getReader();
  if (!reader) throw new IncompleteRun();
  let buffer = "",
    state: State = { ...run, cursor: 0 };
  try {
    while (!state.finished) {
      const { done, value } = await reader.read();
      if (done) throw new IncompleteRun();
      buffer += value;
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop()!;
      for (const frame of frames) {
        const data = frame.match(/^data: *(.*)$/m)?.[1];
        if (!data) continue;
        const previous = state.progress;
        state = reduceAsk(
          state,
          Number(frame.match(/^id: *(\d+)$/m)?.[1]),
          JSON.parse(data),
        );
        if (state.progress && state.progress !== previous)
          progress(state.progress);
      }
    }
    return {
      activity: [],
      links: [],
      metrics: {},
      followups: [],
      ...state.card,
      answer: state.answer,
    };
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Approval runs are a small finite event sequence with no tool or text chunks.
// No partial stream can dispatch a draft into the editor.
export async function inviteOutcome(
  response: Response,
  run: { threadId: string; runId: string },
) {
  if (!response.headers.get("Content-Type")?.includes("text/event-stream"))
    throw Error("Invitation approval unavailable.");
  const frames = (await response.text())
    .trim()
    .split(/\r?\n\r?\n/)
    .map((frame, i) => {
      const lines = frame.split(/\r?\n/);
      if (lines[0] !== "id: " + (i + 1) || !lines[1]?.startsWith("data: "))
        throw new IncompleteRun();
      return JSON.parse(lines[1].slice(6));
    });
  const [start, snapshot, end] = frames;
  if (
    frames.length !== 3 ||
    start?.type !== E.RUN_STARTED ||
    snapshot?.type !== E.STATE_SNAPSHOT ||
    end?.type !== E.RUN_FINISHED ||
    [start, end].some(
      (event) => event.threadId !== run.threadId || event.runId !== run.runId,
    )
  )
    throw new IncompleteRun();
  if (
    start.protocolVersion !== PROTOCOL_VERSION ||
    !start.metadata?.capabilities?.custom?.cards?.includes("invite-preview.v1")
  )
    return { unsupported: true };
  if (end.outcome?.type === "interrupt") {
    const interrupt = end.outcome.interrupts?.[0];
    if (
      end.outcome.interrupts?.length !== 1 ||
      interrupt?.reason !== "apply_invite_draft" ||
      !interrupt.id ||
      interrupt.metadata?.kind !== "invite-preview.v1" ||
      !strings(interrupt.metadata.panel) ||
      !interrupt.metadata.draft
    )
      throw new IncompleteRun();
  } else if (
    !["success", "cancelled"].includes(end.outcome?.type) ||
    !end.result?.receipt
  )
    throw new IncompleteRun();
  return end;
}
