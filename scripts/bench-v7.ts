// CPU probe for the v0.7.0 tools (commentary, commentary_search, commentary_works, cross_references per_verse) (in-process, warm). Usage: npx tsx scripts/bench-v7.ts
import { sqliteDb } from "../src/local-db.ts";
import { handleHttp } from "../src/mcp.ts";
const db = sqliteDb();
const cases: [string, Record<string, unknown>][] = [
  ["commentary_works", {}], ["commentary", {}],
  ["commentary", { reference: "John 3:16" }], ["commentary", { reference: "John 3:16", detail: "outline" }], ["commentary", { reference: "Ephesians 6:10-20" }], ["commentary", { reference: "Ephesians 6:10-20", detail: "outline" }],
  ["commentary", { reference: "Romans 8" }], ["commentary", { reference: "Romans 8", detail: "outline" }], ["commentary", { reference: "Psalm 119", detail: "outline" }], ["commentary", { reference: "Genesis 1-3", detail: "outline" }],
  ["commentary", { reference: "Ephesians 6:10-20", exclude: ["soteriology:arminian"] }], ["commentary", { reference: "Revelation 20", exclude: ["eschatology:postmillennial"] }],
  ["commentary_search", { query: "principalities" }], ["commentary_search", { query: "whole armour", match: "phrase" }], ["commentary_search", { query: "grace", limit: 100 }], ["commentary_search", { query: "the", limit: 100, detail: "brief" }],
  ["commentary_search", { query: "God OR Lord", match: "any", order: "canonical", limit: 100 }], ["commentary_search", { query: "dispensation*", exclude: ["soteriology:arminian"] }], ["commentary_search", { query: "armou*", books: ["Eph"] }],
  ["cross_references", { reference: "Ephesians 6", limit: 100 }], ["cross_references", { reference: "Ephesians 6", per_verse: 2, limit: 100 }], ["cross_references", { reference: "Romans 8", per_verse: 3, limit: 100 }],
];
for (let pass = 0; pass < 2; pass++) for (const [name, args] of cases) {
  const t0 = performance.now();
  const res = await handleHttp(new Request("http://x/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), db);
  const body = await res.text();
  if (pass) console.log((performance.now() - t0).toFixed(2).padStart(7) + " ms " + String(body.length).padStart(7) + " B  " + name + " " + JSON.stringify(args).slice(0, 80) + (body.includes('"isError":true') ? "  [ERROR]" : ""));
}
