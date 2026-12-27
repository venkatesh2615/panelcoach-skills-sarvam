import { EventType as E, PROTOCOL_VERSION } from "@ag-ui/core";

// This endpoint releases fields to the local editor. Only the existing admin
// form can create a session or send mail. No model call participates here.
function outcome(b, outcome, result) {
  const ids = { threadId: b.thread, runId: b.runId };
  const events = [
    {
      type: E.RUN_STARTED,
      ...ids,
      protocolVersion: PROTOCOL_VERSION,
      metadata: { capabilities: { custom: { cards: ["invite-preview.v1"] } } },
    },
    { type: E.STATE_SNAPSHOT, snapshot: { revision: 1, cards: [] } },
    { type: E.RUN_FINISHED, ...ids, outcome, result },
  ];
  return new Response(
    events
      .map(
        (event, i) =>
          "id: " + (i + 1) + "\ndata: " + JSON.stringify(event) + "\n\n",
      )
      .join(""),
    {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function approveInviteDraft({
  b,
  read,
  sql,
  check,
  principal,
  now,
  validateDraft,
}) {
  check(
    b.protocolVersion === PROTOCOL_VERSION && !b.draft,
    "Reopen the draft to preview it.",
    409,
  );
  const row = await sql(
    "SELECT response FROM ask_turns WHERE thread=? AND id=?",
    b.thread,
    b.id,
  ).first();
  check(row?.response, "Draft unavailable", 404);
  const stored = JSON.parse(row.response);
  const roles = (await read("admin/panels")).filter((r) => r.enabled);
  const draft = validateDraft("invite", stored.draft, roles);
  check(
    draft && JSON.stringify(draft) === JSON.stringify(stored.draft),
    "Panel changed. Request a new draft.",
    409,
  );
  const role = roles.find((r) => r.id === draft.roleId);
  check(
    [...Object.values(draft), ...(role?.panel || []).map((p) => p.role)].every(
      (value) => !/[\r\n\u2028-\u202e\u2066-\u2069]/u.test(value),
    ),
    "Review the invitation manually.",
    409,
  );
  const source = JSON.stringify([principal, b.thread, b.id, draft, role]);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(source),
  );
  const version = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const save = async (approval) => {
    const updated = await sql(
      "UPDATE ask_turns SET response=? WHERE thread=? AND id=? AND response=? RETURNING id",
      JSON.stringify({ ...stored, _approval: approval }),
      b.thread,
      b.id,
      row.response,
    ).first();
    check(updated, "Draft changed. Preview again.", 409);
  };
  if (b.op === "preview_invite") {
    check(!b.resume, "Unexpected resume", 400);
    const id = crypto.randomUUID(),
      expires = now + 300000;
    await save({ id, runId: b.runId, version, expires });
    return outcome(b, {
      type: "interrupt",
      interrupts: [
        {
          id,
          expiresAt: new Date(expires).toISOString(),
          reason: "apply_invite_draft",
          message:
            "Copy the listed fields into the editable invitation. No interview will be created or email sent.",
          metadata: {
            kind: "invite-preview.v1",
            draft,
            panel: role?.panel.map((p) => p.role) || [],
          },
        },
      ],
    });
  }
  const approval = stored._approval;
  const entry = Array.isArray(b.resume) && b.resume.length === 1 && b.resume[0];
  check(
    entry &&
      ["resolved", "cancelled"].includes(entry.status) &&
      Object.keys(entry).every((k) => ["status", "interruptId"].includes(k)),
    "Review any edits in a new preview.",
    400,
  );
  check(
    approval &&
      approval.id === entry.interruptId &&
      approval.runId !== b.runId &&
      approval.version === version &&
      approval.expires > now,
    "Approval expired or changed. Preview again.",
    409,
  );
  if (approval.receipt) {
    check(approval.status === entry.status, "Approval already completed.", 409);
    return outcome(
      b,
      { type: entry.status === "resolved" ? "success" : "cancelled" },
      { receipt: approval.receipt, replay: true },
    );
  }
  const receipt = crypto.randomUUID();
  await save({ ...approval, receipt, status: entry.status });
  return entry.status === "cancelled"
    ? outcome(b, { type: "cancelled" }, { receipt })
    : outcome(b, { type: "success" }, { receipt, draft });
}
