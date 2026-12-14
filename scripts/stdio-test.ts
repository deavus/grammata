// Test the stdio launcher: initialize, tools/list, one call per tool. Verifies stdout carries only JSON-RPC.
// Usage: tsx scripts/stdio-test.ts [launcher]   (default /workspace/ben/bible-study-launch.sh)
import { spawn } from "node:child_process";

const launcher = process.argv[2] ?? "/workspace/ben/bible-study-launch.sh";
const child = spawn(launcher, [], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] }); // run from an unrelated cwd
let out = "";
let err = "";
child.stdout.on("data", (d) => (out += d));
child.stderr.on("data", (d) => (err += d));

const msgs = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "stdio-test", version: "0" } } },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
  { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_passage", arguments: { reference: "2 Corinthians 13:14", translations: ["kjv", "web", "bsb"] } } },
  { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "search_text", arguments: { query: "Comforter", translation: "kjv" } } },
  { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "g04151" } } },
  { jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "strongs_occurrences", arguments: { id: "G3875" } } },
  { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "topic_lookup", arguments: { topic: "Holy Spirit", limit: 100 } } },
  { jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "get_passage", arguments: { reference: "Jhon 3:16" } } },
  { jsonrpc: "2.0", id: 9, method: "ping" },
  { jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "topic_lookup", arguments: { verse: "Acts 2:3", limit: 50 } } },
  { jsonrpc: "2.0", id: 11, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "G3875H" } } },
  { jsonrpc: "2.0", id: 12, method: "tools/call", params: { name: "get_passage", arguments: { reference: "2 Corinthians 13:14", versification: "greek" } } },
  { jsonrpc: "2.0", id: 13, method: "tools/call", params: { name: "cross_references", arguments: { reference: "2 Corinthians 13:14", limit: 5 } } },
  { jsonrpc: "2.0", id: 14, method: "tools/call", params: { name: "tagged_text", arguments: { reference: "John 3:8" } } },
  { jsonrpc: "2.0", id: 15, method: "tools/call", params: { name: "strongs_occurrences", arguments: { id: "G4151", morph: { case: "genitive" }, words: true, limit: 3, translation: "none" } } },
  { jsonrpc: "2.0", id: 16, method: "tools/call", params: { name: "strongs_occurrences", arguments: { id: "H7307", morph: { case: "genitive" } } } },
  { jsonrpc: "2.0", id: 17, method: "tools/call", params: { name: "cross_references", arguments: { reference: "Genesis 1:1", min_votes: -1000, order: "canonical", limit: 100 } } },
  { jsonrpc: "2.0", id: 18, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "H7307" } } },
  { jsonrpc: "2.0", id: 19, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "H0122a" } } },
  { jsonrpc: "2.0", id: 20, method: "tools/call", params: { name: "cross_references", arguments: { reference: "3 John 1:14", limit: 100 } } },
  { jsonrpc: "2.0", id: 21, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "G6063" } } },
  { jsonrpc: "2.0", id: 22, method: "tools/call", params: { name: "tagged_text", arguments: { reference: "Romans 8", compact: true } } },
  { jsonrpc: "2.0", id: 23, method: "tools/call", params: { name: "cross_references", arguments: { reference: "Psalm 51:3", versification: "hebrew", limit: 2 } } },
  { jsonrpc: "2.0", id: 24, method: "tools/call", params: { name: "topic_lookup", arguments: { search: "Holy Spirit" } } },
  { jsonrpc: "2.0", id: 25, method: "tools/call", params: { name: "search_text", arguments: { query: "NOT spirit", match: "fts5" } } },
  { jsonrpc: "2.0", id: 26, method: "tools/call", params: { name: "topic_lookup", arguments: { topic: "Holy Spirit", limit: 100 } } },
  { jsonrpc: "2.0", id: 27, method: "tools/call", params: { name: "strongs_occurrences", arguments: { id: "G3588", limit: 200 } } },
  { jsonrpc: "2.0", id: 28, method: "tools/call", params: { name: "get_passage", arguments: { reference: "2 Corinthians 13:14", original: "text" } } },
  { jsonrpc: "2.0", id: 29, method: "tools/call", params: { name: "topic_lookup", arguments: { search: "spirit", limit: 100 } } },
  { jsonrpc: "2.0", id: 30, method: "tools/call", params: { name: "get_passage", arguments: { reference: "Psalm 51:11" } } },
  { jsonrpc: "2.0", id: 31, method: "tools/call", params: { name: "topic_lookup", arguments: { topic: "Holy Spirit", limit: 20, cursor: "eyJvIjoyMH0" } } },
  { jsonrpc: "2.0", id: 32, method: "tools/call", params: { name: "strongs_occurrences", arguments: { id: "H7307", limit: 1, translation: "none" } } },
  { jsonrpc: "2.0", id: 33, method: "tools/call", params: { name: "tagged_text", arguments: { reference: "Genesis 1:1", compact: true } } },
  { jsonrpc: "2.0", id: 34, method: "tools/call", params: { name: "dictionary_lookup", arguments: { term: "Nethinim", dictionary: "easton" } } },
  { jsonrpc: "2.0", id: 35, method: "tools/call", params: { name: "dictionary_lookup", arguments: { verse: "Genesis 22:2", dictionary: "easton", limit: 3 } } },
  { jsonrpc: "2.0", id: 36, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "G4309" } } },
  { jsonrpc: "2.0", id: 37, method: "tools/call", params: { name: "strongs_lookup", arguments: { id: "G4309", thayer: true } } },
];
for (const m of msgs) child.stdin.write(JSON.stringify(m) + "\n");
child.stdin.end(); // EOF -> server exits after finishing pending requests
const code: number = await new Promise((res) => child.on("close", res));

let fail = 0;
const check = (name: string, ok: unknown, info = "") => { if (!ok) fail++; console.log((ok ? "PASS  " : "FAIL  ") + name + (info ? "\n      " + info : "")); };
const lines = out.split("\n").filter((l) => l.length);
const parsed: any[] = [];
let badJson = 0;
for (const l of lines) { try { parsed.push(JSON.parse(l)); } catch { badJson++; } }
check("process exited cleanly on stdin EOF", code === 0, "exit " + code);
check("stdout is only newline-delimited JSON-RPC (no stray output)", badJson === 0 && parsed.every((p) => p.jsonrpc === "2.0"), lines.length + " lines, " + badJson + " non-JSON");
const responses = parsed.filter((p) => p.id !== undefined), notes = parsed.filter((p) => p.id === undefined);
check("37 responses for 37 requests; the initialized notification gets none, and the server announces tools/list_changed exactly once", responses.length === 37 && notes.length === 1 && notes[0].method === "notifications/tools/list_changed", responses.map((p) => p.id).join(",") + " + " + notes.map((n) => n.method).join(","));
const byId = new Map(parsed.map((p) => [p.id, p]));
const payload = (id: number) => { const r = byId.get(id); return r?.result?.content ? { isError: !!r.result.isError, data: JSON.parse(r.result.content[0].text) } : null; };

check("initialize", byId.get(1)?.result?.protocolVersion === "2025-06-18", JSON.stringify(byId.get(1)?.result?.serverInfo));
check("initialize instructions include the skill URL", String(byId.get(1)?.result?.instructions ?? "").includes("https://github.com/deavus/grammata/blob/master/skills/grammata-bible-study/SKILL.md"), JSON.stringify(byId.get(1)?.result?.instructions));
const tools = byId.get(2)?.result?.tools ?? [];
check("tools/list: 13 tools, readOnlyHint true on all", tools.length === 13 && tools.every((t: any) => t.annotations?.readOnlyHint === true), tools.map((t: any) => t.name).join(", "));
// What a client receives, byte for byte: every tool has title, description, inputSchema and the full annotations object.
const rawList = lines.find((l) => { try { return JSON.parse(l).id === 2; } catch { return false; } }) ?? "";
check("raw tools/list bytes carry annotations on all 10 tools (readOnlyHint, idempotentHint true; destructiveHint, openWorldHint false; title)",
  tools.length === 13 && tools.every((t: any) => t.title && t.description && t.inputSchema?.type === "object" && t.annotations.title === t.title && t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false && t.annotations.idempotentHint === true && t.annotations.openWorldHint === false && Object.keys(t.annotations).length === 5) && (rawList.match(/"readOnlyHint":true/g) ?? []).length === 13,
  "first tool as sent: " + JSON.stringify(tools[0]?.annotations));
const gp = payload(3);
check("get_passage 2 Cor 13:14 (KJV/WEB/BSB)", gp && !gp.isError && gp.data.verses[0].id === "2Cor.13.14" && ["kjv", "web", "bsb"].every((k) => /grace/i.test(gp.data.verses[0][k])), gp?.data.verses[0].kjv);
const st = payload(4);
check("search_text 'Comforter' KJV", st && st.data.total === 7, "total " + st?.data.total);
const sl = payload(5);
check("strongs_lookup g04151", sl && sl.data.id === "G4151" && sl.data.transliteration === "pneuma", sl?.data.lemma + " / " + sl?.data.transliteration);
const so = payload(6);
check("strongs_occurrences G3875 = 5", so && so.data.total_verses === 5, so?.data.occurrences.map((o: any) => o.id).join(", "));
const tl = payload(7);
check("topic_lookup 'Holy Spirit'", tl && !tl.isError && tl.data.topic === "HOLY SPIRIT", tl?.data.total_entries + " entries, " + tl?.data.total_refs + " refs; attribution: " + tl?.data.attribution?.[0]?.credit);
const er = payload(8);
check("error case 'Jhon 3:16' -> UNKNOWN_BOOK with suggestions", er && er.isError && er.data.error.code === "UNKNOWN_BOOK", JSON.stringify(er?.data.error));
check("ping", JSON.stringify(byId.get(9)?.result) === "{}");
const tv = payload(10);
check("topic_lookup verse 'Acts 2:3' finds HOLY SPIRIT through the range Acts.2.2-4", tv && tv.data.topics.some((t: any) => t.topic === "HOLY SPIRIT" && t.matches.some((m: any) => m.ref === "Acts.2.2-4")), tv?.data.total_matches + " matches");
const us = payload(11);
check("strongs_lookup G3875H -> UNKNOWN_SENSE", us && us.isError && us.data.error.code === "UNKNOWN_SENSE", us?.data.error.message);
const gv = payload(12);
check("get_passage greek 2 Cor 13:14 -> VERSE_OUT_OF_RANGE with English hint", gv && gv.isError && gv.data.error.code === "VERSE_OUT_OF_RANGE" && /13:13/.test(gv.data.error.suggestions.join(" ")), gv?.data.error.suggestions?.[0]);
const cr = payload(13);
check("cross_references 2 Cor 13:14 over stdio: ids + votes, OpenBible attribution", cr && !cr.isError && cr.data.total === 33 && cr.data.refs[0].to === "Eph.2.22" && cr.data.refs[0].votes === 21 && cr.data.attribution.some((a: any) => a.id === "openbible"), cr?.data.refs.map((r: any) => r.to + "(" + r.votes + ")").join(", "));
const tt = payload(14);
const last = tt?.data.verses[0].words[25];
check("tagged_text John 3:8 over stdio: G4151H N-GSN 'Noun Genitive Singular Neuter'", tt && !tt.isError && last.strongs === "G4151H" && last.morph === "N-GSN" && last.parse === "Noun Genitive Singular Neuter", JSON.stringify(last));
const mo = payload(15);
check("strongs_occurrences G4151 genitive + words over stdio", mo && !mo.isError && mo.data.total_words === 110 && mo.data.occurrences[0].words[0].morph === "N-GSN" && mo.data.morph_legend["N-GSN"] === "Noun Genitive Singular Neuter", mo?.data.total_words + " genitive words");
const me = payload(16);
check("Hebrew + case -> INVALID_ARGUMENT naming the missing feature", me && me.isError && me.data.error.code === "INVALID_ARGUMENT" && /no "case" feature/.test(me.data.error.message), me?.data.error.message);
const xn = payload(17);
check("cross_references Gen 1:1 canonical with min_votes -1000 includes the negative entry", xn && xn.data.refs.some((r: any) => r.to === "Exod.31.18" && r.votes === -41), xn?.data.total + " refs");
const hl = payload(18);
check("strongs_lookup H7307 over stdio: Strong's 1890 and BDB as two labelled definitions", hl && !hl.isError && hl.data.definitions.strongs.source === "oshb_strongs" && hl.data.definitions.bdb.source === "oshb_bdb" && hl.data.definitions.bdb.senses.length === 9 && hl.data.attribution.some((a: any) => a.id === "oshb_bdb"), hl?.data.definitions.strongs.definition.slice(0, 50) + " | " + hl?.data.definitions.bdb.text);
const hx = payload(19);
check("strongs_lookup H0122a over stdio: exact BDB key 122a", hx && !hx.isError && hx.data.id === "H122A" && hx.data.definitions.bdb.bdb_key === "122a" && hx.data.definitions.bdb.match === "exact", hx?.data.definitions.bdb.text);
const j3 = payload(20);
check("cross_references 3 John 1:14 over stdio: OpenBible's 3 John 1:15 rows are remapped and marked", j3 && !j3.isError && j3.data.refs.some((r: any) => r.to === "John.10.3" && r.remapped_from?.from === "3John.1.15"), JSON.stringify(j3?.data.refs.find((r: any) => r.remapped_from)));
const g6 = payload(21);
check("strongs_lookup G6063 over stdio: crosswalk to G1492H and the extended-number note", g6 && !g6.isError && g6.data.crosswalk.relations[0].id === "G1492H" && g6.data.notes.some((n: string) => /extended/.test(n)), g6?.data.crosswalk?.relations[0].relation);
const tc = payload(22);
check("tagged_text Romans 8 compact over stdio: array words, legend, 24+ verses in the page, whole response <= 32,768 bytes", tc && !tc.isError && Array.isArray(tc.data.verses[0].words[0]) && tc.data.returned >= 24 && Buffer.byteLength(byId.get(22).result.content[0].text) <= 32768, tc?.data.returned + " verses, " + Buffer.byteLength(byId.get(22).result.content[0].text) + " bytes");
const hv = payload(23);
check("cross_references Psalm 51:3 versification hebrew -> Ps.51.1", hv && !hv.isError && hv.data.from === "Ps.51.1" && hv.data.input_versification === "hebrew", hv?.data.from);
const ts = payload(24);
check("topic_lookup search: heading_matches (HOLY SPIRIT first) and label_matches split", ts && !ts.isError && ts.data.heading_matches[0].topic === "HOLY SPIRIT" && ts.data.label_matches.length > 0, ts?.data.total_heading_matches + " heading / " + ts?.data.total_label_matches + " label");
const fe = payload(25);
check("FTS5 'NOT spirit' -> INVALID_QUERY with an error-specific hint", fe && fe.isError && fe.data.error.code === "INVALID_QUERY" && /NOT/.test(fe.data.error.message) && !fe.data.error.suggestions.some((s: string) => /NEAR\(spirit truth/.test(s)), fe?.data.error.suggestions?.[0]);
const lk = payload(26);
const sinN = JSON.stringify(lk?.data.entries ?? []);
check("Luke.2.10 under SIN AGAINST is flagged with source_flags pointing at KNOWN-SOURCE-ERRORS.md", lk && /Luke\.2\.10/.test(sinN) && lk.data.source_flags?.[0]?.id === "naves-holy-spirit-sin-against-luke-2-10" && lk.data.source_flags[0].see === "KNOWN-SOURCE-ERRORS.md#naves-holy-spirit-sin-against-luke-2-10", lk?.data.source_flags?.[0]?.kind);
const big = byId.get(27)?.result?.content?.[0]?.text ?? "";
check("strongs_occurrences G3588 limit 200 over stdio is shortened to fit 32,768 bytes, with a cursor", big && Buffer.byteLength(big) <= 32768 && JSON.parse(big).next_cursor && JSON.parse(big).returned < 200, Buffer.byteLength(big) + " bytes, returned " + JSON.parse(big).returned);
const am = payload(28);
check("2 Cor 13:14 over stdio: closing amen is {TR: amen}, subscription starts at pros", am && /\{TR: ἀμήν\} \{subscription: πρός/.test(am.data.verses[0].original), am?.data.verses[0].original?.slice(-120));
const sp = payload(29);
check("topic_lookup search 'spirit' over stdio: totals equal the listed heading/label matches", sp && sp.data.total_heading_matches === sp.data.heading_matches.length && sp.data.total_label_matches === sp.data.label_matches.length, sp?.data.total_heading_matches + "/" + sp?.data.heading_matches.length + " heading, " + sp?.data.total_label_matches + "/" + sp?.data.label_matches.length + " label");
const ps = payload(30);
check("Psalm 51:11 over stdio: superscription offset note", ps && ps.data.verses[0].alt_numbering.hebrew === "Ps.51.13" && ps.data.notes.some((n: string) => /superscription offset/.test(n)), ps?.data.verses[0].alt_numbering?.hebrew);
const p2 = payload(31);
check("topic_lookup Holy Spirit page 2 over stdio keeps notes and attribution", p2 && p2.data.notes?.some((n: string) => /editorial classification/.test(n)) && p2.data.attribution?.length > 0, (p2?.data.notes?.length ?? 0) + " notes");
const hh = payload(32);
check("H7307 hint over stdio suggests a Hebrew feature, not case", hh && hh.data.notes.some((n: string) => /morph: \{"(stem|state|form)"/.test(n)) && !hh.data.notes.some((n: string) => /"case"/.test(n)), hh?.data.notes?.find((n: string) => /Add words/.test(n)));
const cg = payload(33);
check("compact Genesis 1:1 over stdio: multi-part word morph slot is the joined codes", cg && cg.data.verses[0].words[0][4] === "HR/HNcfsa", cg?.data.verses[0].words[0]?.[4]);
{
  const d1 = payload(34), d2 = payload(35), t0 = payload(36), t1 = payload(37);
  check("dictionary_lookup term over stdio: Easton's Nethinim, verbatim, with attribution", d1 && !d1.isError && d1.data.articles[0].text.startsWith("The name given to the hereditary temple servants") && d1.data.attribution[0].id === "easton" && d1.data.attribution[0].license === "Public Domain", JSON.stringify(d1?.data).slice(0, 120));
  check("dictionary_lookup verse over stdio: Genesis 22:2 lists Easton articles", d2 && !d2.isError && d2.data.total >= 3 && d2.data.returned === 3 && d2.data.results.every((r: any) => r.dictionary === "easton"), d2?.data.total + " articles");
  check("strongs_lookup G4309 over stdio: Thayer only with thayer: true (hint otherwise)", t0 && t1 && !t0.data.thayer && t0.data.thayer_hint?.available === true && t1.data.thayer?.source === "thayer" && !t1.data.thayer_hint, JSON.stringify(t0?.data.thayer_hint)?.slice(0, 100));
}
console.log("stderr (logs): " + err.trim().split("\n").join(" | "));
console.log("\n" + (40 - fail) + "/40 passed");
process.exit(fail ? 1 : 0);

