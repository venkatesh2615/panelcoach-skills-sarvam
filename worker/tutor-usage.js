import { price } from "./cost.js";

// A scoped provider observer. Keep raw inputs, transcripts and keys out of telemetry.
export function tutorUsage() {
  const calls = [];
  function record(body, result, elapsedMs, status, attempt) {
    const form = body instanceof FormData;
    const model = form ? body.get("model") : body?.model;
    const usage = result?.usage;
    const event = {model, elapsedMs, status, attempt};
    if (Number.isFinite(usage?.prompt_tokens)) {
      event.input = usage.prompt_tokens;
      event.output = usage.completion_tokens;
      event.cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
    }
    if (model === "bulbul:v4-flash" && typeof body.text === "string")
      event.characters = Array.from(body.text).length;
    const billed = price(event);
    calls.push({...event, inr:billed.inr ?? null});
  }
  function summary() {
    const known = calls.filter(x=>x.inr != null);
    return {calls:calls.length, missing:calls.length-known.length,
      estimatedInr:known.length ? Number(known.reduce((n,x)=>n+x.inr,0).toFixed(7)) : null,
      providerMs:calls.reduce((n,x)=>n+x.elapsedMs,0),
      retries:calls.filter(x=>x.attempt>0).length};
  }
  return {record, summary};
}
