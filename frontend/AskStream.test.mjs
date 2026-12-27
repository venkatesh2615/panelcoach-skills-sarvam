import test from "node:test";
import assert from "node:assert/strict";
import { consumeAsk, reduceAsk, IncompleteRun } from "./AskStream.ts";
import { learnerStream } from "../worker/ask-stream.js";
import { PROTOCOL_VERSION } from "@ag-ui/core";
const run = { threadId: "abc", runId: "def", id: "xyz" };
const first = {
  type: "RUN_STARTED",
  ...run,
  protocolVersion: PROTOCOL_VERSION,
  metadata: { capabilities: { custom: { cards: ["learner.v1"] } } },
};
test("IDs deduplicate and cursor gaps or patches require a snapshot", () => {
  const state = reduceAsk({ ...run, cursor: 0 }, 1, first);
  assert.equal(reduceAsk(state, 1, first), state);
  assert.throws(
    () => reduceAsk(state, 3, { type: "STATE_SNAPSHOT" }),
    IncompleteRun,
  );
  assert.throws(
    () =>
      reduceAsk(state, 2, {
        type: "STATE_DELTA",
        delta: [{ op: "replace", path: "/owner" }],
      }),
    IncompleteRun,
  );
  assert.throws(
    () => reduceAsk(state, 2, { type: "TEXT_MESSAGE_END" }),
    IncompleteRun,
  );
  assert.equal(
    reduceAsk(state, 2, {
      type: "STATE_SNAPSHOT",
      snapshot: { cards: [{ id: run.id, kind: "other.v1" }] },
    }).card,
    undefined,
  );
});
test("production events preserve text and validated plan across fragmented UTF-8", async () => {
  const draft = { skill: "தமிழ்", days: Array(7).fill("தமிழ்") };
  const response = learnerStream(
    { ...run, thread: run.threadId },
    async (collected) => {
      collected({ attempts: [] });
      return {
        answer: "தமிழ்",
        links: [],
        activity: [],
        followups: [],
        metrics: {},
        draft,
      };
    },
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  const chunks = new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += 7)
        c.enqueue(bytes.slice(i, i + 7));
      c.close();
    },
  });
  const labels = [];
  const reply = await consumeAsk(new Response(chunks), run, (label) =>
    labels.push(label),
  );
  assert.equal(labels.length, 2);
  assert.deepEqual(reply.draft, draft);
  assert.equal(reply.answer, "தமிழ்");
  await assert.rejects(
    consumeAsk(new Response(bytes.slice(0, 60)), run, () => {}),
    IncompleteRun,
  );
});

import { inviteOutcome } from "./AskStream.ts";
test("invitation previews require a complete correlated interrupt and supported card", async () => {
  const start = {
    ...first,
    metadata: { capabilities: { custom: { cards: ["invite-preview.v1"] } } },
  };
  const snapshot = { type: "STATE_SNAPSHOT", snapshot: { cards: [] } };
  const end = {
    ...run,
    type: "RUN_FINISHED",
    outcome: {
      type: "interrupt",
      interrupts: [
        {
          id: "approval",
          reason: "apply_invite_draft",
          metadata: {
            kind: "invite-preview.v1",
            draft: { name: "Test" },
            panel: ["Engineer"],
          },
        },
      ],
    },
  };
  const parse = (...events) =>
    inviteOutcome(
      new Response(
        events
          .map(
            (e, i) =>
              "id: " + (i + 1) + "\ndata: " + JSON.stringify(e) + "\n\n",
          )
          .join(""),
        { headers: { "Content-Type": "text/event-stream" } },
      ),
      run,
    );
  assert.deepEqual((await parse(start, snapshot, end)).outcome, end.outcome);
  assert.equal((await parse(first, snapshot, end)).unsupported, true);
  await assert.rejects(parse(start, snapshot), IncompleteRun);
  await assert.rejects(
    parse(start, snapshot, { ...end, threadId: "other" }),
    IncompleteRun,
  );
  await assert.rejects(
    parse(start, snapshot, { ...end, outcome: { type: "success" } }),
    IncompleteRun,
  );
});
