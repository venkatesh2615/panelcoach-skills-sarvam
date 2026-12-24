export async function sarvam(key, path, body) {
  const form = body instanceof FormData;
  const res = await fetch("https://api.sarvam.ai/" + path, {
    headers: {
      "api-subscription-key": key,
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    method: body ? "POST" : "GET",
    body: form ? body : JSON.stringify(body),
  });
  if (!res.ok)
    throw new Error("Sarvam " + res.status + " " + path.split("/")[0]);
  return res.json();
}
export async function parse(key, file, onUsage = () => {}) {
  const f = new FormData();
  f.append("file", file, file.name);
  f.append("language", "en-IN");
  f.append("output_format", "md");
  const base = "doc-ai/v1/job/";
  const { job_id } = await sarvam(key, base + "parse", f);
  for (let i = 0; i < 40; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const { status, usage } = await sarvam(key, base + job_id + "/status");
    if (status === "completed") {
      const result = await sarvam(key, base + job_id + "/results");
      const blocks = [];
      JSON.stringify(result, (k, v) => {
        if (k === "text" && typeof v === "string") blocks.push(v);
        return v;
      });
      if (!blocks.length) throw Error("No text detected");
      onUsage({request_id:job_id, pages:usage?.pages_processed ?? null});
      return blocks.join("\n");
    }
    if (["failed", "rejected", "partially_completed"].includes(status)) break;
  }
  throw Error("Document processing failed or timed out");
}
