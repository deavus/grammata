// CPU probe for the v0.6.0 and v0.6.1 tools (in-process, warm). Usage: npx tsx scripts/bench-v6.ts
import { sqliteDb } from "../src/local-db.ts";
import { handleHttp } from "../src/mcp.ts";
const db = sqliteDb();
const cases: [string, Record<string, unknown>][] = [
  ["textual_variants", { reference: "Romans 8" }], ["textual_variants", { reference: "Luke 1" }], ["textual_variants", { reference: "Mark 16:9-20" }],
  ["confession_lookup", { verse: "Psalm 119" }], ["confession_lookup", { search: "God" }], ["confession_lookup", { document: "wlc", section: "1-50" }],
  ["confession_lookup", { verse: "Romans 8" }], ["strongs_lookup", { id: "G1909", full_definition: true }], ["strongs_lookup", { id: "G4309" }], ["strongs_lookup", { id: "G1909", thayer: true }],
  ["dictionary_lookup", { term: "Nethinim" }], ["dictionary_lookup", { term: "BIBLE, THE", dictionary: "isbe" }], ["dictionary_lookup", { term: "swaddling band", detail: "brief" }],
  ["dictionary_lookup", { term: "Nethinimm" }], ["dictionary_lookup", { search: "tabernacle curtains" }], ["dictionary_lookup", { search: "tabernacle curtains", detail: "snippet", limit: 50 }],
  ["dictionary_lookup", { search: "the", limit: 100 }], ["dictionary_lookup", { search: "God OR Lord", match: "any", order: "alphabetical" }],
  ["dictionary_lookup", { verse: "Romans 8:28" }], ["dictionary_lookup", { verse: "Romans 8", limit: 100 }], ["dictionary_lookup", { verse: "Genesis 1", limit: 100 }], ["dictionary_lookup", { verse: "Psalm 119" }],
];
for (let pass = 0; pass < 2; pass++) for (const [name, args] of cases) {
  const t0 = performance.now();
  const res = await handleHttp(new Request("http://x/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), db);
  const body = await res.text();
  if (pass) console.log((performance.now() - t0).toFixed(2).padStart(7) + " ms " + String(body.length).padStart(7) + " B  " + name + " " + JSON.stringify(args).slice(0, 80) + (body.includes('"isError":true') ? "  [ERROR]" : ""));
}
