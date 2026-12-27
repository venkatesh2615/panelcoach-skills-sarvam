/**
 * Optional Sarvam Voice Agents (Samvaad) phone-viva adapter.
 * Targets `https://apps.sarvam.ai/api/outbounds` with `X-API-Key`.
 * Never simulates a live phone call when credentials are absent.
 */
export function voiceAgentStatus(env) {
  const configured = Boolean(env?.SARVAM_VOICE_AGENT_API_KEY && env?.SARVAM_VOICE_AGENT_APP_ID);
  return {
    product: "Sarvam Voice Agents (Samvaad)",
    configured,
    endpoint: "https://apps.sarvam.ai/api/outbounds",
    fallback: "LiveKit WebRTC voice panel & Skill Studio tutor",
    note: configured
      ? "Outbound phone-viva rehearsal is active."
      : "Set SARVAM_VOICE_AGENT_API_KEY and SARVAM_VOICE_AGENT_APP_ID to enable outbound phone-viva calls. Browser LiveKit voice works without them.",
  };
}

export async function triggerVoiceAgentCall(req, env, check) {
  const status = voiceAgentStatus(env);
  if (!status.configured) {
    return Response.json({ ok: false, ...status }, { status: 501 });
  }
  const body = await req.json().catch(() => null);
  const phone = String(body?.phone || "").trim();
  const skill = String(body?.skill || "System design").slice(0, 120);
  const lang = String(body?.lang || "en-IN").slice(0, 8);
  check(/^\+91[6-9]\d{9}$/.test(phone), "Provide a valid +91 mobile number.", 400);
  const res = await fetch("https://apps.sarvam.ai/api/outbounds", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": env.SARVAM_VOICE_AGENT_API_KEY,
    },
    body: JSON.stringify({
      app_id: env.SARVAM_VOICE_AGENT_APP_ID,
      to: phone,
      metadata: { source: "sarvam-panelcoach", skill, lang },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    return Response.json(
      { ok: false, status: res.status, fallback: status.fallback },
      { status: 502 },
    );
  }
  const data = await res.json().catch(() => ({}));
  return Response.json({ ok: true, callId: data.call_id || data.id || null, product: status.product });
}
