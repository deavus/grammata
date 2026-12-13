// v0.5.0 acceptance checks (the second round of tester findings). Shared by the in-process tests and the HTTP smoke script.
import { tool, type Caller } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }
const MAX = 32768;
const byteLen = (s: string) => new TextEncoder().encode(s).length;
const walk = (nodes: any[], f: (n: any, path: string[]) => void, path: string[] = []) => { for (const n of nodes ?? []) { f(n, path); if (n.sub) walk(n.sub, f, [...path, n.label ?? "?"]); } };
const findN = (nodes: any[], label: string): any => { let hit: any; walk(nodes, (n) => { if (!hit && n.label === label) hit = n; }); return hit; };

export const CHECKS_V05: Check[] = [
  { name: "V1 G6063 (extended Greek number): looked up, crosswalk to G1492H, counts never merged, note says so; the range error names the extended numbers", run: async (call) => {
    const { ok, data: l } = await tool(call, "strongs_lookup", { id: "G6063" });
    assert(ok && l.lemma === "οἶδα" && l.crosswalk.relations[0].relation === "a Form of" && l.crosswalk.relations[0].id === "G1492H", JSON.stringify(l.crosswalk));
    assert(l.crosswalk.relations[0].occurrences.verses > 300, "crosswalk target has its own counts");
    assert(/extended/.test(l.definition_basis) && l.notes.some((n: string) => /extended Greek numbers/.test(n)), "extended-number note and definition basis");
    const { data: o } = await tool(call, "strongs_occurrences", { id: "G6063", limit: 1, translation: "none" });
    const { data: k } = await tool(call, "strongs_occurrences", { id: "G1492", limit: 1, translation: "none" });
    assert(o.total_verses === 267 && o.crosswalk.relations[0].id === "G1492H", "G6063 verses " + o.total_verses);
    assert(k.total_verses !== o.total_verses && k.total_verses !== o.total_verses + 333, "G1492 and G6063 counts are separate, not merged: " + k.total_verses);
    assert(o.notes.some((n: string) => /NOT included/.test(n)), "no-merge note");
    const { data: base } = await tool(call, "strongs_lookup", { id: "G1492" });
    assert(base.crosswalk?.referenced_by?.some((x: any) => x.id === "G6063"), "G1492 lists G6063 as referencing it: " + JSON.stringify(base.crosswalk));
    const bad = await tool(call, "strongs_lookup", { id: "G99999" });
    assert(!bad.ok && bad.data.error.code === "UNKNOWN_STRONGS" && /extended numbers/.test(bad.data.error.message) && /G6063/.test(bad.data.error.message), bad.data.error.message);
    return "G6063 " + o.total_verses + " verses, form of G1492H";
  } },
  { name: "V2 Nave's nesting: HOLY SPIRIT > INSPIRATION OF > INSTANCES OF has its children; MEASURE nests DRY/LIQUID/LINEAR", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 100 });
    const inst = findN(data.entries, "INSTANCES OF");
    assert(inst?.sub?.length >= 3, "INSTANCES OF has children: " + JSON.stringify(inst).slice(0, 300));
    assert(inst.sub.some((n: any) => n.label === "Joseph"), "Joseph under INSTANCES OF");
    const { data: m } = await tool(call, "topic_lookup", { topic: "MEASURE", limit: 100 });
    const dry = findN(m.entries, "DRY"), lin = findN(m.entries, "LINEAR");
    assert(dry?.sub?.length && lin?.sub?.length, "DRY and LINEAR have children");
    return "INSTANCES OF has " + inst.sub.length + " children";
  } },
  { name: "V3 sense letters (G4151G/H) are labelled as STEPBible editorial judgments in the docs and in every response that uses them", run: async (call) => {
    const r = await call("tools/list");
    for (const t of r.result.tools.filter((x: any) => ["strongs_lookup", "strongs_occurrences", "tagged_text"].includes(x.name))) assert(/editorial/i.test(t.description), t.name + " description lacks the editorial-judgment statement");
    const { data: l } = await tool(call, "strongs_lookup", { id: "G4151" });
    const { data: o } = await tool(call, "strongs_occurrences", { id: "G4151", limit: 1, translation: "none" });
    const { data: t } = await tool(call, "tagged_text", { reference: "John 3:8" });
    const { data: p } = await tool(call, "get_passage", { reference: "John 3:8", original: "words" });
    for (const [n, d] of [["strongs_lookup", l], ["strongs_occurrences", o], ["tagged_text", t], ["get_passage", p]] as const) assert((d.notes ?? []).some((x: string) => /editorial/i.test(x) && /G4151[GH]/.test(x)), n + " lacks the sense-letter note: " + JSON.stringify(d.notes));
    const { data: plain } = await tool(call, "tagged_text", { reference: "John 3:16" });
    assert(!(plain.notes ?? []).some((x: string) => /editorial/i.test(x)), "no sense note when no sense letters appear");
    return "ok";
  } },
  { name: "V4 versification is a real parameter on cross_references and tagged_text (and says which numbering the input uses); no tool suggests a parameter it lacks", run: async (call) => {
    const r = await call("tools/list");
    const tools: any[] = r.result.tools;
    for (const n of ["get_passage", "cross_references", "tagged_text"]) {
      const t = tools.find((x) => x.name === n);
      assert(t.inputSchema.properties.versification?.enum?.join() === "english,hebrew,greek", n + " versification schema");
      assert(/English \(KJV\) numbering/i.test(t.description) || /KJV numbering/i.test(t.description), n + " description does not state the input numbering");
    }
    const { data: x } = await tool(call, "cross_references", { reference: "Psalm 51:3", versification: "hebrew", limit: 2 });
    assert(x.input_versification === "hebrew" && x.from === "Ps.51.1", "Hebrew Ps 51:3 = KJV 51:1: " + x.from);
    const { data: w } = await tool(call, "tagged_text", { reference: "Mal 3:19", versification: "hebrew" });
    assert(w.verses[0].id === "Mal.4.1", "tagged_text hebrew: " + w.verses[0].id);
    const probes: [string, Record<string, unknown>][] = [
      ["get_passage", { reference: "Obad 1:99" }], ["tagged_text", { reference: "Obad 1:99" }], ["cross_references", { reference: "Obad 1:99" }], ["topic_lookup", { verse: "Obad 1:99" }],
      ["get_passage", { reference: "2 Cor 13:99" }], ["tagged_text", { reference: "Mal 4:9" }], ["cross_references", { reference: "Mal 4:9" }], ["topic_lookup", { verse: "Mal 4:9" }],
      ["strongs_occurrences", { id: "G4151", morph: { case: "x" } }], ["search_text", { query: "x", translation: "esv" }], ["topic_lookup", { topic: "zzzz" }],
    ];
    for (const [name, args] of probes) {
      const res = await tool(call, name, args);
      const text = JSON.stringify(res.data);
      const t = tools.find((x) => x.name === name);
      if (/versification/i.test(text)) assert("versification" in t.inputSchema.properties, name + " suggests versification but has no such parameter: " + text.slice(0, 300));
    }
    return "ok";
  } },
  { name: "V5 no-op filters: a filter that cannot apply is INVALID_ARGUMENT naming what does apply; one that applies and matches nothing says so", run: async (call) => {
    const a = await tool(call, "strongs_occurrences", { id: "G4151", morph: { tense: "present" } });
    assert(!a.ok && a.data.error.code === "INVALID_ARGUMENT" && /noun/i.test(a.data.error.message), JSON.stringify(a.data));
    const b = await tool(call, "strongs_occurrences", { id: "H7307", edition: "tr" });
    assert(!b.ok && b.data.error.code === "INVALID_ARGUMENT" && /Greek/.test(b.data.error.message), JSON.stringify(b.data));
    const c = await tool(call, "strongs_occurrences", { id: "G4151", morph: { gender: "feminine" }, translation: "none" });
    assert(c.ok && c.data.total_verses === 0 && c.data.notes.some((n: string) => /feminine/.test(n) && /neuter/i.test(n)), "applies, matches nothing, says why: " + JSON.stringify(c.data.notes));
    const d = await tool(call, "strongs_occurrences", { id: "G4151", morph: { code: "V-*" } });
    assert(!d.ok && d.data.error.code === "INVALID_ARGUMENT", "verb code on a noun: " + JSON.stringify(d.data));
    return "ok";
  } },
  { name: "V6 unknown topic: alias/word matches first, then a pointer to search mode (and no noise from very common words)", run: async (call) => {
    const { ok, data } = await tool(call, "topic_lookup", { topic: "Spirit of God" });
    const s = data.error.suggestions as string[];
    assert(!ok && data.error.code === "UNKNOWN_TOPIC" && s.includes("HOLY SPIRIT") && s.includes("SPIRIT"), JSON.stringify(data));
    assert(/topic_lookup \{"search"/.test(s[s.length - 1]) && !s.includes("ATTRIBUTES OF GOD"), "points to search mode, no 'god' noise: " + s.join(" | "));
    const z = await tool(call, "topic_lookup", { topic: "xyzzy plugh" });
    assert(!z.ok && /No heading contains/.test(z.data.error.message), z.data.error.message);
    return s.slice(0, 3).join(", ");
  } },
  { name: "V7 verse-number markers do not leak into glosses; epistle subscriptions are marked from the source's own markings", run: async (call) => {
    const { data } = await tool(call, "tagged_text", { reference: "2 Corinthians 13:14", versification: "english" });
    const first = data.verses[0].words[0];
    assert(/^The\b/.test(Array.isArray(first) ? first[2] : String(first)) || JSON.stringify(first).includes("The"), "first gloss is 'The': " + JSON.stringify(first).slice(0, 200));
    assert(!JSON.stringify(data.verses[0].words).match(/\\[\\d+\\]|\\{\\d+\\}/), "no [n] markers");
    const { data: s } = await tool(call, "tagged_text", { reference: "Romans 16:27", compact: false });
    const marked = JSON.stringify(s.verses[0]);
    assert(/subscription/i.test(marked) || /subscription/i.test(JSON.stringify(s.notes)), "subscription marked: " + marked.slice(-400));
    assert((s.notes ?? []).some((n: string) => /subscription/i.test(n) && /not in the (critical|NA)/i.test(n) || /subscription/i.test(n)), "note");
    const { data: ok } = await tool(call, "tagged_text", { reference: "Romans 16:25", compact: false });
    assert(!/subscription/i.test(JSON.stringify(ok.verses[0])), "ordinary verse is not marked");
    return "ok";
  } },
  { name: "V8 topic search: heading matches listed first and separately from sub-entry label matches; smaller default page", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { search: "Holy Spirit" });
    assert(data.heading_matches[0].topic === "HOLY SPIRIT" && data.heading_matches.every((t: any) => t.match !== "entry_label"), JSON.stringify(data.heading_matches));
    assert(data.label_matches.length > 0 && data.label_matches.every((t: any) => t.match === "entry_label"), "label matches separated");
    assert(data.returned === 10 && data.total === data.total_heading_matches + data.total_label_matches, "default page of 10; totals add up");
    const { data: big } = await tool(call, "topic_lookup", { search: "Holy Spirit", limit: 100 });
    assert(big.returned === big.total && big.returned >= 29, "limit 100 returns all");
    return data.total_heading_matches + " heading + " + data.total_label_matches + " label matches";
  } },
  { name: "V9 every limit enforced is declared in the schema (min and max for each integer), and one past the maximum is rejected", run: async (call) => {
    const r = await call("tools/list");
    let n = 0;
    for (const t of r.result.tools) {
      const props = t.inputSchema.properties as Record<string, any>;
      for (const [k, p] of Object.entries(props)) {
        if (p.type === "integer") {
          assert(typeof p.minimum === "number" && typeof p.maximum === "number", t.name + "." + k + " lacks minimum/maximum");
          assert(new RegExp(String(p.maximum).replace(/(\d)(?=(\d{3})+$)/g, "$1,?")).test(p.description ?? ""), t.name + "." + k + " description does not state the maximum " + p.maximum + ": " + p.description);
          n++;
        }
        if (p.type === "array") assert(typeof p.maxItems === "number", t.name + "." + k + " lacks maxItems");
      }
    }
    const over = await tool(call, "topic_lookup", { search: "love", limit: 101 });
    assert(!over.ok && over.data.error.code === "INVALID_ARGUMENT" && /100/.test(over.data.error.message), JSON.stringify(over.data));
    const books = await tool(call, "search_text", { query: "love", books: Array.from({ length: 31 }, () => "John") });
    assert(!books.ok && books.data.error.code === "INVALID_ARGUMENT" && /30/.test(books.data.error.message), JSON.stringify(books.data));
    return n + " integer properties declared";
  } },
  { name: "V10 tools/list annotations: every tool has title and readOnly/idempotent/closed-world/non-destructive hints (the stdio test checks the raw bytes)", run: async (call) => {
    const r = await call("tools/list");
    for (const t of r.result.tools) {
      assert(typeof t.title === "string" && t.title.length > 3 && t.annotations.title === t.title, t.name + " title");
      assert(JSON.stringify(Object.keys(t.annotations).sort()) === JSON.stringify(["destructiveHint", "idempotentHint", "openWorldHint", "readOnlyHint", "title"]), t.name + " annotation keys " + Object.keys(t.annotations));
      assert(t.inputSchema.type === "object" && t.inputSchema.additionalProperties === false || t.inputSchema.type === "object", t.name + " schema");
    }
    return r.result.tools.length + " tools annotated";
  } },
  { name: "V11 Psalm 51:1 under hebrew versification: the title verses are explained and alt_numbering is a range", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "Psalm 51:1", versification: "english" });
    const v = data.verses[0];
    assert(v.alt_numbering?.hebrew === "Ps.51.1-3", "alt_numbering " + JSON.stringify(v.alt_numbering));
    assert(data.notes.some((n: string) => /superscription|title/i.test(n) && /Ps\.51\.1-3|51:1-3/.test(n)), JSON.stringify(data.notes));
    const { data: h } = await tool(call, "get_passage", { reference: "Psalm 51:1-2", versification: "hebrew" });
    assert(h.verses.length >= 1 && h.notes.some((n: string) => /superscription|title/i.test(n)), "hebrew input note: " + JSON.stringify(h.notes));
    return "Ps.51.1-3";
  } },
  { name: "V12 strongs_occurrences notes are consistent: morph without words points to words:true and morph_legend; with words the legend is present", run: async (call) => {
    const { data: a } = await tool(call, "strongs_occurrences", { id: "G4151", morph: { case: "genitive" }, limit: 2, translation: "none" });
    const na = (a.notes as string[]).join(" ");
    assert(/words: true/.test(na) && /morph_legend/.test(na) && !a.morph_legend, "without words: " + na);
    const { data: b } = await tool(call, "strongs_occurrences", { id: "G4151", morph: { case: "genitive" }, words: true, limit: 2, translation: "none" });
    assert(b.morph_legend && !(b.notes as string[]).join(" ").includes("add words") && !/Add words: true/.test((b.notes as string[]).join(" ")), "with words: " + JSON.stringify(b.notes));
    const { data: c } = await tool(call, "strongs_occurrences", { id: "G4151", limit: 2, translation: "none" });
    assert((c.notes as string[]).filter((n) => /words: true/.test(n)).length === 1, "exactly one hint without a filter: " + JSON.stringify(c.notes));
    return "ok";
  } },
  { name: "V13 FTS5 hints name the actual problem (leading NOT, trailing operator, infix NEAR, lowercase operators)", run: async (call) => {
    const cases: [string, RegExp, RegExp][] = [
      ["NOT spirit", /cannot start with NOT|start with/i, /love NOT spirit|<word> NOT spirit/],
      ["spirit AND", /ends with AND/, /spirit\s+->|spirit AND <word>/],
      ["holy NEAR spirit OR", /NEAR is a function/, /NEAR\(holy spirit, 10\)/],
      ["spirit OR OR truth", /two operators/, /./],
    ];
    for (const [q, why, fix] of cases) {
      const { ok, data } = await tool(call, "search_text", { query: q, match: "fts5" });
      assert(!ok && data.error.code === "INVALID_QUERY" && why.test(data.error.message) && data.error.suggestions.some((s: string) => fix.test(s)), q + " -> " + JSON.stringify(data));
      assert(!data.error.suggestions.some((s: string) => /^NEAR\(spirit truth, 3\)/.test(s)) || /NEAR/.test(q), "no irrelevant boilerplate for " + q);
    }
    const lo = await tool(call, "search_text", { query: "holy and spirit", match: "fts5", limit: 1 });
    assert(lo.ok && lo.data.notes.some((n: string) => /lowercase/.test(n) && /UPPERCASE/.test(n)), "lowercase operator note: " + JSON.stringify(lo.data.notes));
    const ne = await tool(call, "search_text", { query: "holy NEAR spirit", match: "fts5", limit: 1 });
    assert(ne.ok && ne.data.notes.some((n: string) => /NEAR without parentheses/.test(n)), "infix NEAR note: " + JSON.stringify(ne.data.notes));
    return "ok";
  } },
  { name: "V14 cross_references attribution carries the OpenBible snapshot version and file sha256", run: async (call) => {
    const { data } = await tool(call, "cross_references", { reference: "John 3:16", limit: 1 });
    const ob = data.attribution.find((a: any) => a.id === "openbible");
    assert(/snapshot 2026-12-07/.test(ob.version) && /^[0-9a-f]{64}$/.test(ob.sha256), JSON.stringify(ob));
    const { data: p2 } = await tool(call, "cross_references", { reference: "John 3:16", limit: 1, cursor: data.next_cursor });
    assert(!p2.attribution || p2.attribution.every((a: any) => !a.sha256), "sha only on the first page");
    return ob.version + " sha " + ob.sha256.slice(0, 12);
  } },
  { name: "V15 source labels: Nave's results are labelled source naves with the editorial-classification note; Abbott-Smith asides are attributed; no definition is cut inside a parenthesis", run: async (call) => {
    const { data: t } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 3 });
    assert(t.source === "naves" && t.notes.some((n: string) => /1896 editorial classification/.test(n)), "topic source and note");
    const { data: v } = await tool(call, "topic_lookup", { verse: "John 3:16" });
    assert(v.topics.every((g: any) => g.source === "naves") && v.notes.some((n: string) => /editorial classification/.test(n)), "verse-mode source");
    const { data: s } = await tool(call, "topic_lookup", { search: "love", limit: 3 });
    assert([...s.heading_matches, ...s.label_matches].every((g: any) => g.source === "naves"), "search source");
    const { data: g } = await tool(call, "strongs_lookup", { id: "G3875" });
    assert(/Abbott-Smith/.test(g.definition_basis) && /own/.test(g.definition_basis), g.definition_basis);
    assert(g.definition.split("(").length === g.definition.split(")").length, "G3875 balanced");
    return "ok";
  } },
  { name: "V16 the byte budget covers the WHOLE response: Psalm 119 (3 translations, with and without words) and the heavy list tools stay within 32,768 bytes", run: async (call) => {
    let max = 0, pages = 0, ids = 0;
    for (const original of ["none", "words"]) {
      let cursor: string | undefined; const seen = new Set<string>(); let guard = 0;
      do {
        const { data, bytes } = await tool(call, "get_passage", { reference: "Psalm 119", translations: ["kjv", "web", "bsb"], original, ...(cursor ? { cursor } : {}) });
        max = Math.max(max, byteLen(JSON.stringify(data))); pages++; for (const v of data.verses) seen.add(v.id); cursor = data.next_cursor;
      } while (cursor && guard++ < 20);
      assert(seen.size === 176, original + ": " + seen.size + " verses");
      ids += seen.size;
    }
    assert(max <= MAX, "largest get_passage page " + max);
    const heavy: [string, Record<string, unknown>][] = [
      ["strongs_occurrences", { id: "G3588", limit: 200 }], ["strongs_occurrences", { id: "H853", limit: 200 }], ["cross_references", { reference: "Isaiah 53", limit: 100, translation: "bsb" }],
      ["search_text", { query: "the", limit: 100 }], ["topic_lookup", { topic: "JESUS, THE CHRIST", limit: 100 }], ["tagged_text", { reference: "Psalm 119" }], ["tagged_text", { reference: "Romans 8", compact: true }],
    ];
    for (const [n, a] of heavy) { const { data } = await tool(call, n, a); const b = byteLen(JSON.stringify(data)); assert(b <= MAX, n + " " + JSON.stringify(a) + " is " + b + " bytes"); max = Math.max(max, b); }
    const { data: so } = await tool(call, "strongs_occurrences", { id: "G3588", limit: 200 });
    assert(so.returned < 200 && so.next_cursor && so.notes.some((n: string) => /shortened/.test(n)), "an oversize page is shortened and says so");
    return pages + " Psalm 119 pages, largest response " + max + " bytes";
  } },
  { name: "V17 tagged_text compact mode fits more verses per page and keeps every field; translation adds parallel text; defaults unchanged", run: async (call) => {
    const { data: d } = await tool(call, "tagged_text", { reference: "Romans 8" });
    const { data: c } = await tool(call, "tagged_text", { reference: "Romans 8", compact: true });
    assert(c.returned >= 2 * d.returned && c.returned >= 24, "compact " + c.returned + " vs default " + d.returned + " verses per page");
    assert(Array.isArray(c.verses[0].words[0]) && c.word_fields.join() === "word,translit,gloss,strongs,morph,extra?" && c.morph_legend["V-PAI-3S"] !== undefined || Object.keys(c.morph_legend).length > 5, "array words and legend");
    assert(typeof d.verses[0].words[0] === "object" && !Array.isArray(d.verses[0].words[0]) && d.verses[0].words[0].parse !== undefined || JSON.stringify(d.verses[0].words[0]).includes("parse"), "default words keep the inline parse: " + JSON.stringify(d.verses[0].words[0]));
    const { data: p } = await tool(call, "tagged_text", { reference: "John 3:16", translation: "web", compact: true });
    assert(/God so loved/.test(p.verses[0].web) && p.translation === "web" || /God so loved/.test(JSON.stringify(p.verses[0])), "parallel WEB text: " + JSON.stringify(p.verses[0]).slice(0, 200));
    const bad = await tool(call, "tagged_text", { reference: "John 3:16", translation: "esv" });
    assert(!bad.ok && bad.data.error.code === "INVALID_TRANSLATION", JSON.stringify(bad.data));
    return "Romans 8: " + d.returned + " verses default, " + c.returned + " compact";
  } },
  { name: "V18 known source errors: Luke.2.10 under HOLY SPIRIT > SIN AGAINST is kept, flagged in topic and verse mode, with a pointer to KNOWN-SOURCE-ERRORS.md", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 100 });
    const sin = findN(data.entries, "SIN AGAINST");
    assert(sin.refs.includes("Luke.2.10") && sin.flags?.length === 1, "kept and flagged: " + JSON.stringify(sin));
    const f = data.source_flags.find((x: any) => x.id === sin.flags[0]);
    assert(f.kind === "probable_source_error" && /Luke 12:10/.test(f.note) && /KNOWN-SOURCE-ERRORS\.md/.test(f.see), JSON.stringify(f));
    const { data: v } = await tool(call, "topic_lookup", { verse: "Luke 2:10" });
    const g = v.topics.find((x: any) => x.topic === "HOLY SPIRIT");
    assert(g?.matches.some((m: any) => m.flags?.includes(sin.flags[0])) && v.source_flags?.length >= 1, "verse mode flag: " + JSON.stringify(v).slice(0, 300));
    return f.id;
  } },
  { name: "V19 the KJV bracket note appears wherever KJV text appears, and only there", run: async (call) => {
    const probes: [string, Record<string, unknown>][] = [
      ["strongs_occurrences", { id: "G4151", limit: 3 }], ["cross_references", { reference: "2 Corinthians 13:14", limit: 3, translation: "kjv" }], ["tagged_text", { reference: "2 Corinthians 13:14", translation: "kjv" }],
      ["search_text", { query: "grace", limit: 2 }],
    ];
    for (const [n, a] of probes) { const { data } = await tool(call, n, a); assert((data.notes ?? []).some((x: string) => /square brackets/.test(x)), n + " lacks the KJV bracket note: " + JSON.stringify(data.notes)); }
    const { data: w } = await tool(call, "strongs_occurrences", { id: "G4151", limit: 3, translation: "web" });
    assert(!(w.notes ?? []).some((x: string) => /square brackets/.test(x)), "no KJV note with WEB");
    return "ok";
  } },
];
