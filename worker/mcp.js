/**
 * Stateless Model Context Protocol (MCP) JSON-RPC 2.0 connector for Sarvam Cowork.
 * Exposes read-only catalog/rubric inspection and deterministic teach-back verification.
 */
import { defaults, panels } from "./panels.js";
import { voices, anchors } from "./catalog.js";
import { studyLanguages } from "./languages.js";
import { grade } from "./tutor.js";

const TOOLS = [
  {
    name: "list_practice_roles",
    description:
      "List published PanelCoach interview roles with their titles, IDs, panel counts, and weighted rubric criteria.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_language_catalog",
    description:
      "Return PanelCoach's exact Sarvam language coverage: 11 spoken voice languages and 22 scheduled Indian study-note languages.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_skill_gap_rubric",
    description:
      "Return the 3-criterion Resolution 04 teach-back rubric and optional role-specific 1-5 scoring anchors.",
    inputSchema: {
      type: "object",
      properties: {
        roleId: { type: "string", description: "Optional role ID such as cloud, backend, or ai." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "grade_teachback",
    description:
      "Deterministically verify a teach-back answer against 3 non-overlapping verbatim evidence spans (concrete action, why it works, how to verify).",
    inputSchema: {
      type: "object",
      properties: {
        answer: { type: "string", minLength: 1, maxLength: 2000 },
        evidence: {
          type: "array",
          items: { type: ["string", "null"] },
          minItems: 3,
          maxItems: 3,
        },
        lesson: { type: "string" },
        example: { type: "string" },
      },
      required: ["answer", "evidence"],
      additionalProperties: false,
    },
  },
];

function rpcResult(id, result) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, result });
}

function rpcError(id, code, message, status = 200) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });
}

export async function handleMcp(req, env) {
  if (req.method === "GET") {
    return Response.json({
      name: "panelcoach-mcp",
      protocol: "2024-11-05",
      description: "Sarvam PanelCoach MCP connector for Cowork & Managed Agents.",
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
    });
  }
  if (req.method !== "POST") {
    return rpcError(null, -32600, "Use POST for MCP JSON-RPC requests.", 405);
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return rpcError(null, -32700, "Parse error", 400);
  }
  if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return rpcError(body?.id, -32600, "Invalid JSON-RPC 2.0 request", 400);
  }
  const { id, method, params } = body;
  if (method === "initialize") {
    return rpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "sarvam-panelcoach", version: "1.0.0" },
    });
  }
  if (method === "notifications/initialized") {
    return rpcResult(id, {});
  }
  if (method === "tools/list") {
    return rpcResult(id, { tools: TOOLS });
  }
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};
    let payload;
    try {
      if (name === "list_practice_roles") {
        const list = env?.DB ? await panels(env.DB) : defaults;
        payload = list
          .filter((r) => r.enabled)
          .map((r) => ({
            id: r.id,
            title: r.title,
            panelists: r.panel.length,
            rubric: r.rubric,
          }));
      } else if (name === "get_language_catalog") {
        payload = {
          voiceLanguages: Object.keys(voices).map((code) => ({
            code,
            name: studyLanguages[code] || code,
            speakers: voices[code],
          })),
          studyNoteLanguages: Object.entries(studyLanguages)
            .filter(([code]) => code !== "en-IN")
            .map(([code, label]) => ({ code, name: label })),
          odiaNote: "Uses or-IN for LiveKit realtime STT and Dictate v1, od-IN for REST STT/TTS/Translate.",
        };
      } else if (name === "get_skill_gap_rubric") {
        const list = env?.DB ? await panels(env.DB) : defaults;
        const role = args.roleId ? list.find((r) => r.id === args.roleId) : null;
        payload = {
          teachBackCriteria: [
            "Concrete action (what specific decision or fix you took)",
            "Causal reasoning (why it works and what trade-off it addresses)",
            "Verification (how you measure or prove success)",
          ],
          scoringRule: "Non-overlapping verbatim spans only; scores map to 0, 33, 67, or 100 for 0–3 distinct evidenced criteria.",
          role: role ? { id: role.id, title: role.title, rubric: role.rubric, anchors: role.anchors || anchors } : null,
          defaultAnchors: anchors,
        };
      } else if (name === "grade_teachback") {
        const answer = String(args.answer || "");
        if (!answer.trim() || answer.length > 2000) {
          return rpcError(id, -32602, "Provide answer text between 1 and 2000 characters.");
        }
        payload = grade(
          {
            evidence: args.evidence,
            lesson: String(args.lesson || "Verify missing criteria with a concrete example."),
            example: String(args.example || "State the action, explain why it works, and add a measurable check."),
          },
          answer,
        );
      } else {
        return rpcError(id, -32601, `Unknown tool: ${name}`);
      }
    } catch (err) {
      return rpcError(id, -32602, err?.message || "Invalid tool arguments");
    }
    return rpcResult(id, {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      isError: false,
    });
  }
  return rpcError(id, -32601, `Method not found: ${method}`);
}
