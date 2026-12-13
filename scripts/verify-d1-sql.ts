// Replay data/d1/part-*.sql into an empty in-memory SQLite database and compare every table with data/bible.db
// (row counts + a SHA-256 over every row), so oversize rows completed by UPDATE chunks are proven lossless.
// Usage: npm run export-d1-sql && npm run verify-d1-sql
import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const src = new Database(process.env.DB_PATH ?? "data/bible.db", { readonly: true });
const dst = new Database(":memory:");
const parts = readdirSync("data/d1").filter((f) => /^part-\d+\.sql$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
for (const p of parts) dst.exec(readFileSync("data/d1/" + p, "utf8"));
const tables = (src.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%\\_data' ESCAPE '\\' AND name NOT LIKE '%\\_idx' ESCAPE '\\' AND name NOT LIKE '%\\_docsize' ESCAPE '\\' AND name NOT LIKE '%\\_config' ESCAPE '\\' AND name NOT LIKE '%\\_content' ESCAPE '\\' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
const digest = (db: Database.Database, t: string) => {
  const h = createHash("sha256"); let n = 0;
  for (const r of db.prepare("SELECT * FROM " + t + " ORDER BY rowid").raw().iterate()) { h.update(JSON.stringify(r)); n++; }
  return { n, sha: h.digest("hex").slice(0, 16) };
};
let bad = 0;
for (const t of tables) {
  if (t === "meta") continue; // built_at etc. are the same rows, but keep the table in the comparison below
  const a = digest(src, t), b = digest(dst, t);
  const ok = a.n === b.n && a.sha === b.sha;
  if (!ok) bad++;
  console.log((ok ? "same  " : "DIFF  ") + t.padEnd(16) + a.n + " rows " + a.sha + (ok ? "" : " vs " + b.n + " rows " + b.sha));
}
const m = digest(src, "meta"), m2 = digest(dst, "meta");
console.log((m.sha === m2.sha ? "same  " : "DIFF  ") + "meta".padEnd(16) + m.n + " rows"); if (m.sha !== m2.sha) bad++;
for (const f of ["kjv", "web", "bsb"]) {
  const q = (db: Database.Database) => JSON.stringify(db.prepare("SELECT rowid FROM fts_" + f + " WHERE fts_" + f + " MATCH 'comforter OR spirit' ORDER BY rowid LIMIT 50").all());
  const ok = q(src) === q(dst); if (!ok) bad++;
  console.log((ok ? "same  " : "DIFF  ") + "fts_" + f + " query results");
}
{
  const q = (db: Database.Database) => JSON.stringify(db.prepare("SELECT rowid, bm25(dictionary_fts, 10.0, 1.0) AS s FROM dictionary_fts WHERE dictionary_fts MATCH 'tabernacle curtains' ORDER BY s, rowid LIMIT 50").all()) + JSON.stringify(db.prepare("SELECT count(*) AS n FROM dictionary_fts WHERE dictionary_fts MATCH 'covenant OR sabbath'").get());
  const ok = q(src) === q(dst); if (!ok) bad++;
  console.log((ok ? "same  " : "DIFF  ") + "dictionary_fts query results and bm25 scores");
}
console.log(bad ? "\n" + bad + " differences" : "\nD1 SQL replay matches data/bible.db");
process.exit(bad ? 1 : 0);
