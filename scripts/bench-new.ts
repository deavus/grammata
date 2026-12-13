
import { sqliteDb } from "../src/local-db.ts";
import { handleHttp } from "../src/mcp.ts";
const db = sqliteDb();
const cases: [string, Record<string, unknown>][] = [
  ["topic_lookup", { verse: "John 3:16", limit: 25 }], ["topic_lookup", { verse: "Genesis 1:1", limit: 25 }], ["topic_lookup", { verse: "John 3", limit: 100 }],
  ["get_passage", { reference: "Psalm 119", translations: ["kjv", "web", "bsb"], original: "words" }],
  ["get_passage", { reference: "Psalm 3", versification: "hebrew" }], ["get_passage", { reference: "Psalms", versification: "hebrew", translations: ["kjv"] }],
  ["strongs_lookup", { id: "G4151" }], ["topic_lookup", { search: "holy ghost" }], ["topic_lookup", { search: "God", limit: 25 }],
];
for (const [name, args] of cases) {
  const t0 = performance.now();
  const res = await handleHttp(new Request("http://x/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), db);
  const body = await res.text();
  console.log((performance.now() - t0).toFixed(2).padStart(7) + " ms " + String(body.length).padStart(7) + " B  " + name + " " + JSON.stringify(args).slice(0, 90) + (body.includes('"isError":true') ? "  [ERROR]" : ""));
}
