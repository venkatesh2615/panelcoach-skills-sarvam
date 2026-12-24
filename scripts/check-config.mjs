// Local preflight only. Print field names, never their values.
import { pathToFileURL } from "node:url";

const common = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "SARVAM_API_KEY", "AGENT_KEY"];
const profiles = {
  agent: [...common, "CF_WORKER_URL"],
  worker: [...common, "JWT_SECRET", "ADMIN_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "RESEND_API_KEY"],
};

export function validate(profile, env) {
  if (!Object.hasOwn(profiles, profile)) throw Error("Choose agent or worker.");
  const read = key => env[key]?.trim() || "";
  const problems = [];
  for (const key of profiles[profile]) {
    const value = read(key);
    if (!value) {
      problems.push("Missing " + key);
      continue;
    }
    if (key === "CF_WORKER_URL" || key === "LIVEKIT_URL") {
      const expected = key === "LIVEKIT_URL" ? "wss:" : "https:";
      const uri = URL.parse(value);
      if (!uri || uri.protocol !== expected || uri.username || uri.password ||
          uri.search || uri.hash || uri.pathname !== "/") {
        problems.push("Expected " + expected + " origin for " + key);
      }
    }
    if (key === "GOOGLE_CLIENT_ID" && !value.endsWith(".apps.googleusercontent.com")) {
      problems.push("Invalid GOOGLE_CLIENT_ID suffix");
    }
  }
  if (profile === "worker") {
    const keys = ["JWT_SECRET", "AGENT_KEY", "ADMIN_KEY"].map(read).filter(Boolean);
    if (new Set(keys).size !== keys.length) problems.push("Use independent signing, agent and admin keys");
  }
  const providers = [];
  if (profile === "agent") {
    if (read("TAVILY_API_KEY")) providers.push("Tavily");
    if (read("serper_api_key") || read("SERPER_API_KEY")) providers.push("Serper");
  }
  return { problems, providers };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const profile = process.argv[2];
  if (!Object.hasOwn(profiles, profile)) {
    console.error("Usage: node --env-file=.env scripts/check-config.mjs agent|worker");
    process.exitCode = 2;
  } else {
    const { problems, providers } = validate(profile, process.env);
    for (const message of problems) console.error(message);
    if (problems.length) process.exitCode = 1;
    else console.log(profile + " settings passed local checks. No network requests were made.");
    if (profile === "agent") console.log("Search providers:", providers.join(", ") || "search links only");
  }
}
