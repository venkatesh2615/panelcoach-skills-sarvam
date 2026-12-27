const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export class SarvamError extends Error {
  constructor(status, code, retryAfter) {
    const budget = status === 402 || code === "seat_budget_exhausted_error";
    const retryable = !budget && [429, 500, 502, 503].includes(status);
    super(budget ? "The service budget is exhausted. Contact the administrator." :
      retryable ? "The AI service is busy. Please try again later." :
      [400, 413, 422].includes(status) ? "The AI service could not process this input." :
      "The AI service is unavailable. Contact the administrator.");
    this.status = status;
    this.retryable = retryable;
    this.retryAfter = retryable ? retryAfter : null;
  }

  response() {
    const status = [401, 403, 404].includes(this.status) ? 502 : this.status;
    const headers = this.retryAfter == null ? {} : {"Retry-After": String(Math.ceil(this.retryAfter / 1000))};
    return new Response(this.message, {status, headers});
  }
}

function retryDelay(value) {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

export async function sarvam(key, path, body, wait = sleep) {
  const record = key?.record;
  key = key?.apiKey ?? key;
  const form = body instanceof FormData;
  const createJob = path === "doc-ai/v1/job/parse";
  for (let attempt = 0; ; attempt++) {
    const start = Date.now();
    const res = await fetch("https://api.sarvam.ai/" + path, {
      headers: {"api-subscription-key": key, ...(form ? {} : {"Content-Type": "application/json"})},
      method: body ? "POST" : "GET",
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    if (res.ok) {
      const result = await res.json();
      record?.(body, result, Date.now()-start, res.status, attempt);
      return result;
    }
    record?.(body, null, Date.now()-start, res.status, attempt);
    const data = await res.json().catch(() => null);
    const err = new SarvamError(res.status, data?.error?.code, retryDelay(res.headers.get("Retry-After")));
    const delay = Math.max(err.retryAfter ?? 0, 1000 * 2 ** attempt + Math.random() * 250);
    // A server failure after job creation may already have queued a paid job.
    if (!err.retryable || attempt >= 2 || delay > 5000 || (createJob && res.status !== 429)) throw err;
    await wait(delay);
  }
}
export async function parsePages(key, file, onUsage = () => {}, language = "en-IN") {
  const f = new FormData();
  f.append("file", file, file.name);
  f.append("language", language);
  f.append("output_format", "md");
  const base = "doc-ai/v1/job/";
  const { job_id } = await sarvam(key, base + "parse", f);
  for (let i = 0; i < 16; i++) {
    await sleep(5000);
    const { status, usage } = await sarvam(key, base + job_id + "/status");
    if (status === "completed" || status === "partially_completed") {
      const result = await sarvam(key, base + job_id + "/results");
      const pages = [];
      const rawPages = Array.isArray(result?.pages)
        ? result.pages
        : Array.isArray(result?.results?.pages)
          ? result.results.pages
          : null;
      if (rawPages?.length) {
        rawPages.forEach((pg, idx) => {
          const texts = [];
          JSON.stringify(pg, (k, v) => {
            if (k === "text" && typeof v === "string" && v.trim()) texts.push(v.trim());
            return v;
          });
          if (texts.length) pages.push({ page: Number(pg.page_num || pg.page || idx + 1), text: texts.join("\n") });
        });
      }
      if (!pages.length) {
        const blocks = [];
        JSON.stringify(result, (k, v) => {
          if (k === "text" && typeof v === "string" && v.trim()) blocks.push(v.trim());
          return v;
        });
        if (!blocks.length) throw Error("No text detected");
        pages.push({ page: 1, text: blocks.join("\n") });
      }
      onUsage({ request_id: job_id, pages: usage?.pages_processed ?? pages.length, partial: status === "partially_completed" });
      return pages;
    }
    if (["failed", "rejected"].includes(status)) break;
  }
  throw Error("Document processing failed or timed out");
}
export async function parse(key, file, onUsage = () => {}, language = "en-IN") {
  const pages = await parsePages(key, file, onUsage, language);
  return pages.map((p) => p.text).join("\n");
}
