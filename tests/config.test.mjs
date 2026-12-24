import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validate } from "../scripts/check-config.mjs";

const common = {
  LIVEKIT_URL: "wss://room.example.org",
  LIVEKIT_API_KEY: "example",
  LIVEKIT_API_SECRET: "example",
  SARVAM_API_KEY: "example",
  AGENT_KEY: "agent",
};
const agent = { ...common, CF_WORKER_URL: "https://worker.example.org" };
const worker = {
  ...common, ADMIN_KEY: "admin", JWT_SECRET: "jwt",
  GOOGLE_CLIENT_ID: "example.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "example", RESEND_API_KEY: "example",
};

test("worker and agent require only their own settings", () => {
  assert.deepEqual(validate("worker", worker).problems, []);
  assert.deepEqual(validate("agent", agent).problems, []);
  assert.ok(validate("worker", agent).problems.includes("Missing ADMIN_KEY"));
  assert.ok(validate("agent", worker).problems.includes("Missing CF_WORKER_URL"));
});

test("optional search supports both Serper key spellings", () => {
  assert.deepEqual(validate("agent", agent).providers, []);
  for (const name of ["serper_api_key", "SERPER_API_KEY"]) {
    const result = validate("agent", { ...agent, [name]: "example", TAVILY_API_KEY: "example" });
    assert.deepEqual(result.providers, ["Tavily", "Serper"]);
  }
});

test("reject shared keys, insecure origins and credentials in URLs", () => {
  assert.ok(validate("worker", { ...worker, ADMIN_KEY: worker.AGENT_KEY }).problems.length);
  for (const origin of ["http://remote.example", "https://u:p@example.org", "https://example.org/report"]) {
    assert.ok(validate("agent", { ...agent, CF_WORKER_URL: origin }).problems.length);
  }
});

test("CLI reports field names and never echoes their contents", () => {
  const marker = "sentinel-for-test";
  const file = fileURLToPath(new URL("../scripts/check-config.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [file, "agent"], {
    encoding: "utf8", env: { ...agent, LIVEKIT_URL: marker },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /LIVEKIT_URL/);
  assert.equal((result.stdout + result.stderr).includes(marker), false);
});
