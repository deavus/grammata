// stdio MCP entry point: newline-delimited JSON-RPC 2.0 on stdin/stdout, backed by the local SQLite DB.
// Uses the same handleRpc() as the HTTP / Worker transports. stdout carries ONLY JSON-RPC messages;
// any logging goes to stderr. No network is used.
// Usage: node --import tsx src/stdio.ts   (DB path from DB_PATH, default <repo>/data/bible.db)
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync, readdirSync, statSync } from "node:fs";
import { sqliteDb } from "./local-db.ts";
import { handleRpc, SERVER_INFO } from "./mcp.ts";

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH ? resolve(process.env.DB_PATH) : resolve(here, "..", "data", "bible.db");
if (!existsSync(dbPath)) {
  console.error("grammata: database not found at " + dbPath + ". Build it with: npm run fetch-data && npm run build-db");
  process.exit(1);
}
const db = sqliteDb(dbPath);

// Code is loaded once, at process start (tsx compiles src/ on the fly, so there is no build output that could go stale; a NEW process always runs the current src).
// A process started before the last edit keeps serving the old code until the client restarts it. Say so loudly instead of silently.
const newestSource = (dir = here): number => readdirSync(dir, { withFileTypes: true }).reduce((m, e) => Math.max(m, e.isDirectory() ? newestSource(resolve(dir, e.name)) : statSync(resolve(dir, e.name)).mtimeMs), 0);
const startedAt = Date.now(), loadedSourceAt = newestSource();
console.error("grammata (stdio) v" + SERVER_INFO.version + " pid " + process.pid + " started " + new Date(startedAt).toISOString() + "; src last changed " + new Date(loadedSourceAt).toISOString() + "; database " + dbPath);
let warned = false;
setInterval(() => {
  if (!warned && newestSource() > loadedSourceAt + 1000) { warned = true; console.error("grammata: src/ changed after this process started (pid " + process.pid + "); it is still serving the OLD code. Restart the connector to load the current code."); }
}, 30_000).unref();

const send = (msg: unknown) => { process.stdout.write(JSON.stringify(msg) + "\n"); };

// Handle messages concurrently but write responses in arrival order? Not required by MCP; responses are
// matched by id, so write each as soon as it is ready.
let pending = 0;
let closed = false;
const maybeExit = () => { if (closed && pending === 0) process.exit(0); };

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const text = line.trim();
  if (!text) return;
  let msg: unknown;
  try { msg = JSON.parse(text); } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: line is not valid JSON." } });
    return;
  }
  pending++;
  (async () => {
    try {
      if (Array.isArray(msg)) {
        if (!msg.length) { send({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: empty batch." } }); return; }
        const out = (await Promise.all(msg.map((m) => handleRpc(db, m, { listChanged: true })))).filter(Boolean);
        if (out.length) send(out);
      } else if (msg && typeof msg === "object") {
        const out = await handleRpc(db, msg as Record<string, unknown>, { listChanged: true });
        if (out) send(out);
        // The tool list can differ from the one a client cached on an earlier run: tell it to re-read (capabilities.tools.listChanged is true on stdio).
        if ((msg as Record<string, unknown>).method === "notifications/initialized") send({ jsonrpc: "2.0", method: "notifications/tools/list_changed" });
      } else {
        send({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request." } });
      }
    } catch (e) {
      console.error("grammata: unexpected error:", e);
      send({ jsonrpc: "2.0", id: (msg as any)?.id ?? null, error: { code: -32603, message: "Internal error: " + String((e as Error)?.message ?? e) } });
    } finally { pending--; maybeExit(); }
  })();
});
rl.on("close", () => { closed = true; maybeExit(); });
