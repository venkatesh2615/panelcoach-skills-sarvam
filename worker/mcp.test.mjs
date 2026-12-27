import test from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "./mcp.js";
import { voiceAgentStatus, triggerVoiceAgentCall } from "./voice_agent.js";

const post = (body) =>
  new Request("https://example.org/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("MCP initialize and tools/list expose all 4 PanelCoach tools", async () => {
  const initRes = await (await handleMcp(post({ jsonrpc: "2.0", id: 1, method: "initialize" }), {})).json();
  assert.equal(initRes.result.serverInfo.name, "sarvam-panelcoach");
  const listRes = await (await handleMcp(post({ jsonrpc: "2.0", id: 2, method: "tools/list" }), {})).json();
  assert.deepEqual(
    listRes.result.tools.map((t) => t.name),
    ["list_practice_roles", "get_language_catalog", "get_skill_gap_rubric", "grade_teachback"],
  );
});

test("MCP tools/call returns 11 voice + 22 translate languages and deterministic grades", async () => {
  const langRes = await (
    await handleMcp(post({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_language_catalog" } }), {})
  ).json();
  const catalog = JSON.parse(langRes.result.content[0].text);
  assert.equal(catalog.voiceLanguages.length, 11);
  assert.equal(catalog.studyNoteLanguages.length, 22);

  const rolesRes = await (
    await handleMcp(post({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "list_practice_roles" } }), {})
  ).json();
  assert.equal(JSON.parse(rolesRes.result.content[0].text).length, 22);

  const gradeRes = await (
    await handleMcp(
      post({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "grade_teachback",
          arguments: {
            answer: "Use a read replica. It cuts load on the primary. Verify lag under 200ms.",
            evidence: ["Use a read replica", "cuts load on the primary", "Verify lag under 200ms"],
          },
        },
      }),
      {},
    )
  ).json();
  assert.equal(JSON.parse(gradeRes.result.content[0].text).score, 100);
});

test("MCP rejects malformed JSON-RPC requests", async () => {
  const bad = await handleMcp(post({ method: "tools/list" }), {});
  assert.equal(bad.status, 400);
});

test("Samvaad Voice Agent adapter reports unconfigured honestly and posts when configured", async (t) => {
  assert.equal(voiceAgentStatus({}).configured, false);
  const check = (ok, msg, status = 400) => { if (!ok) throw new Response(msg, { status }); };
  const unconf = await triggerVoiceAgentCall(
    new Request("https://example.org/api/voice-agent/call", { method: "POST", body: JSON.stringify({ phone: "+919876543210" }) }),
    {},
    check,
  );
  assert.equal(unconf.status, 501);

  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(String(url), "https://apps.sarvam.ai/api/outbounds");
    assert.equal(init.headers["X-API-Key"], "va-key");
    return Response.json({ call_id: "call-123" });
  });
  const ok = await (
    await triggerVoiceAgentCall(
      new Request("https://example.org/api/voice-agent/call", { method: "POST", body: JSON.stringify({ phone: "+919876543210", skill: "SQL", lang: "ta-IN" }) }),
      { SARVAM_VOICE_AGENT_API_KEY: "va-key", SARVAM_VOICE_AGENT_APP_ID: "app-1" },
      check,
    )
  ).json();
  assert.equal(ok.ok, true);
  assert.equal(ok.callId, "call-123");
});
