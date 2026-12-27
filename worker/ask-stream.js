import { EventType as E, PROTOCOL_VERSION } from "@ag-ui/core";

// Read-only learner pilot. Persist only validated turns, never transport frames.
export function learnerStream({ thread: threadId, runId, id }, execute) {
  const encoder = new TextEncoder(),
    abort = new AbortController();
  let cursor = 0;
  const body = new ReadableStream({
    cancel() {
      abort.abort();
    },
    async start(controller) {
      const emit = (type, fields) => {
        if (!abort.signal.aborted)
          controller.enqueue(
            encoder.encode(
              "id: " +
                ++cursor +
                "\ndata: " +
                JSON.stringify({ type, ...fields }) +
                "\n\n",
            ),
          );
      };
      const activity = (label) =>
        emit(E.ACTIVITY_SNAPSHOT, {
          messageId: "status-" + id,
          activityType: "progress",
          content: { label },
          replace: true,
        });
      const toolCallId = "progress-" + id,
        messageId = "answer-" + id;
      emit(E.RUN_STARTED, {
        threadId,
        runId,
        protocolVersion: PROTOCOL_VERSION,
        metadata: {
          capabilities: { custom: { cards: ["learner.v1"], readOnly: true } },
        },
      });
      emit(E.STATE_SNAPSHOT, { snapshot: { revision: 0, cards: [] } });
      activity("Checking your saved practice…");
      emit(E.TOOL_CALL_START, { toolCallId, toolCallName: "readOwnProgress" });
      emit(E.TOOL_CALL_ARGS, { toolCallId, delta: "{}" });
      emit(E.TOOL_CALL_END, { toolCallId });
      let collected = false;
      function result(data) {
        collected = true;
        emit(E.TOOL_CALL_RESULT, {
          toolCallId,
          messageId: "result-" + id,
          role: "tool",
          content: JSON.stringify({ version: 1, ...data }),
        });
      }
      try {
        const { answer, ...card } = await execute((context) => {
          result({
            ok: true,
            attempts: context.attempts.length,
            answers: context.latest?.turns.length || 0,
          });
          activity("Preparing your answer…");
        }, abort.signal);
        emit(E.STATE_SNAPSHOT, {
          snapshot: {
            revision: 1,
            cards: [{ kind: "learner.v1", id, ...card }],
          },
        });
        emit(E.TEXT_MESSAGE_START, { messageId, role: "assistant" });
        emit(E.TEXT_MESSAGE_CONTENT, { messageId, delta: answer });
        emit(E.TEXT_MESSAGE_END, { messageId });
        emit(E.RUN_FINISHED, { threadId, runId, outcome: { type: "success" } });
      } catch {
        if (!collected)
          result({ ok: false, code: "READ_FAILED", retryable: true });
        emit(E.RUN_ERROR, {
          code: "ASK_FAILED",
          message:
            "Could not complete the reply. Check history before retrying.",
        });
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
    },
  });
}
