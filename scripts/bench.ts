// Rough per-request CPU/latency benchmark of the shared handler on local SQLite (not Workers, but same JS work).
import { sqliteDb } from "../src/local-db.ts";
import { handleHttp } from "../src/mcp.ts";
const db = sqliteDb();
const cases: [string, Record<string, unknown>][] = [
  ["get_passage", { reference: "John 3:16" }],
  ["get_passage", { reference: "Genesis 1-10", translations: ["kjv", "web", "bsb"] }],
  ["get_passage", { reference: "Psalm 119", original: "words" }],
  ["strongs_occurrences", { id: "G3588", limit: 200 }],
  ["strongs_occurrences", { id: "H853", limit: 50, books: ["Psalms"] }],
  ["search_text", { query: "the", limit: 100 }],
  ["search_text", { query: "grace", order: "relevance" }],
  ["topic_lookup", { topic: "God", limit: 100 }],
  ["topic_lookup", { search: "spirit" }],
];
for (const [name, args] of cases) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  for (let i = 0; i < 3; i++) await handleHttp(new Request("http://x/mcp", { method: "POST", body }), db); // warm
  const N = 20; const c0 = process.cpuUsage(); const t0 = performance.now(); let bytes = 0;
  for (let i = 0; i < N; i++) bytes = (await (await handleHttp(new Request("http://x/mcp", { method: "POST", body }), db)).text()).length;
  const cpu = process.cpuUsage(c0);
  console.log(((cpu.user + cpu.system) / 1000 / N).toFixed(2).padStart(6) + " ms CPU  " + ((performance.now() - t0) / N).toFixed(2).padStart(6) + " ms wall  " + String(bytes).padStart(7) + " B  " + name + " " + JSON.stringify(args));
}
