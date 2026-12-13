// Shared MCP client helpers for tests and the smoke script.
export type Caller = (method: string, params?: unknown) => Promise<any>;

/**
 * Pacing (v0.7.2): the deployed Worker allows 120 requests per 60 s per client IP, and the smoke suite makes ~830
 * requests. SMOKE_MIN_INTERVAL_MS sets the minimum gap between request starts (default 0 = no pacing).
 */
const minInterval = Number(process.env.SMOKE_MIN_INTERVAL_MS ?? 0);
let nextStart = 0;
async function pace() {
  if (!(minInterval > 0)) return;
  const now = Date.now();
  const wait = Math.max(0, nextStart - now);
  nextStart = Math.max(now, nextStart) + minInterval;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

export function httpCaller(url: string): Caller {
  let id = 0;
  return async (method, params = {}) => {
    await pace();
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
    if (!res.ok) throw new Error("HTTP " + res.status + ": " + (await res.text()));
    return res.json();
  };
}

/** Call a tool; returns { ok, data } where data is the parsed JSON payload (or error object). */
export async function tool(call: Caller, name: string, args: Record<string, unknown>) {
  const r = await call("tools/call", { name, arguments: args });
  if (r.error) throw new Error("JSON-RPC error " + r.error.code + ": " + r.error.message);
  const text = r.result.content[0].text as string;
  return { ok: !r.result.isError, data: JSON.parse(text), bytes: text.length };
}
