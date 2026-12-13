// Export data/bible.db as D1-importable SQL, split into parts that each stay under the
// Workers Free daily write budget (100,000 rows written/day). Each part is capped at D1_ROWS_PER_PART (default 75,000 = 25% headroom for the
// row-count estimate being approximate, the FTS shadow tables in particular); the script exits non-zero if any single part would exceed it.
// Usage: npm run export-d1-sql  ->  data/d1/part-1.sql, part-2.sql, ...
// Local:  npx wrangler d1 execute grammata --local --file data/d1/part-1.sql   (repeat per part)
// Remote: same with --remote, one part per UTC day on the free plan.
import Database from "better-sqlite3";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { SCHEMA } from "../src/schema.ts";

const db = new Database(process.env.DB_PATH ?? "data/bible.db", { readonly: true });
const BUDGET = Number(process.env.D1_ROWS_PER_PART ?? 75000);
const MAX_STMT = 90_000; // bytes; D1 limit is 100 KB per statement
const OUT = "data/d1";
if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(OUT, { recursive: true });

const lit = (v: unknown) => v == null ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";

type Unit = { label: string; rows: number; sql: string[] };
const units: Unit[] = [];
// schema first (DDL), as its own unit
units.push({ label: "schema", rows: 0, sql: SCHEMA.trim().split(/;\s*\n/).map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/;$/, "") + ";") });

// A row whose statement would exceed D1's 100 KB limit (e.g. the packed occurrence lists of G3588) is inserted with the first chunk of its
// longest text column and completed with UPDATE ... SET col = col || '<chunk>' statements (each one extra row write, no index change).
function chunks(v: string, maxBytes: number): string[] {
  const out: string[] = []; let cur = "", bytes = 0;
  for (const ch of v) { const b = Buffer.byteLength(ch); if (bytes + b > maxBytes) { out.push(cur); cur = ""; bytes = 0; } cur += ch; bytes += b; }
  if (cur) out.push(cur);
  return out;
}
function tableUnit(table: string, cols: string[], indexes = 0, extraRowsPerRow = 0, pk: string[] = [cols[0]], range = "", label = table) {
  const rows = db.prepare("SELECT " + cols.join(", ") + " FROM " + table + (range ? " WHERE " + range : "") + " ORDER BY rowid").raw().all() as unknown[][];
  const sql: string[] = [];
  let cur = "", split = 0, appended = 0;
  const head = "INSERT INTO " + table + " (" + cols.join(", ") + ") VALUES ";
  for (const r of rows) {
    let tuple = "(" + r.map(lit).join(", ") + ")";
    let tail: string[] = [];
    if (Buffer.byteLength(head + tuple) > MAX_STMT) {
      // every long text column keeps its first 30 KB in the INSERT; the rest follows in UPDATEs
      const vals = r.map((x) => x);
      const where = pk.map((k) => k + " = " + lit(r[cols.indexOf(k)])).join(" AND ");
      // several long columns in one row (strongs: packed verses + Thayer's entry) share the INSERT's budget
      const long = r.filter((x) => typeof x === "string" && Buffer.byteLength(x) > 30_000).length;
      const firstMax = Math.floor(60_000 / Math.max(1, long));
      r.forEach((x, i) => {
        if (typeof x !== "string" || Buffer.byteLength(x) <= 30_000) return;
        const [head1, ...rest0] = chunks(x, firstMax);
        const first = head1, rest = chunks(rest0.join(""), 30_000);
        vals[i] = first;
        tail.push(...rest.map((c) => "UPDATE " + table + " SET " + cols[i] + " = " + cols[i] + " || " + lit(c) + " WHERE " + where + ";"));
      });
      tuple = "(" + vals.map(lit).join(", ") + ")";
      if (Buffer.byteLength(head + tuple) > MAX_STMT) throw new Error(table + " row too large for D1 even after splitting: " + Buffer.byteLength(tuple) + " bytes");
      split++; appended += tail.length;
      if (cur) { sql.push(cur + ";"); cur = ""; }
      sql.push(head + tuple + ";", ...tail);
      continue;
    }
    if (cur && Buffer.byteLength(cur) + Buffer.byteLength(tuple) + 2 > MAX_STMT) { sql.push(cur + ";"); cur = ""; }
    cur = cur ? cur + ",\n" + tuple : head + tuple;
  }
  if (cur) sql.push(cur + ";");
  units.push({ label: label + (split ? " (" + split + " oversize rows completed by " + appended + " UPDATEs)" : ""), rows: rows.length * (1 + indexes + extraRowsPerRow) + appended, sql });
}

tableUnit("meta", ["k", "v"], 1);
for (const tr of ["kjv", "web", "bsb"]) {
  tableUnit("text_" + tr, ["vid", "text"]);
  const ftsRows = (db.prepare("SELECT count(*) AS n FROM fts_" + tr + "_data").get() as { n: number }).n + (db.prepare("SELECT count(*) AS n FROM fts_" + tr + "_idx").get() as { n: number }).n;
  units.push({ label: "fts_" + tr + " rebuild", rows: ftsRows, sql: ["INSERT INTO fts_" + tr + "(fts_" + tr + ") VALUES('rebuild');"] });
}
tableUnit("versification", ["scheme", "src", "kjv"], 2, 0, ["scheme", "src"]); // composite PK + kjv index
tableUnit("strongs", ["id", "base", "lang", "lemma", "translit", "morph", "gloss", "definition", "def_source", "senses", "occ_words", "occ_words_tr", "occ_words_na", "occ_verses", "verses", "word_glosses", "word_morph", "hdef", "bdb", "thayer"], 1); // TEXT primary key = one index row each
tableUnit("strongs_xwalk", ["from_id", "relation", "to_id", "to_base", "raw"], 2, 0, ["from_id", "relation", "to_id"]); // autoindex for the composite PK + to_base index
tableUnit("orig_words", ["chapter", "part", "words"], 1, 0, ["chapter", "part"]);
tableUnit("topics", ["id", "name", "entries", "ref_count", "see"], 1);
tableUnit("topic_verse", ["chapter", "part", "data"], 1, 0, ["chapter", "part"]);
tableUnit("morph_codes", ["n", "code", "lang", "parse", "feat"], 1); // unique index on code
tableUnit("xref", ["chapter", "part", "data"], 1, 0, ["chapter", "part"]);
tableUnit("xref_unmapped", ["from_vid", "from_ref", "to_ref", "votes", "reason"], 1, 0, ["from_vid", "to_ref"]);
tableUnit("xref_remapped", ["from_vid", "to_vid", "to_end", "votes", "from_orig", "to_orig", "scheme"], 1, 0, ["from_vid", "to_vid", "to_end", "votes"]);
tableUnit("sblgnt", ["vid", "ref", "text", "app"], 1, 0, ["vid", "ref"]); // composite PK autoindex
tableUnit("confession", ["id", "doc", "num", "chapter", "title", "text", "text_proofs", "proofs"], 1); // unique (doc, num) index
tableUnit("confession_verse", ["chapter", "vstart", "vend", "sec", "proof"], 1, 0, ["chapter", "vstart", "sec", "proof"]); // chapter index
tableUnit("dictionary", ["id", "dict", "head", "norm", "num", "text", "chars", "links"], 1); // + norm index
tableUnit("dictionary_verse", ["chapter", "part", "data"], 1, 0, ["chapter", "part"]);
// dictionary_fts is an external-content index over dictionary: one 'rebuild' would read 25 MB of text in a single statement, so it is filled in
// slices of about 2 MB of article text (INSERT ... SELECT by id range). Row estimate: the final index tables plus 50% for segment merges along the way.
{
  const n = (t: string) => (db.prepare("SELECT count(*) AS n FROM " + t).get() as { n: number }).n;
  const ftsRows = Math.ceil(1.5 * (n("dictionary_fts_data") + n("dictionary_fts_idx") + n("dictionary_fts_docsize") + 1));
  const ids = db.prepare("SELECT id, chars FROM dictionary ORDER BY id").all() as { id: number; chars: number }[];
  const SLICE = 2_000_000; const sl: [number, number][] = []; let from = ids[0].id, acc = 0;
  for (const r of ids) { acc += r.chars; if (acc >= SLICE) { sl.push([from, r.id]); from = r.id + 1; acc = 0; } }
  if (from <= ids[ids.length - 1].id) sl.push([from, ids[ids.length - 1].id]);
  sl.forEach(([a, z], i) => units.push({ label: "dictionary_fts slice " + (i + 1) + "/" + sl.length, rows: Math.ceil(ftsRows / sl.length), sql: ["INSERT INTO dictionary_fts (rowid, head, text) SELECT id, head, text FROM dictionary WHERE id BETWEEN " + a + " AND " + z + ";"] }));
}
tableUnit("topics_fts", ["rowid", "name", "labels"], 0, 2); // + docsize row + FTS index pages (approx.)
// Commentaries (v0.7.0): the work list and chapter index are small; the 55k entries and their FTS index are cut into id ranges of about 4 MB of text.
// Each range travels with its own FTS slice (INSERT ... SELECT by id range), so no part needs the whole 85 MB index in one statement; the row
// estimate for the slices is the final index tables plus 50% for segment merges, as for dictionary_fts.
tableUnit("commentary_work", ["work", "ord", "entries", "chars", "books"], 1);
tableUnit("commentary_index", ["chapter", "data"], 0);
{
  const n = (t: string) => (db.prepare("SELECT count(*) AS n FROM " + t).get() as { n: number }).n;
  const ftsRows = Math.ceil(1.5 * (n("commentary_fts_data") + n("commentary_fts_idx") + n("commentary_fts_docsize") + 1));
  const ids = db.prepare("SELECT id, length(CAST(text AS BLOB)) AS b FROM commentary ORDER BY id").all() as { id: number; b: number }[];
  const SLICE = 4_000_000; const sl: [number, number][] = []; let from = ids[0].id, acc = 0;
  for (const r of ids) { acc += r.b; if (acc >= SLICE) { sl.push([from, r.id]); from = r.id + 1; acc = 0; } }
  if (from <= ids[ids.length - 1].id) sl.push([from, ids[ids.length - 1].id]);
  sl.forEach(([a, z], i) => {
    tableUnit("commentary", ["id", "work", "kind", "vstart", "vend", "text", "chars"], 0, 0, ["id"], "id BETWEEN " + a + " AND " + z, "commentary chunk " + (i + 1) + "/" + sl.length);
    units.push({ label: "commentary_fts slice " + (i + 1) + "/" + sl.length, rows: Math.ceil(ftsRows / sl.length), sql: ["INSERT INTO commentary_fts (rowid, text) SELECT id, text FROM commentary WHERE id BETWEEN " + a + " AND " + z + ";"] });
  });
}

// Pack the units into the fewest parts that each stay under BUDGET, spreading them evenly (largest first into the lightest part).
// A table and its FTS rebuild (or, for dictionary, its FTS slices) travel together (the rebuild reads the table); the schema and meta always lead part 1.
const lead = units.filter((u) => u.label === "schema" || u.label === "meta");
const rest = units.filter((u) => !lead.includes(u));
type Pack = { units: Unit[]; rows: number };
const packs: Pack[] = [];
for (const u of rest) {
  const m = u.label.match(/^fts_(\w+) rebuild$/);
  if (m) { const t = packs.find((p) => p.units.some((x) => x.label.startsWith("text_" + m[1]))); if (t) { t.units.push(u); t.rows += u.rows; continue; } }
  const cm = u.label.match(/^commentary_fts slice (\d+)\/(\d+)$/);
  if (cm) { const t = packs.find((q) => q.units.some((x) => x.label.startsWith("commentary chunk " + cm[1] + "/"))); if (t) { t.units.push(u); t.rows += u.rows; continue; } }
  if (u.label.startsWith("dictionary_fts slice")) { const t = packs.find((p) => p.units.some((x) => /^dictionary( |$)/.test(x.label))); if (t) { t.units.push(u); t.rows += u.rows; continue; } }
  packs.push({ units: [u], rows: u.rows });
}
const order = new Map(units.map((u, i) => [u, i]));
const leadRows = lead.reduce((x, u) => x + u.rows, 0);
let parts: Unit[][] = [];
for (let k = 1; k <= 12; k++) {
  const bins: Pack[] = Array.from({ length: k }, (_, i) => ({ units: i === 0 ? [...lead] : [], rows: i === 0 ? leadRows : 0 }));
  for (const p of [...packs].sort((x, y) => y.rows - x.rows)) {
    const bin = bins.reduce((best, c) => (c.rows < best.rows ? c : best));
    bin.units.push(...p.units); bin.rows += p.rows;
  }
  if (bins.every((x) => x.rows <= BUDGET) || k === 12) { parts = bins.filter((x) => x.units.length).map((x) => x.units.sort((p, q) => order.get(p)! - order.get(q)!)); break; }
}
const summary = parts.map((p, i) => {
  const file = OUT + "/part-" + (i + 1) + ".sql";
  writeFileSync(file, p.flatMap((u) => ["-- " + u.label + " (~" + u.rows + " rows written)", ...u.sql]).join("\n") + "\n");
  return { file, units: p.map((u) => u.label), est_rows_written: p.reduce((s, u) => s + u.rows, 0) };
});
const over = summary.filter((p) => p.est_rows_written > BUDGET);
if (over.length) { console.error("A single unit is larger than the per-part budget: " + over.map((p) => p.file + " " + p.est_rows_written).join(", ")); process.exitCode = 1; }
console.log(JSON.stringify({ budget_per_part: BUDGET, headroom_pct_per_part: summary.map((p) => Math.round(100 - (100 * p.est_rows_written) / 100000)), parts: summary, total_est_rows_written: units.reduce((s, u) => s + u.rows, 0) }, null, 2));
