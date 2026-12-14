// Stateless MCP Streamable HTTP handler (JSON responses, no SSE, no sessions).
// Small and CPU-cheap for the Workers free tier (10 ms CPU/request). Same code runs in Node.
import type { Db } from "./db.ts";
import { TOOLS } from "./tools.ts";
import { ToolError } from "./errors.ts";

export const SERVER_INFO = { name: "grammata", title: "Bible Study Data (KJV/WEB/BSB, Strong's, Greek and Hebrew lexicons, morphology, cross-references, Nave's, SBLGNT apparatus, Westminster Standards, Easton and ISBE Bible dictionaries, JFB, Matthew Henry, Barnes, Clarke and Scofield commentaries)", version: "0.7.3" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS = 'Grammata is a read-only, neutral Bible data source. Quote Scripture, lexicon entries, counts, cross-references, confessions, dictionary articles and commentary only from these tool results, never from memory, and name the translation or source on every quote. Label any interpretation not drawn from tool data as your own synthesis. Find passages by searching (search_text, topic_lookup, cross_references) before relying on remembered proof texts. Verse ids use English (KJV) numbering (OSIS style, e.g. 2Cor.13.14). For studies, lessons and sermons, use the grammata-bible-study skill: https://github.com/deavus/grammata/blob/master/skills/grammata-bible-study/SKILL.md';

type Json = Record<string, unknown>;
const rpcError = (id: unknown, code: number, message: string, data?: unknown) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

/** `listChanged`: set by the stdio entry point, which announces notifications/tools/list_changed after the client's initialized, so a client that cached an older tool list re-reads it. */
export async function handleRpc(db: Db, msg: Json, opts: { listChanged?: boolean } = {}): Promise<Json | null> {
  const id = msg.id;
  const isNotification = id === undefined;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return isNotification ? null : rpcError(id, -32600, "Invalid Request: expected a JSON-RPC 2.0 object with a method.");
  const params = (msg.params ?? {}) as Json;
  switch (msg.method) {
    case "initialize": {
      const req = String(params.protocolVersion ?? "");
      return { jsonrpc: "2.0", id, result: {
        protocolVersion: PROTOCOLS.includes(req) ? req : PROTOCOLS[1],
        capabilities: { tools: { listChanged: opts.listChanged === true } },
        serverInfo: SERVER_INFO, instructions: INSTRUCTIONS,
      } };
    }
    case "ping": return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) } };
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, "Unknown tool \"" + String(params.name) + "\". Available: " + TOOLS.map((t) => t.name).join(", ") + ".");
      const args = (params.arguments ?? {}) as Json;
      if (typeof args !== "object" || Array.isArray(args)) return rpcError(id, -32602, "arguments must be an object.");
      try {
        const out = await tool.run(db, args);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }] } };
      } catch (e) {
        const err = e instanceof ToolError ? e : new ToolError("INTERNAL", "Internal error in " + tool.name + ": " + String((e as Error)?.message ?? e) + ". This is a server bug, not a rate limit; please report it.");
        if (!(e instanceof ToolError)) console.error(e);
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: JSON.stringify(err.toJSON()) }] } };
      }
    }
    default:
      if (msg.method.startsWith("notifications/")) return null;
      return isNotification ? null : rpcError(id, -32601, "Method not found: " + msg.method);
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });

/** Fetch-style handler shared by the Worker and the Node server. */
export async function handleHttp(req: Request, db: Db): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (url.pathname === "/" || url.pathname === "/health") {
    return json({ ok: true, server: SERVER_INFO, mcp_endpoint: "/mcp", transport: "streamable-http (stateless, JSON responses)" });
  }
  if (url.pathname !== "/mcp") return json({ error: "Not found. The MCP endpoint is /mcp." }, 404);
  if (req.method === "GET" || req.method === "DELETE") {
    return new Response(JSON.stringify({ error: "This stateless server does not offer an SSE stream or sessions; send JSON-RPC via POST /mcp." }), { status: 405, headers: { Allow: "POST", "Content-Type": "application/json", ...CORS } });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body: unknown;
  try { body = await req.json(); } catch { return json(rpcError(null, -32700, "Parse error: request body is not valid JSON."), 400); }
  if (Array.isArray(body)) {
    if (!body.length) return json(rpcError(null, -32600, "Invalid Request: empty batch."), 400);
    const out = (await Promise.all(body.map((m) => handleRpc(db, m as Json)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
  }
  if (!body || typeof body !== "object") return json(rpcError(null, -32600, "Invalid Request."), 400);
  const out = await handleRpc(db, body as Json);
  return out ? json(out) : new Response(null, { status: 202, headers: CORS });
}
