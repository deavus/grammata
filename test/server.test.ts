// Automated tests: run the acceptance checks in-process against data/bible.db, plus unit tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sqliteDb } from "../src/local-db.ts";
import { handleHttp } from "../src/mcp.ts";
import { parseReference } from "../src/refs.ts";
import { parseStrongs } from "../src/strongs.ts";
import { osisOf } from "../src/books.ts";
import { CHECKS } from "./checks.ts";
import { unpackXrefs, unpackVerses } from "../src/tools.ts";
import type { Caller } from "./helpers.ts";

const db = sqliteDb();
let id = 0;
const call: Caller = async (method, params = {}) => {
  const res = await handleHttp(new Request("http://local/mcp", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }), db);
  return res.json();
};

for (const c of CHECKS) test(c.name, async () => { await c.run(call); });

test("reference parser forms", () => {
  const ids = (s: string) => parseReference(s).map((r) => osisOf(r.start) + (r.end !== r.start ? "-" + osisOf(r.end) : ""));
  assert.deepEqual(ids("2 Cor 13:14"), ["2Cor.13.14"]);
  assert.deepEqual(ids("II Corinthians 13:14"), ["2Cor.13.14"]);
  assert.deepEqual(ids("2Cor.13.14"), ["2Cor.13.14"]);
  assert.deepEqual(ids("John 3:16-18"), ["John.3.16-John.3.18"]);
  assert.deepEqual(ids("John 14:16,26; 15:26"), ["John.14.16", "John.14.26", "John.15.26"]);
  assert.deepEqual(ids("Jude 5"), ["Jude.1.5"]);
  assert.deepEqual(ids("Ps 23"), ["Ps.23.1-Ps.23.6"]);
  assert.deepEqual(ids("John 3:36-4:2"), ["John.3.36-John.4.2"]);
  assert.deepEqual(ids("Song of Solomon 2:1"), ["Song.2.1"]);
  assert.deepEqual(ids("1 Jn 2:1"), ["1John.2.1"]);
  assert.deepEqual(ids("Isaiah 53:5"), ["Isa.53.5"]);
  assert.deepEqual(ids("Philemon 1:6"), ["Phlm.1.6"]);
});

test("Strong's normalization", () => {
  for (const s of ["G4151", "g4151", "G04151", "G004151", " g 4151 "]) assert.equal(parseStrongs(s)?.base, "G4151");
  assert.equal(parseStrongs("H7307G")?.ext, "H7307G");
  assert.equal(parseStrongs("H0430")?.base, "H430");
  assert.equal(parseStrongs("4151"), null);
});

test("MCP protocol: notification -> 202, unknown method -> -32601, GET -> 405", async () => {
  const n = await handleHttp(new Request("http://local/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }), db);
  assert.equal(n.status, 202);
  const u = await call("does/not/exist");
  assert.equal(u.error.code, -32601);
  const g = await handleHttp(new Request("http://local/mcp"), db);
  assert.equal(g.status, 405);
});

test("responses stay compact", async () => {
  const r = await call("tools/call", { name: "get_passage", arguments: { reference: "John 3:16" } });
  assert.ok(r.result.content[0].text.length < 1200, "John 3:16 response is " + r.result.content[0].text.length + " bytes");
});

test("Nave's: only FEAR OF GOD's first line lacks a label; every out-of-range reference is listed in KNOWN-SOURCE-ERRORS.md", async () => {
  const rows = await db.all<{ name: string; entries: string }>("SELECT name, entries FROM topics");
  const empty: string[] = [];
  for (const r of rows) (JSON.parse(r.entries) as { l?: string; s?: string[] }[]).forEach((e, i) => { if (!e.l && !e.s) empty.push(r.name + "#" + i); });
  assert.deepEqual(empty, ["FEAR OF GOD#0"]); // was 10 entries with an empty label before the split-book name fix
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.equal(report.nave_refs_out_of_range, report.nave_bad_ref_sample.length, "bad-ref sample was truncated; raise the sample size");
  const doc = readFileSync("KNOWN-SOURCE-ERRORS.md", "utf8");
  for (const s of report.nave_bad_ref_sample as string[]) assert.ok(doc.includes(s.split(": ").pop()!), "out-of-range reference not documented: " + s);
});

test("cross-reference table decodes to exactly the rows the build report says it loaded", async () => {
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  const rows = await db.all<{ data: string }>("SELECT data FROM xref");
  let n = 0, neg = 0, zero = 0, ranges = 0, maxVotes = -1e9;
  const sources = new Set<number>();
  for (const r of rows) for (const [v, packed] of Object.entries(JSON.parse(r.data) as Record<string, string>)) {
    sources.add(Number(v));
    for (const x of unpackXrefs(packed)) { n++; if (x.votes < 0) neg++; else if (x.votes === 0) zero++; if (x.end !== x.to) ranges++; maxVotes = Math.max(maxVotes, x.votes); assert.ok(x.end >= x.to); }
  }
  assert.equal(n, report.xref_rows_loaded);
  assert.equal(n + report.xref_unmapped.length, report.xref_rows_in_file);
  assert.equal(n, report.xref_rows_in_file, "every OpenBible row loads; 3 John 1:15 is remapped, not dropped");
  assert.equal(neg, report.xref_negative_votes);
  assert.equal(zero, report.xref_zero_votes);
  assert.equal(ranges, report.xref_range_targets);
  assert.equal(report.xref_source_date, "2026-12-07");
  const um = await db.all<{ n: number }>("SELECT count(*) AS n FROM xref_unmapped");
  assert.equal(um[0].n, report.xref_unmapped.length);
  assert.equal(report.xref_unmapped.length, 0);
  assert.equal(report.xref_rows_remapped, 5);
  const rm = await db.all<{ n: number; scheme: string }>("SELECT count(*) AS n, min(scheme) AS scheme FROM xref_remapped");
  assert.equal(rm[0].n, 5);
  assert.ok(report.xref_remapped.every((u: string) => /3John\.1\.15/.test(u) && /3John\.1\.14/.test(u)), "the only remapped references involve 3 John 1:15 -> 1:14");
  assert.ok(maxVotes > 1000);
});

test("every cross-reference target and source exists in KJV numbering", async () => {
  const kjv = new Set((await db.all<{ vid: number }>("SELECT vid FROM text_kjv")).map((r) => r.vid));
  const rows = await db.all<{ chapter: number; data: string }>("SELECT chapter, data FROM xref");
  for (const r of rows) for (const [v, packed] of Object.entries(JSON.parse(r.data) as Record<string, string>)) {
    assert.ok(kjv.has(r.chapter * 1000 + Number(v)), "source " + r.chapter + ":" + v);
    for (const x of unpackXrefs(packed)) assert.ok(kjv.has(x.to) && kjv.has(x.end), "target " + x.to + "-" + x.end);
  }
});

test("morphology index: word_morph has one item per verse and one token per word; every code has an expansion", async () => {
  const rows = await db.all<{ id: string; verses: string; word_morph: string | null; occ_words: number }>("SELECT id, verses, word_morph, occ_words FROM strongs WHERE occ_verses > 0");
  let tokens = 0;
  for (const r of rows) {
    const items = unpackVerses(r.verses), m = (r.word_morph ?? "").split(",");
    assert.equal(m.length, items.length, r.id + " verse items");
    const n = m.reduce((s, x) => s + x.split(".").length, 0);
    assert.equal(n, r.occ_words, r.id + " words");
    tokens += n;
  }
  const codes = await db.all<{ code: string; parse: string | null }>("SELECT code, parse FROM morph_codes");
  assert.ok(codes.length > 1800 && codes.every((c) => c.parse), "all " + codes.length + " codes expanded");
  const known = new Set(codes.map((c) => c.code));
  const chapters = await db.all<{ words: string }>("SELECT words FROM orig_words");
  let words = 0, unknown = 0, misaligned = 0;
  for (const c of chapters) for (const ws of Object.values(JSON.parse(c.words) as Record<string, string[]>)) for (const w of ws) {
    words++;
    const p = w.split("|"); const morph = p[5] ?? "";
    if (!morph) continue;
    const segs = morph.split("/");
    if (p[6] && p[6].split("/").length !== segs.length) misaligned++;
    segs.forEach((x, i) => { if (!x) return; const code = i > 0 && (p[6] || p[2]).startsWith("H") ? segs[0][0] + x : x; if (!known.has(code)) unknown++; });
  }
  assert.equal(words, 146079 + 305648);
  assert.equal(unknown, 0);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.equal(report.morph_hebrew_words_misaligned.length, 2); // the two Q(K) words in 1 Chr 27:12 and Neh 2:13: their Strong's and morph segments do not pair up
  assert.ok(misaligned <= 2);
  assert.ok(tokens > 400000, "tokens " + tokens);
});

test("version is 0.7.0 in package.json and in serverInfo", async () => {
  assert.equal(JSON.parse(readFileSync("package.json", "utf8")).version, "0.7.0");
  const r = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } });
  assert.equal(r.result.serverInfo.version, "0.7.0");
});

test("Hebrew lexicon: every Strong's number 1-8674 has its dictionary entry, every H id resolves its BDB pointer, and the counts match the build report", async () => {
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8")).hebrew_lexicon;
  const rows = await db.all<{ id: string; base: string; hdef: string | null; bdb: string | null }>("SELECT id, base, hdef, bdb FROM strongs WHERE lang = 'H'");
  const bases = new Map(rows.filter((r) => r.id === r.base).map((r) => [Number(r.id.slice(1)), r]));
  for (let n = 1; n <= 8674; n++) assert.ok(bases.get(n)?.hdef, "H" + n + " has a Strong's entry");
  assert.equal(rows.filter((r) => r.hdef).length, 8674, "hdef only on base rows");
  assert.equal(report.strongs_entries, 8674);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const tally = { exact: 0, base_number: 0, none: 0 };
  let holders = 0;
  for (const r of rows) {
    if (Number(r.id.match(/\d+/)![0]) > 8674) continue;
    assert.ok(r.bdb, r.id + " has a BDB mapping, a BDB pointer or a list of BDB splits");
    const b = JSON.parse(r.bdb);
    tally[b.match as keyof typeof tally]++;
    if (b.entry) { holders++; assert.ok(b.entry.bdb_id && (b.entry.text || b.entry.senses), r.id + " entry has content"); }
    if (b.ref) assert.ok(JSON.parse(byId.get(b.ref)!.bdb!).entry, r.id + " -> " + b.ref + " holds the entry");
    if (b.match === "none") assert.ok(b.variants.length >= 2 && b.variants.every((v: any) => /^\d+[a-z]$/.test(v.key)), r.id + " variants");
  }
  assert.equal(tally.exact, report.exact);
  assert.equal(tally.base_number, report.base_number);
  assert.equal(tally.none, report.none_with_variants);
  assert.equal(holders, report.bdb_entries_stored);
  assert.ok(report.none === 0 && report.ids_without_bdb_sample.length === 0, "every id resolves to a BDB entry or a list of splits");
});

test("Hebrew lexicon text is clean: no XML left over, no TWOT text, citations are OSIS ids", async () => {
  const rows = await db.all<{ hdef: string | null; bdb: string | null }>("SELECT hdef, bdb FROM strongs WHERE lang = 'H' AND (hdef IS NOT NULL OR bdb IS NOT NULL)");
  let refs = 0;
  for (const r of rows) {
    for (const j of [r.hdef, r.bdb]) {
      if (!j) continue;
      assert.ok(!/<\/?(w|def|ref|sense|pos|em|stem|asp|foreign|page|status|note)[ >\/]/.test(j), "markup left: " + j.slice(0, 120));
      assert.ok(!/&(amp|lt|gt|quot|#\d+);/.test(j), "entity left: " + j.slice(0, 120));
      assert.ok(!/twot|TWOT|Moody/.test(j), "TWOT text: " + j.slice(0, 120));
    }
    refs += (r.bdb?.match(/\b[1-3]?[A-Z][A-Za-z]+\.\d+\.\d+\b/g) ?? []).length;
  }
  assert.ok(refs > 1000, "BDB outline carries OSIS citations: " + refs);
});

test("build refuses source files that differ from scripts/sources.lock, and the lock covers every raw source", () => {
  const lock = readFileSync("scripts/sources.lock", "utf8").trim().split(/\n/).map((l) => l.split(/\s+/)[1]);
  for (const f of ["OSHL_HebrewStrong.xml", "OSHL_BrownDriverBriggs.xml", "OSHL_LexicalIndex.xml", "OSHL_AugIndex.xml", "OSHL_readme.md", "TBESH.txt", "cross-references.zip", "openbible-xrefs/cross_references.txt", "TAHOT_Gen-Deu.txt", "TEGMC.txt"]) assert.ok(lock.includes(f), f + " is pinned");
  const fetch = readFileSync("scripts/fetch-data.sh", "utf8");
  assert.ok(!/STEPBible-Data\/master/.test(fetch), "STEPBible fetch is pinned to a commit, not master");
  assert.match(fetch, /STEPBIBLE_COMMIT=[0-9a-f]{40}/);
  assert.match(fetch, /OSHL_COMMIT=21c9add13bc727d3a951361778e97e3ff7afd1ce/);
  assert.match(fetch, /OpenBible\.info cross-reference download changed/);
});

// ---- v0.5.1 data-level checks ----
import { KNOWN_ERRORS } from "../src/known-errors.ts";
import { SOURCES as ATTRIBUTION_SOURCES } from "../src/sources.ts";

test("Nave's nesting: no all-caps, label-only sub-heading is followed by a flat same-level sibling (the off-by-one is repaired for every topic)", async () => {
  const rows = await db.all<{ name: string; entries: string }>("SELECT name, entries FROM topics");
  const isCaps = (l?: string) => !!l && /\p{L}/u.test(l) && l === l.toUpperCase();
  const bad: string[] = [];
  let changed = 0;
  for (const r of rows) {
    const es = JSON.parse(r.entries) as { d: number; l?: string; r?: string[]; s?: string[] }[];
    es.forEach((e, i) => {
      const n = es[i + 1];
      if (i === 0 || !n || !isCaps(e.l) || e.r?.length || e.s?.length) return;
      const seeOnly = !n.l && !!n.s?.length && !n.r?.length; // 'LABEL. See OTHER': the See line is the label's own cross-reference, not a child
      if (n.d === e.d && !isCaps(n.l) && !seeOnly) bad.push(r.name + " > " + e.l);
      if (n.d === e.d + 1) changed++;
    });
  }
  assert.deepEqual(bad, [], "flat caps sub-headings remain");
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.equal(report.nave_subheadings_nested.subheadings, 41);
  assert.ok(changed >= 41, "nested sub-headings now have children: " + changed);
});

test("no TAGNT gloss still starts with a verse-number marker; 2 Cor 13:14's first word glosses as 'The'", async () => {
  const chapters = await db.all<{ chapter: number; words: string }>("SELECT chapter, words FROM orig_words WHERE chapter >= 40000");
  let leaks = 0, words = 0;
  for (const c of chapters) for (const ws of Object.values(JSON.parse(c.words) as Record<string, string[]>)) for (const w of ws) { words++; if (/^[\[{(]\d+[\]})]/.test(w.split("|")[3] ?? "")) leaks++; }
  assert.equal(leaks, 0);
  assert.ok(words > 140000);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.equal(report.verse_markers_stripped_from_glosses, 46);
  assert.equal(report.verse_location_markers_stripped_from_glosses.length, 5); // {8.1} John 7:53, {14.24-26} Rom 16:25-27, [13.1] Rev 13:1
  for (const c of chapters) for (const ws of Object.values(JSON.parse(c.words) as Record<string, string[]>)) for (const w of ws) assert.ok(!/^[\[{(]\d+\.\d+[\]})]/.test(w.split("|")[3] ?? ""), w);
});

test("subscriptions: exactly the 14 epistle colophons are flagged, each in the last verse of its book and each outside NA/SBL/WH/Treg", async () => {
  const chapters = await db.all<{ chapter: number; words: string }>("SELECT chapter, words FROM orig_words WHERE chapter >= 40000");
  const flagged = new Map<string, number>();
  for (const c of chapters) for (const [v, ws] of Object.entries(JSON.parse(c.words) as Record<string, string[]>)) {
    const n = ws.filter((w) => w.split("|")[7] === "S").length;
    if (n) { flagged.set(osisOf(c.chapter * 1000 + Number(v)), n); assert.ok(ws.filter((w) => w.split("|")[7] === "S").every((w) => !/\b(NA2[78]|SBL|WH|Treg|Tyn)\b/.test(w.split("|")[4] ?? "")), "critical-edition word flagged in " + v); }
  }
  assert.deepEqual([...flagged.keys()], ["Rom.16.27", "1Cor.16.24", "2Cor.13.14", "Gal.6.18", "Eph.6.24", "Phil.4.23", "Col.4.18", "1Thess.5.28", "2Thess.3.18", "1Tim.6.21", "2Tim.4.22", "Titus.3.15", "Phlm.1.25", "Heb.13.25"]);
});

test("TBESG crosswalk: 571 relations, 74 from extended numbers; every target resolves to a Strong's entry", async () => {
  const n = await db.all<{ n: number; x: number }>("SELECT count(*) AS n, sum(CAST(substr(from_id, 2) AS INTEGER) > 5624) AS x FROM strongs_xwalk");
  assert.equal(n[0].n, 571);
  assert.equal(n[0].x, 74);
  const orphans = await db.all<{ from_id: string; to_base: string }>("SELECT x.from_id, x.to_base FROM strongs_xwalk x LEFT JOIN strongs s ON s.id = x.to_base WHERE s.id IS NULL");
  assert.deepEqual(orphans, []);
});

test("known-error registry: every id is described in KNOWN-SOURCE-ERRORS.md", () => {
  const doc = readFileSync("KNOWN-SOURCE-ERRORS.md", "utf8");
  const all = Object.values(KNOWN_ERRORS as Record<string, { id: string }> | { id: string }[]) as { id: string }[];
  assert.ok(all.length >= 8);
  for (const k of all) assert.ok(doc.includes(k.id), "KNOWN-SOURCE-ERRORS.md does not mention " + k.id);
  assert.ok(doc.includes("probable_source_error") && doc.includes("source_data_defect") && doc.includes("reference_outside_scripture"));
});

test("OpenBible provenance: the version and sha256 in the attribution equal the locked source file", () => {
  const lock = readFileSync("scripts/sources.lock", "utf8").split("\n").find((l) => l.endsWith("openbible-xrefs/cross_references.txt"))!;
  const sha = lock.split(/\s+/)[0];
  const ob = (ATTRIBUTION_SOURCES as Record<string, { sha256?: string; version?: string }>).openbible;
  assert.equal(ob.sha256, sha);
  assert.match(ob.version ?? "", /snapshot 2026-12-07/);
});

test("Greek definitions longer than the default cut are never cut inside a parenthesis or bracket (cut at a word boundary)", async () => {
  const ids = await db.all<{ id: string }>("SELECT id FROM strongs WHERE id LIKE 'G%' AND id NOT GLOB 'G*[A-Z]' AND length(definition) > 1500 ORDER BY id");
  assert.ok(ids.length >= 50, "long definitions " + ids.length);
  for (const { id } of ids) {
    const r = await call("tools/call", { name: "strongs_lookup", arguments: { id } });
    const d = JSON.parse(r.result.content[0].text);
    if (d.definition == null) continue;
    const open = (s: string, a: string, b: string) => s.split(a).length - s.split(b).length;
    const text = String(d.definition).replace(/\s*…$/, "");
    if (d.definition_truncated || /…$/.test(d.definition)) { assert.equal(open(text, "(", ")"), 0, id + " cut inside ( )"); assert.equal(open(text, "[", "]"), 0, id + " cut inside [ ]"); }
  }
});

test("every tool's raw tools/list entry carries its annotations (what a client sees)", async () => {
  const r = await call("tools/list");
  const names = r.result.tools.map((t: { name: string }) => t.name);
  assert.deepEqual(names, ["get_passage", "search_text", "strongs_lookup", "strongs_occurrences", "tagged_text", "cross_references", "topic_lookup", "textual_variants", "confession_lookup", "dictionary_lookup", "commentary", "commentary_search", "commentary_works"].sort((a, b) => names.indexOf(a) - names.indexOf(b)));
  for (const t of r.result.tools) assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
});


// ---- v0.5.3: every TAGNT word, including the alternative readings in the "Meaning variants" column, is loaded with its edition mark ----
test("TAGNT: every word line and every meaning-variant word is stored, with counts per edition", async () => {
  const chapters = await db.all<{ chapter: number; words: string }>("SELECT chapter, words FROM orig_words WHERE chapter >= 40000");
  const stored: Record<string, number> = { both: 0, TR: 0, NA: 0, other: 0 };
  let storedN = 0;
  for (const c of chapters) for (const ws of Object.values(JSON.parse(c.words) as Record<string, string[]>)) for (const w of ws) { storedN++; stored[w.split("|")[4] || "both"]++; }
  const expected: Record<string, number> = { both: 0, TR: 0, NA: 0, other: 0 };
  let lines = 0, variants = 0;
  const cls = (tr: boolean, na: boolean) => (tr && na ? "both" : tr ? "TR" : na ? "NA" : "other");
  for (const f of ["TAGNT_Mat-Jhn.txt", "TAGNT_Act-Rev.txt"]) {
    for (const line of readFileSync("data/raw/" + f, "utf8").split(/\r?\n/)) {
      const c = line.split("\t");
      const m = c[0].match(/#\d+[a-z]?=(\S+)$/);
      if (!m) continue;
      lines++;
      const outside = m[1].replace(/\([^)]*\)/g, "").toUpperCase();
      expected[cls(outside.includes("K"), outside.includes("N"))]++;
      for (const p of (c[6] ?? "").split("\u00a6")) {
        const v = p.trim();
        if (!v) continue;
        const vm = v.match(/^(.*?)\s+\(([A-Za-z])=([^)]*)\)\s+(.*?)\s+-\s+(.*?)\s+in:\s+(.*)$/);
        assert.ok(vm, "unparsed variant " + c[0] + " " + v);
        const eds = vm![6].split("+").map((e) => e.trim().replace(/[\u00bb\u00ab]\d+$/, ""));
        const surfs = vm![1].trim().split(/\s+/), tags = vm![5].split(" + ").filter((t) => t.trim());
        const n = surfs.length > 1 && surfs.length === tags.length ? surfs.length : 1;
        variants += n;
        expected[cls(eds.includes("TR") || eds.includes("KJV"), eds.some((e) => /^NA2[678]$/.test(e)))] += n;
      }
    }
  }
  assert.equal(lines, 142095);
  assert.equal(variants, 3984);
  assert.equal(storedN, lines + variants, "stored Greek words " + storedN + " vs raw " + (lines + variants));
  assert.deepEqual(stored, expected, "per-edition counts stored " + JSON.stringify(stored) + " vs raw " + JSON.stringify(expected));
});

test("v0.5.4 Nave's round trip: every stored reference matches an independent parse of the raw CCEL text, apart from documented exceptions", async () => {
  const { parseSourceRefs, CCEL_SEMICOLON_EXCEPTIONS } = await import("./nave-roundtrip.ts");
  const { refs, unhandled, exceptionsUsed } = parseSourceRefs(readFileSync("data/raw/nave_bible.xml", "utf8"));
  assert.deepEqual(unhandled, [], "source references the independent parser could not read");
  const listed = Object.keys(CCEL_SEMICOLON_EXCEPTIONS);
  assert.equal(listed.length, 22);
  assert.deepEqual([...exceptionsUsed].sort(), [...listed].sort(), "every documented CCEL punctuation exception is present in the source");
  const rows = await db.all<{ name: string; entries: string }>("SELECT name, entries FROM topics");
  let stored = 0, source = 0;
  for (const m of refs.values()) for (const n of m.values()) source += n;
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    seen.add(row.name);
    const c = new Map<string, number>();
    for (const e of JSON.parse(row.entries) as { r?: string[] }[]) for (const r of e.r ?? []) { c.set(r, (c.get(r) ?? 0) + 1); stored++; }
    const s = refs.get(row.name) ?? new Map<string, number>();
    for (const k of new Set([...c.keys(), ...s.keys()])) if ((c.get(k) ?? 0) !== (s.get(k) ?? 0)) problems.push(row.name + " " + k + " db=" + (c.get(k) ?? 0) + " source=" + (s.get(k) ?? 0));
  }
  for (const n of refs.keys()) if (!seen.has(n)) problems.push("topic only in source: " + n);
  assert.deepEqual(problems, []);
  assert.equal(stored, 78416);
  assert.equal(source, stored);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.equal(report.nave_ccel_semicolon_defects_repaired.applied, 22);
});

// ---- v0.6.0 data-level checks ----
test("v0.6.0 sources are pinned in sources.lock and attributed: SBLGNT (CC BY 4.0), Westminster (PD + Unlicense), Thayer (PD + CC0)", () => {
  const lock = readFileSync("scripts/sources.lock", "utf8").trim().split(/\n/).map((l) => l.split(/\s+/)[1]);
  for (const f of ["sblgnt/text/Rom.txt", "sblgnt/app/Rom.txt", "sblgnt/app/Rev.txt", "sblgnt/LICENSE", "creeds/westminster_confession_of_faith.json", "creeds/westminster_larger_catechism.json", "creeds/westminster_shorter_catechism.json", "creeds/README.md", "thayer/book/01-G1-G224.md", "thayer/book/27-G5525-G5624.md", "thayer/LICENSE", "thayer/NOTICE"]) assert.ok(lock.includes(f), f + " is pinned");
  assert.equal(lock.filter((f) => f.startsWith("sblgnt/app/")).length, 27);
  const fetch = readFileSync("scripts/fetch-data.sh", "utf8");
  for (const c of ["SBLGNT_COMMIT", "CREEDS_COMMIT", "THAYER_COMMIT"]) assert.match(fetch, new RegExp(c + "=[0-9a-f]{40}"));
  const S = ATTRIBUTION_SOURCES as Record<string, { license: string }>;
  assert.equal(S.sblgnt.license, "CC BY 4.0");
  assert.match(S.westminster.license, /Public Domain/);
  assert.match(S.thayer.license, /CC0/);
  for (const s of Object.values(S)) assert.ok(!/SA|NC|ND/.test(s.license.replace(/Public Domain|dedicated/g, "")), "no share-alike/NC/ND license: " + s.license);
  assert.match(readFileSync("data/raw/sblgnt/LICENSE", "utf8"), /Attribution 4\.0 International/);
  assert.match(readFileSync("data/raw/thayer/LICENSE", "utf8"), /CC0 1\.0 Universal/);
});

test("SBLGNT: every verse loaded and keyed to a KJV verse; all 6,934 apparatus entries kept, each with its ']' separator", async () => {
  const n = (await db.all<{ n: number }>("SELECT count(*) AS n FROM sblgnt"))[0].n;
  assert.equal(n, 7939);
  const rows = await db.all<{ app: string }>("SELECT app FROM sblgnt WHERE app IS NOT NULL");
  const entries = rows.flatMap((r) => JSON.parse(r.app) as { t: string }[]);
  assert.equal(entries.length, 6934);
  assert.ok(entries.every((e) => e.t.includes("]") && !e.t.includes("\u00a0")));
  const orphan = await db.all<{ vid: number }>("SELECT vid FROM sblgnt WHERE vid NOT IN (SELECT vid FROM text_kjv)");
  assert.equal(orphan.length, 0, "every SBLGNT verse maps to a KJV verse id");
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.deepEqual(report.sblgnt.renumbered_to_kjv, ["2Cor.13.13 -> 2Cor.13.14", "Phil.1.16 -> Phil.1.17", "Phil.1.17 -> Phil.1.16", "3John.1.15 -> 3John.1.14", "Rev.12.18 -> Rev.13.1"]);
});

test("Westminster: 172 WCF sections, 196 WLC and 107 WSC questions; every proof reference parses to KJV verses", async () => {
  const c = await db.all<{ doc: string; n: number }>("SELECT doc, count(*) AS n FROM confession GROUP BY doc ORDER BY doc");
  assert.deepEqual(c.map((x) => x.doc + ":" + x.n), ["wcf:172", "wlc:196", "wsc:107"]);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8"));
  assert.deepEqual(report.westminster.unparsed_or_outside_kjv, []);
  assert.ok(report.westminster.proof_references > 4000);
  const bad = await db.all<{ n: number }>("SELECT count(*) AS n FROM confession_verse WHERE vstart > vend OR vstart NOT IN (SELECT vid FROM text_kjv) OR vend NOT IN (SELECT vid FROM text_kjv)");
  assert.equal(bad[0].n, 0);
});

test("Thayer: all 5,521 entries stored on their Strong's rows, verbatim text with headword", async () => {
  const rows = await db.all<{ id: string; thayer: string }>("SELECT id, thayer FROM strongs WHERE thayer IS NOT NULL");
  assert.equal(rows.length, 5521);
  assert.ok(rows.every((r) => r.id === r.id.replace(/[A-Z]$/, "") || /^G\d+$/.test(r.id)));
  const g = rows.find((r) => r.id === "G4309")!;
  const [head, text] = JSON.parse(g.thayer);
  assert.ok(head.normalize("NFC").startsWith("προορίζω".normalize("NFC")) && text.includes("Rom 8:29 f"), head);
});

// ---- v0.6.1 data-level checks: Easton and ISBE ----
test("v0.6.1 sources are pinned in sources.lock and attributed: Easton and ISBE (Public Domain, CrossWire SWORD modules)", () => {
  const lock = readFileSync("scripts/sources.lock", "utf8").trim().split(/\n/).map((l) => l.split(/\s+/)[1]);
  for (const f of ["sword/Easton.zip", "sword/ISBE.zip", "sword/Easton/modules/lexdict/zld/easton/easton.dat", "sword/Easton/modules/lexdict/zld/easton/easton.zdx", "sword/Easton/modules/lexdict/zld/easton/easton.zdt", "sword/ISBE/modules/lexdict/zld/isbe/isbe.dat", "sword/ISBE/modules/lexdict/zld/isbe/isbe.zdx", "sword/ISBE/modules/lexdict/zld/isbe/isbe.zdt"]) assert.ok(lock.includes(f), f + " is pinned");
  assert.equal(lock.filter((f) => f.startsWith("sword/")).length, 34); // + Scofield, JFB, MHC (v0.7.0)
  const S = ATTRIBUTION_SOURCES as Record<string, { license: string; url: string; attribution: string; version?: string }>;
  for (const k of ["easton", "isbe"]) { assert.equal(S[k].license, "Public Domain"); assert.match(S[k].url, /^https:\/\/www\.crosswire\.org\//); assert.match(S[k].attribution, /Public Domain|public domain/); }
  assert.match(readFileSync("data/raw/sword/Easton/mods.d/easton.conf", "utf8"), /DistributionLicense=Public Domain/);
  assert.match(readFileSync("data/raw/sword/ISBE/mods.d/isbe.conf", "utf8"), /DistributionLicense=Public Domain/);
});

test("dictionaries: 3,963 Easton and 9,349 ISBE articles (31 empty ISBE entries skipped), every one with text, a headword and a character count", async () => {
  const c = Object.fromEntries((await db.all<{ dict: string; n: number }>("SELECT dict, count(*) AS n FROM dictionary GROUP BY dict")).map((r) => [r.dict, r.n]));
  assert.deepEqual(c, { easton: 3963, isbe: 9349 });
  const bad = await db.all<{ n: number }>("SELECT count(*) AS n FROM dictionary WHERE text = '' OR head = '' OR chars != length(text) OR norm = ''");
  assert.equal(bad[0].n, 0);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8")).dictionaries;
  assert.equal(report.isbe.empty, 31);
  assert.equal(report.easton.empty, 0);
  assert.equal((await db.all<{ n: number }>("SELECT count(*) AS n FROM dictionary_fts"))[0].n, 13312);
});

test("dictionaries: article text is the module's own text, only markup stripped (Easton Nethinim; ISBE SWADDLE; SWADDLING-BAND)", async () => {
  const { readZld } = await import("../scripts/sword-zld.ts");
  for (const [dict, path, head] of [["easton", "data/raw/sword/Easton/modules/lexdict/zld/easton/easton", "Nethinim"], ["isbe", "data/raw/sword/ISBE/modules/lexdict/zld/isbe/isbe", "SWADDLE; SWADDLING-BAND"]] as const) {
    const e = readZld(path).find((x) => x.xml.includes('n="' + head + '"'))!;
    const raw = [...e.xml.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
    const row = (await db.all<{ text: string }>("SELECT text FROM dictionary WHERE dict = ? AND head = ?", [dict, head]))[0];
    assert.equal(row.text.replace(/\s+/g, " "), raw.replace(/\s+/g, " "));
  }
});

test("dictionary_verse: triples are ordered, within their chapter, point at real articles and carry only KJV verses; whole-chapter citations are negative ids", async () => {
  const kjv = new Set((await db.all<{ vid: number }>("SELECT vid FROM text_kjv")).map((r) => r.vid));
  const ids = new Set((await db.all<{ id: number }>("SELECT id FROM dictionary")).map((r) => r.id));
  let triples = 0, whole = 0, maxPart = 0;
  for (const p of await db.all<{ chapter: number; part: number; data: string }>("SELECT chapter, part, data FROM dictionary_verse ORDER BY chapter, part")) {
    maxPart = Math.max(maxPart, p.data.length);
    const d = JSON.parse(p.data) as number[];
    assert.equal(d.length % 3, 0);
    for (let k = 0; k < d.length; k += 3) {
      triples++; if (d[k + 2] < 0) whole++;
      assert.ok(d[k] >= 1 && d[k] <= d[k + 1], "start <= end");
      assert.ok(kjv.has(p.chapter * 1000 + d[k]) && kjv.has(p.chapter * 1000 + d[k + 1]), "KJV verses " + p.chapter + ":" + d[k]);
      assert.ok(ids.has(Math.abs(d[k + 2])), "article exists");
    }
  }
  assert.ok(triples > 80000 && whole > 300 && maxPart < 70000, triples + " triples, " + whole + " whole-chapter, max part " + maxPart);
  const report = JSON.parse(readFileSync("data/build-report.json", "utf8")).dictionaries;
  assert.equal(report.easton.refs_indexed + report.isbe.refs_indexed >= 92000, true);
});

test("the longest dictionary article is under 400,000 characters (the exporter completes rows over a D1 statement's 100 KB by UPDATE chunks)", async () => {
  const r = await db.all<{ m: number }>("SELECT max(chars) AS m FROM dictionary");
  assert.ok(r[0].m > 90000 && r[0].m < 400000, String(r[0].m)); // oversize rows are completed by UPDATE chunks (verified by verify-d1-sql)
});

test("v0.7.0 sources: JFB, MHC and Scofield are attributed to their CrossWire modules; Barnes and Clarke to HelloAO", async () => {
  const d = (await call("tools/call", { name: "commentary_works", arguments: {} })).result;
  const at = Object.fromEntries(JSON.parse(d.content[0].text).attribution.map((a: any) => [a.id, a]));
  for (const [id, mod] of [["jfb", "JFB"], ["mhc", "MHC"], ["scofield", "Scofield"]]) {
    assert.equal(at[id].url, "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=" + mod);
    assert.match(at[id].version, new RegExp("^CrossWire " + mod + " "));
    assert.doesNotMatch(at[id].attribution + at[id].credit, /HelloAO|PDM 1\.0|repaired|Song of Solomon for this work/);
  }
  for (const id of ["barnes", "clarke"]) assert.match(at[id].url, /helloao/);
});
