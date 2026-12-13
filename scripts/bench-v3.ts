// CPU-time probe (in-process, warm cache) for the heaviest v0.3/v0.4 paths; D1 limit is 10 ms CPU per request on the free plan.
import { sqliteDb } from "../src/local-db.ts";
import { handleRpc } from "../src/mcp.ts";
const db = sqliteDb();
const cases: [string, Record<string, unknown>][] = [
  ["strongs_occurrences", { id: "G3588", morph: { case: "genitive" }, translation: "none", limit: 50 }],
  ["strongs_occurrences", { id: "G3588", morph: { case: "genitive" }, words: true, translation: "none", limit: 50 }],
  ["strongs_occurrences", { id: "G2532", words: true, translation: "none", limit: 50 }],
  ["strongs_occurrences", { id: "H3068", morph: { function: "Noun" }, translation: "none", limit: 50 }],
  ["strongs_occurrences", { id: "G3588", translation: "none", limit: 50 }],
  ["tagged_text", { reference: "Psalm 119" }],
  ["tagged_text", { reference: "Romans 8" }],
  ["cross_references", { reference: "Psalm 119", limit: 100 }],
  ["cross_references", { reference: "Genesis 1", limit: 100, translation: "kjv" }],
  ["cross_references", { reference: "John 3:16" }],
  ["cross_references", { reference: "3 John 1:14", limit: 100 }],
  ["strongs_lookup", { id: "H7307" }],
  ["strongs_lookup", { id: "H6", full_definition: true }],
  ["strongs_lookup", { id: "H7307G" }],
  ["strongs_lookup", { id: "H3588" }],
  ["strongs_lookup", { id: "G3588" }],
];
let id = 0;
for (const [name, args] of cases) {
  let best = 1e9, bytes = 0;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const j: any = await handleRpc(db, { jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } } as any);
    best = Math.min(best, performance.now() - t0);
    bytes = j.result.content[0].text.length;
    if (j.result.isError) { console.log("ERROR", name, j.result.content[0].text.slice(0, 200)); break; }
  }
  console.log(name.padEnd(20), JSON.stringify(args).slice(0, 80).padEnd(82), best.toFixed(1).padStart(6) + " ms", String(bytes).padStart(7) + " B");
}
