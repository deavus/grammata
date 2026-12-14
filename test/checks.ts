// The acceptance checks, shared by the automated tests (in-process) and the smoke script (over HTTP).
import { tool, type Caller } from "./helpers.ts";

export interface Check { name: string; run: (call: Caller) => Promise<string>; }
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

export const CHECKS: Check[] = [
  { name: "tools/list: 13 tools, all readOnlyHint/idempotentHint true, openWorld/destructive false", run: async (call) => {
    const r = await call("tools/list");
    const tools = r.result.tools as any[];
    assert(tools.length === 13, "expected 13 tools, got " + tools.length);
    for (const n of ["tagged_text", "cross_references"]) assert(tools.some((t) => t.name === n), n + " missing");
    for (const t of tools) {
      const a = t.annotations;
      assert(a.readOnlyHint === true && a.idempotentHint === true && a.openWorldHint === false && a.destructiveHint === false, t.name + " annotations wrong: " + JSON.stringify(a));
    }
    return tools.map((t) => t.name).join(", ");
  } },
  { name: "initialize negotiates protocol and returns instructions with the skill URL", run: async (call) => {
    const r = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0" } });
    assert(r.result.protocolVersion === "2025-06-18" && r.result.capabilities.tools, "bad initialize: " + JSON.stringify(r));
    assert(r.result.serverInfo.version === "0.7.3", "version " + r.result.serverInfo.version);
    const ins = r.result.instructions;
    assert(typeof ins === "string" && ins.trim().length > 0 && ins.includes("https://github.com/deavus/grammata/blob/master/skills/grammata-bible-study/SKILL.md"), "initialize instructions missing or without the skill URL: " + JSON.stringify(ins));
    return r.result.serverInfo.name + " " + r.result.serverInfo.version + " " + r.result.protocolVersion;
  } },
  { name: "2 Cor 13:14 in KJV/WEB/BSB is the grace/love/fellowship verse", run: async (call) => {
    const { ok, data } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14", translations: ["kjv", "web", "bsb"] });
    assert(ok, JSON.stringify(data));
    const v = data.verses[0];
    assert(v.id === "2Cor.13.14", "id " + v.id);
    for (const t of ["kjv", "web", "bsb"]) assert(/grace/i.test(v[t]) && /love/i.test(v[t]) && /(communion|fellowship)/i.test(v[t]), t + ": " + v[t]);
    assert(v.alt_numbering?.greek === "2Cor.13.13", "expected Greek numbering 13:13, got " + JSON.stringify(v.alt_numbering));
    assert(data.attribution?.length >= 3 && data.attribution.every((a: any) => a.license && a.credit && a.url), "attribution missing");
    return "KJV: " + v.kjv.slice(0, 60) + "... (Greek numbering " + v.alt_numbering.greek + ")";
  } },
  { name: "Greek-numbered 2 Cor 13:13 maps to English 13:14", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "2 Cor 13:13", versification: "greek" });
    assert(data.verses[0].id === "2Cor.13.14", JSON.stringify(data));
    return "ok";
  } },
  { name: "Hebrew-numbered Malachi 3:19 maps to English Malachi 4:1", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "Mal 3:19", versification: "hebrew" });
    assert(data.verses[0].id === "Mal.4.1", JSON.stringify(data));
    return "ok";
  } },
  { name: "G4151 pneuma occurrences (expect NA 379, TR ~383-385)", run: async (call) => {
    const { ok, data } = await tool(call, "strongs_occurrences", { id: "G4151", limit: 5 });
    assert(ok, JSON.stringify(data));
    const c = data.all_counts;
    assert(c.words_na === 379, "NA count " + c.words_na);
    assert(c.words_tr >= 380 && c.words_tr <= 386, "TR count " + c.words_tr);
    assert(data.total_verses > 340 && data.next_cursor, "pagination");
    const same = await Promise.all(["g4151", "G04151", " G4151 "].map((id) => tool(call, "strongs_occurrences", { id, limit: 1 })));
    for (const s of same) assert(s.data.total_verses === data.total_verses, "ID variant mismatch");
    return "verses " + data.total_verses + "; words: all editions " + c.words_all_editions + ", TR " + c.words_tr + ", NA " + c.words_na;
  } },
  { name: "H7307 ruach occurrences (expect 378 Hebrew words; Aramaic H7308 = 11)", run: async (call) => {
    const { data } = await tool(call, "strongs_occurrences", { id: "H7307", limit: 3 });
    const { data: aram } = await tool(call, "strongs_occurrences", { id: "H7308", limit: 1 });
    assert(data.total_words === 378, "H7307 words " + data.total_words);
    assert(aram.total_words === 11, "H7308 words " + aram.total_words);
    return "H7307: " + data.total_words + " words in " + data.total_verses + " verses; H7308 (Aramaic): " + aram.total_words;
  } },
  { name: "G3875 parakletos: 5 occurrences, all Johannine", run: async (call) => {
    const { data } = await tool(call, "strongs_occurrences", { id: "G3875" });
    const ids = data.occurrences.map((o: any) => o.id);
    assert(data.total_verses === 5 && ids.join() === "John.14.16,John.14.26,John.15.26,John.16.7,1John.2.1", ids.join());
    return ids.join(", ");
  } },
  { name: "strongs_lookup G4151 has lemma/translit/gloss/definition", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "g04151" });
    assert(data.lemma === "πνεῦμα" && data.transliteration === "pneuma" && data.definition?.length > 100, JSON.stringify(data).slice(0, 300));
    return data.lemma + " / " + data.transliteration + " / " + data.gloss;
  } },
  { name: "Nave's \"Holy Spirit\" topic", run: async (call) => {
    const { ok, data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 3 });
    assert(ok && data.topic === "HOLY SPIRIT" && data.total_refs > 200, JSON.stringify(data).slice(0, 300));
    assert(data.entries[0].refs.includes("2Cor.13.14"), "expected 2Cor.13.14 in general scriptures");
    return data.total_entries + " entries, " + data.total_refs + " refs";
  } },
  { name: "search_text \"Comforter\" in KJV finds John 14:16", run: async (call) => {
    const { data } = await tool(call, "search_text", { query: "Comforter", translation: "kjv", limit: 20 });
    const ids = data.results.map((r: any) => r.id);
    assert(ids.includes("John.14.16") && ids.includes("John.16.7"), ids.join());
    const { data: nt } = await tool(call, "search_text", { query: "Comforter", testament: "NT" });
    assert(nt.total === 4, "NT total " + nt.total);
    return data.total + " verses (" + nt.total + " in NT)";
  } },
  { name: "errors are specific: unknown book / verse range / Strong's / translation / topic / cursor", run: async (call) => {
    const cases: [string, Record<string, unknown>, string][] = [
      ["get_passage", { reference: "Hezekiah 3:1" }, "UNKNOWN_BOOK"],
      ["get_passage", { reference: "John 3:99" }, "VERSE_OUT_OF_RANGE"],
      ["get_passage", { reference: "Jude 2:1" }, "CHAPTER_OUT_OF_RANGE"],
      ["get_passage", { reference: "John 3:16", translations: ["esv"] }, "INVALID_TRANSLATION"],
      ["strongs_lookup", { id: "X123" }, "INVALID_STRONGS"],
      ["strongs_lookup", { id: "G9999999" }, "INVALID_STRONGS"],
      ["strongs_occurrences", { id: "H99999" }, "UNKNOWN_STRONGS"],
      ["topic_lookup", { topic: "Zzyzx heading" }, "UNKNOWN_TOPIC"],
      ["search_text", { query: "grace", cursor: "garbage" }, "INVALID_CURSOR"],
      ["search_text", { query: "\"unbalanced", match: "fts5" }, "INVALID_QUERY"],
    ];
    const out: string[] = [];
    for (const [t, a, code] of cases) {
      const { ok, data } = await tool(call, t, a);
      assert(!ok && data.error?.code === code, t + " " + JSON.stringify(a) + " -> " + JSON.stringify(data));
      assert(!/rate|limit|try again later/i.test(data.error.message), "vague message: " + data.error.message);
      out.push(code);
    }
    return out.join(", ");
  } },
  { name: "get_passage caps at 200 verses with a cursor (Psalm 119 = 176, Gen 1-10)", run: async (call) => {
    const { data: ps } = await tool(call, "get_passage", { reference: "Psalm 119" });
    assert(ps.total === 176 && !ps.next_cursor, "Ps 119 total " + ps.total);
    const { data: g } = await tool(call, "get_passage", { reference: "Genesis 1-10" });
    assert(g.returned === 200 && g.next_cursor, "cap");
    const { data: g2 } = await tool(call, "get_passage", { reference: "Genesis 1-10", cursor: g.next_cursor });
    assert(g2.returned === g.total - 200, "page 2");
    return "Gen 1-10: " + g.total + " verses in 2 pages";
  } },
];

// ---------------------------------------------------------------- regression checks (round 2: the test user's test findings)
const flat = (nodes: any[]): any[] => nodes.flatMap((n) => [n, ...flat(n.sub ?? [])]);
const findNode = (nodes: any[], label: string) => flat(nodes).find((n) => n.label === label);

CHECKS.push(
  { name: "R1 Nave's: no entry has refs but an empty label (Holy Spirit 'Zechariah' restored)", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 100 });
    const nodes = flat(data.entries);
    assert(!nodes.some((n) => n.refs && !n.label), "node with refs but no label");
    assert(!nodes.some((n) => n.label === ""), "empty-string label");
    const z = findNode(data.entries, "Zechariah");
    assert(z && z.refs.join() === "2Chr.24.20,Zech.1.1", "Zechariah " + JSON.stringify(z));
    const { data: m } = await tool(call, "topic_lookup", { verse: "2 Corinthians 8:16", limit: 100 });
    const hit = m.topics.find((t: any) => t.topic === "MINISTER, Christian");
    assert(hit && hit.matches.some((x: any) => x.ref === "2Cor.8.16" && /Titus$/.test(x.in)), "Titus 2 Cor 8:16 (was misparsed as Col.8.16): " + JSON.stringify(m.topics.slice(0, 3)));
    return "Zechariah 2Chr.24.20; Zech.1.1";
  } },
  { name: "R2 Nave's Holy Spirit: hierarchy is nested; See lines are one entry; Luke.2.10 is Nave's own text (known source error)", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 100 });
    assert(data.total_entries === 34 && data.total_refs === 288, "counts " + data.total_entries + "/" + data.total_refs);
    const top = data.entries.map((n: any) => n.label ?? "see:" + n.see.join("|"));
    assert(top.includes("see:INSPIRATION|WORD OF GOD, INSPIRATION OF"), "see entry " + top.join(" ; "));
    const insp = findNode(data.entries, "INSPIRATION OF");
    assert(insp?.sub?.some((n: any) => n.label === "INSTANCES OF"), "INSTANCES OF nested under INSPIRATION OF");
    const prophets = findNode(insp.sub, "The prophets");
    assert(prophets.sub.some((n: any) => n.label === "Zechariah"), "prophets > Zechariah");
    const sin = findNode(data.entries, "SIN AGAINST");
    assert(sin.refs.includes("Luke.2.10") && sin.refs.includes("Luke.12.10"), "SIN AGAINST keeps source's Luke 2:10; 12:10 (documented in KNOWN-SOURCE-ERRORS.md)");
    assert(findNode(data.entries, "General scriptures concerning").refs.includes("John.1.9"), "John 1:9 kept as in source");
    const { data: p2 } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 4, cursor: data.next_cursor ?? "eyJvIjoxNn0" });
    const { data: p3 } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 4, cursor: "eyJvIjoxNn0" });
    assert(p3.entries[0].continued === true && p3.entries[0].label === "INSPIRATION OF" && p3.entries[0].sub[0].continued, "continuation page repeats ancestors as continued headings");
    return "34 entries, nested";
  } },
  { name: "R3 Nave's refs are arrays (ranges as printed) and a verse finds topics through ranges and bare chapters", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 1 });
    assert(Array.isArray(data.entries[0].refs) && data.entries[0].refs.includes("Acts.2.2-4"), "refs array with range as given");
    const { data: v } = await tool(call, "topic_lookup", { verse: "Acts 2:3", limit: 100 });
    const hs = v.topics.find((t: any) => t.topic === "HOLY SPIRIT");
    assert(hs && hs.matches.some((m: any) => m.ref === "Acts.2.2-4"), "Acts 2:3 is inside Acts.2.2-4");
    assert(v.topics.some((t: any) => t.matches.some((m: any) => m.ref === "Acts.2")), "bare chapter Acts.2 matches");
    const { data: v5 } = await tool(call, "topic_lookup", { verse: "Acts 2:5", limit: 100 });
    assert(!v5.topics.find((t: any) => t.topic === "HOLY SPIRIT" && t.matches.some((m: any) => m.ref === "Acts.2.2-4")), "Acts 2:5 is outside Acts.2.2-4");
    const { data: e } = await tool(call, "topic_lookup", { verse: "Zech 13:9", limit: 3 });
    assert(e.total_matches >= 0, "other verse works");
    return v.total_matches + " matches for Acts 2:3 in " + v.total_topics + " topics";
  } },
  { name: "R4 Strong's senses: base lists per-sense counts, sense id filters, suffixes documented", run: async (call) => {
    const { data: b } = await tool(call, "strongs_occurrences", { id: "G4151", limit: 1, translation: "none" });
    const s = b.senses.filter((x: any) => !x.no_sense_suffix);
    assert(s.map((x: any) => x.id).join() === "G4151G,G4151H", "senses " + JSON.stringify(b.senses));
    assert(b.senses.reduce((n: number, x: any) => n + x.words, 0) === b.all_counts.words_all_editions, "sense words (including words STEPBible tags without a sense letter) add up to the base count " + b.all_counts.words_all_editions);
    const { data: h } = await tool(call, "strongs_occurrences", { id: "G4151H", translation: "none" });
    assert(h.total_verses === 5 && h.base_id === "G4151" && h.occurrences.some((o: any) => o.id === "John.3.8" && o.count === 2), JSON.stringify(h.occurrences));
    const { data: g } = await tool(call, "strongs_occurrences", { id: "g4151g", limit: 1, translation: "none" });
    assert(g.id === "G4151G" && g.total_verses < b.total_verses, "G4151G filter");
    const { data: hb } = await tool(call, "strongs_occurrences", { id: "H7307", limit: 1, translation: "none" });
    assert(hb.senses.length === 4 && hb.total_words === 378, "H7307 senses " + hb.senses.length);
    const r = await call("tools/list");
    for (const t of r.result.tools.filter((x: any) => x.name.startsWith("strongs_"))) assert(/dStrong/.test(t.description) && /G4151H/.test(t.description), t.name + " description lacks the sense-suffix documentation");
    return "G4151G " + g.total_verses + " verses, G4151H " + h.total_verses + " verses";
  } },
  { name: "R5 unattested sense (G3875H) is an explicit UNKNOWN_SENSE error in both tools, never the base entry", run: async (call) => {
    for (const t of ["strongs_lookup", "strongs_occurrences"]) {
      const { ok, data } = await tool(call, t, { id: "G3875H" });
      assert(!ok && data.error.code === "UNKNOWN_SENSE" && /G3875/.test(data.error.message) && /no lettered senses/.test(data.error.message), t + " " + JSON.stringify(data));
    }
    const { ok, data } = await tool(call, "strongs_lookup", { id: "G4151Z" });
    assert(!ok && data.error.code === "UNKNOWN_SENSE" && /G4151G, G4151H/.test(data.error.message), JSON.stringify(data));
    const { ok: ok2 } = await tool(call, "strongs_lookup", { id: "G3875" });
    assert(ok2, "base still works");
    return "UNKNOWN_SENSE";
  } },
  { name: "R6 versification is honoured: Greek 2 Cor 13:14 does not exist; Hebrew Mal 4:1 does not exist", run: async (call) => {
    const { ok, data } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14", versification: "greek" });
    assert(!ok && data.error.code === "VERSE_OUT_OF_RANGE" && JSON.stringify(data.error.suggestions).includes("13:14") && JSON.stringify(data.error.suggestions).includes("13:13"), JSON.stringify(data));
    const { ok: ok2, data: m } = await tool(call, "get_passage", { reference: "Malachi 4:1", versification: "hebrew" });
    assert(!ok2 && (m.error.code === "CHAPTER_OUT_OF_RANGE" || m.error.code === "VERSE_OUT_OF_RANGE"), JSON.stringify(m));
    const { data: j } = await tool(call, "get_passage", { reference: "Joel 4:1", versification: "hebrew" });
    assert(j.verses[0].id === "Joel.3.1", JSON.stringify(j.verses[0]));
    const { data: p } = await tool(call, "get_passage", { reference: "Psalm 3", versification: "hebrew" });
    assert(p.total === 8 && p.input_versification === "hebrew", "Ps 3 Hebrew whole chapter " + p.total);
    const { data: e } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14" });
    assert(e.verses[0].id === "2Cor.13.14", "english default unchanged");
    return data.error.suggestions[0];
  } },
  { name: "R7 get_passage byte budget: Psalm 119 x3 translations + words pages by ~32 KB with a cursor and a note", run: async (call) => {
    let cursor: string | undefined, ids: string[] = [], pages = 0, max = 0, noted = false;
    do {
      const { data, bytes } = await tool(call, "get_passage", { reference: "Psalm 119", translations: ["kjv", "web", "bsb"], original: "words", ...(cursor ? { cursor } : {}) });
      pages++; max = Math.max(max, bytes);
      ids.push(...data.verses.map((v: any) => v.id));
      assert(new TextEncoder().encode(JSON.stringify(data)).length <= 32768, "whole response over 32,768 bytes: " + bytes);
      if (data.next_cursor) noted ||= data.notes.some((n: string) => /32,768/.test(n));
      cursor = data.next_cursor;
    } while (cursor && pages < 20);
    assert(pages >= 3 && pages <= 6, "pages " + pages);
    assert(max <= 32768, "largest page " + max + " bytes");
    assert(noted, "note about the byte limit");
    assert(ids.length === 176 && new Set(ids).size === 176, "all 176 verses exactly once: " + ids.length);
    return pages + " pages, largest " + max + " bytes";
  } },
  { name: "R8 topic_lookup: more than one of topic/search/verse (or none) is INVALID_ARGUMENT", run: async (call) => {
    for (const a of [{ topic: "Holy Spirit", search: "spirit" }, { topic: "Holy Spirit", verse: "John 3:16" }, { search: "a", verse: "John 3:16" }, {}]) {
      const { ok, data } = await tool(call, "topic_lookup", a);
      assert(!ok && data.error.code === "INVALID_ARGUMENT", JSON.stringify(a) + " -> " + JSON.stringify(data));
    }
    return "INVALID_ARGUMENT";
  } },
  { name: "R9 topic search ranking and aliases (Nave's own See headings; Holy Ghost)", run: async (call) => {
    const { data: s0 } = await tool(call, "topic_lookup", { search: "spirit", limit: 10 });
    const s = { topics: [...s0.heading_matches, ...s0.label_matches] };
    const names = s.topics.map((t: any) => t.topic), kinds = s.topics.map((t: any) => t.match);
    assert(names[0] === "SPIRIT" && kinds[0] === "exact", "exact first: " + names.join());
    assert(kinds.indexOf("heading_prefix") < kinds.indexOf("heading_word") && kinds.indexOf("heading_word") < kinds.indexOf("entry_label"), "tier order " + kinds.join());
    const order = ["exact", "heading_prefix", "heading_word", "entry_label"];
    assert(kinds.every((k: string, i: number) => i === 0 || order.indexOf(kinds[i - 1]) <= order.indexOf(k)), "monotone tiers");
    const { data: c } = await tool(call, "topic_lookup", { search: "comforter", limit: 3 });
    assert(c.heading_matches[0].topic === "COMFORTER" && c.heading_matches[0].see.includes("HOLY SPIRIT"), "COMFORTER via Nave's See: " + JSON.stringify(c.heading_matches[0]));
    const { data: g } = await tool(call, "topic_lookup", { search: "Holy Ghost", limit: 3 });
    assert(g.heading_matches[0].topic === "HOLY SPIRIT" && g.heading_matches[0].match === "alias", JSON.stringify(g.heading_matches));
    const { data: t } = await tool(call, "topic_lookup", { topic: "Holy Ghost", limit: 1 });
    assert(t.topic === "HOLY SPIRIT" && t.requested === "Holy Ghost" && t.notes.some((n: string) => /alias/.test(n)), "alias resolved with a note");
    return names.slice(0, 4).join(", ");
  } },
  { name: "R10 search_text: LORD/Yahweh note in tool description and in results", run: async (call) => {
    const d = (await call("tools/list")).result.tools.find((t: any) => t.name === "search_text").description;
    assert(/Yahweh/.test(d) && /LORD/.test(d), "description");
    const { data } = await tool(call, "search_text", { query: "LORD", limit: 1 });
    assert(data.notes.some((n: string) => /Yahweh/.test(n) && /LORD/.test(n) && /H3068/.test(n)), JSON.stringify(data.notes));
    const { data: w } = await tool(call, "search_text", { query: "Yahweh", translation: "web", limit: 1 });
    const { data: k } = await tool(call, "search_text", { query: "Yahweh", translation: "kjv", limit: 1 });
    assert(w.total > 5000 && k.total < 10, "WEB Yahweh " + w.total + " vs KJV " + k.total);
    const { data: n } = await tool(call, "search_text", { query: "Comforter" });
    assert(!(n.notes ?? []).some((x: string) => /Yahweh/.test(x)), "no LORD note on unrelated queries");
    return "WEB Yahweh " + w.total + ", KJV Yahweh " + k.total;
  } },
  { name: "R11 KJV italics note: [brackets] documented in get_passage notes", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14" });
    assert(/\[be\]/.test(data.verses[0].kjv), "bracketed words present");
    assert(data.notes.some((n: string) => /\[square brackets\]/.test(n) && /supplied/.test(n)), JSON.stringify(data.notes));
    const { data: w } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14", translations: ["web"] });
    assert(!(w.notes ?? []).some((n: string) => /square brackets/.test(n)), "no bracket note for WEB");
    return "ok";
  } },
  { name: "R12 FTS5 syntax errors explain the fix", run: async (call) => {
    const cases: [string, RegExp][] = [["\"holy ghost", /double quote/], ["spirit AND (truth", /parentheses/], ["God: love", /colon/], ["spirit-truth", /hyphen/], ["spirit!", /not allowed/]];
    for (const [q, re] of cases) {
      const { ok, data } = await tool(call, "search_text", { query: q, match: "fts5" });
      assert(!ok && data.error.code === "INVALID_QUERY" && re.test(data.error.message) && data.error.suggestions.length >= 2, q + " -> " + JSON.stringify(data));
    }
    const { ok, data } = await tool(call, "search_text", { query: "NEAR(spirit truth, 3)", match: "fts5", limit: 1 });
    assert(ok && data.total > 0, "NEAR works");
    return "5 error shapes + NEAR";
  } },
  { name: "R13 G3875: lexicon gloss and TAGNT word gloss are each labelled with their source", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "G3875" });
    assert(data.gloss === "counsellor" && data.gloss_source === "tbesg", JSON.stringify([data.gloss, data.gloss_source]));
    assert(data.word_glosses.source === "tagnt" && data.word_glosses.top.some((g: any) => g[0] === "Helper"), JSON.stringify(data.word_glosses));
    assert(data.notes.some((n: string) => /different sources/.test(n)), "explanatory note");
    const { data: w } = await tool(call, "get_passage", { reference: "John 14:16", original: "words" });
    assert(w.verses[0].words.some((x: string) => x.includes("Helper")), "words show Helper");
    return data.gloss + " (tbesg) vs Helper (tagnt)";
  } },
  { name: "R14 attribution is listed once per response, with ids; continuation pages are smaller", run: async (call) => {
    const { data: a, bytes: b1 } = await tool(call, "get_passage", { reference: "Genesis 1-10", translations: ["kjv"] });
    assert(a.attribution.every((x: any) => x.id && x.source && x.license && x.credit && x.url), "first page: full entries");
    const { data: c, bytes: b2 } = await tool(call, "get_passage", { reference: "Genesis 1-10", translations: ["kjv"], cursor: a.next_cursor });
    assert(c.attribution.every((x: any) => x.id && x.source && x.license && x.credit && !x.url), "continuation page: id/source/license/credit only");
    const { data: t } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 3, cursor: "eyJvIjoxfQ" });
    assert(t.attribution[0].id === "naves" && !t.attribution[0].url, "topic continuation");
    return "attribution " + JSON.stringify(a.attribution).length + " B first page, " + JSON.stringify(c.attribution).length + " B continuation";
  } },
  { name: "R15 translation args are not schema-enums, so ESV/NET reach the server and get an explanation", run: async (call) => {
    const tools = (await call("tools/list")).result.tools as any[];
    const walk = (o: any): boolean => !!o && typeof o === "object" && (("enum" in o && Array.isArray(o.enum) && o.enum.includes("kjv")) || Object.values(o).some(walk));
    for (const t of tools) assert(!walk(t.inputSchema), t.name + " schema still enumerates translations");
    for (const [tl, args] of [["get_passage", { reference: "John 3:16", translations: ["ESV"] }], ["search_text", { query: "love", translation: "NET" }], ["strongs_occurrences", { id: "G26", translation: "NIV" }]] as [string, any][]) {
      const { ok, data } = await tool(call, tl, args);
      assert(!ok && data.error.code === "INVALID_TRANSLATION" && /not openly licensed/.test(data.error.message) && /kjv, web, bsb/.test(data.error.message), tl + " " + JSON.stringify(data));
    }
    const { data } = await tool(call, "get_passage", { reference: "John 3:16", translations: ["foo"] });
    assert(/Unknown translation/.test(data.error.message), "unknown name");
    return "ok";
  } },
);

// ---- v0.3.0: cross-references (OpenBible.info) and morphology (STEPBible TAGNT/TAHOT + TEGMC/TEHMC)
CHECKS.push(
  { name: "X1 cross_references 2 Cor 13:14: ids + votes as data, default order by votes, attribution names OpenBible CC BY", run: async (call) => {
    const { ok, data } = await tool(call, "cross_references", { reference: "2 Corinthians 13:14", limit: 100 });
    assert(ok, JSON.stringify(data));
    assert(data.from === "2Cor.13.14" && data.order === "votes" && data.total === 33 && data.returned === 33, JSON.stringify([data.from, data.order, data.total]));
    assert(data.refs.every((r: any) => /^[1-3A-Za-z]+\.\d+\.\d+(-\d+|-\d+\.\d+|-[1-3A-Za-z]+\.\d+\.\d+)?$/.test(r.to) && Number.isInteger(r.votes)), "target ids and integer votes");
    for (let i = 1; i < data.refs.length; i++) assert(data.refs[i - 1].votes >= data.refs[i].votes, "votes descending at " + i);
    assert(data.refs.some((r: any) => r.to === "Rom.5.5") && data.refs.some((r: any) => r.to === "Rev.1.4-5" ), "known targets, ranges abbreviated (Rev.1.4-5)");
    const a = data.attribution.find((x: any) => x.id === "openbible");
    assert(a && /CC BY/.test(a.license) && a.url && a.credit, "attribution " + JSON.stringify(data.attribution));
    return data.total + " refs; top: " + data.refs.slice(0, 3).map((r: any) => r.to + " (" + r.votes + ")").join(", ");
  } },
  { name: "X2 cross_references: canonical order, min_votes filter, limit and cursor", run: async (call) => {
    const { data: c } = await tool(call, "cross_references", { reference: "John 3:16", order: "canonical", limit: 100 });
    const { data: all } = await tool(call, "cross_references", { reference: "John 3:16", limit: 100 });
    assert(c.total === all.total && c.refs.length === c.total, "same set in both orders");
    assert(/^Gen\./.test(c.refs[0].to) && /^(Rev|Jude|3John|2John|1John|1Pet|2Pet|Jas|Heb)/.test(c.refs[c.refs.length - 1].to), "canonical runs Genesis -> late NT: " + c.refs[0].to + " ... " + c.refs[c.refs.length - 1].to);
    const { data: gall } = await tool(call, "cross_references", { reference: "Genesis 1:1", limit: 100 });
    const { data: m } = await tool(call, "cross_references", { reference: "Genesis 1:1", min_votes: 60, limit: 100 });
    assert(m.total > 0 && m.total < gall.total && m.refs.every((r: any) => r.votes >= 60), "min_votes 60: " + m.total + " of " + gall.total);
    assert(m.notes.some((n: string) => /fewer than 60 net votes/.test(n)), "excluded count noted");
    const { data: p1 } = await tool(call, "cross_references", { reference: "John 3:16", limit: 5 });
    const { data: p2 } = await tool(call, "cross_references", { reference: "John 3:16", limit: 5, cursor: p1.next_cursor });
    assert(p1.refs.length === 5 && p2.refs.length === 5 && p1.refs[4].to !== p2.refs[0].to && p2.attribution.every((x: any) => !x.url), "paging");
    assert(JSON.stringify(p1.refs.concat(p2.refs)) === JSON.stringify(all.refs.slice(0, 10)), "pages are slices of the full ordering");
    return "canonical " + c.refs[0].to + " .. " + c.refs[c.refs.length - 1].to + "; Gen 1:1 min_votes 60 -> " + m.total + "/" + gall.total;
  } },
  { name: "X3 cross_references: negative votes excluded by default (documented), included with a negative min_votes", run: async (call) => {
    const { data: d } = await tool(call, "cross_references", { reference: "Genesis 1:1", limit: 100 });
    assert(d.refs.every((r: any) => r.votes >= 0) && d.notes.some((n: string) => /negative/.test(n) && /excluded/.test(n)), "default");
    const { data: n } = await tool(call, "cross_references", { reference: "Genesis 1:1", min_votes: -1000, limit: 100 });
    const neg = n.refs.filter((r: any) => r.votes < 0);
    assert(neg.length === 1 && neg[0].to === "Exod.31.18" && neg[0].votes === -41 && n.total === d.total + 1, JSON.stringify(neg));
    const { data: z } = await tool(call, "cross_references", { reference: "Genesis 1:1", min_votes: 0, limit: 100 });
    assert(z.total === d.total, "min_votes 0 is the default");
    const tl = (await call("tools/list")).result.tools.find((t: any) => t.name === "cross_references");
    assert(/negative/.test(tl.description) && /negative/.test(tl.inputSchema.properties.min_votes.description), "documented in the tool schema");
    return "Gen 1:1: " + d.total + " by default, " + n.total + " with min_votes -1000 (Exod.31.18 = -41)";
  } },
  { name: "X4 cross_references: ranges as targets, ranges and chapters as sources, target filters and text", run: async (call) => {
    const { data } = await tool(call, "cross_references", { reference: "Genesis 1:1", limit: 100 });
    const r = data.refs.find((x: any) => x.to === "Prov.8.22-30");
    assert(r && r.votes === 79, "Prov.8.22-30 (stored as Prov.8.22-Prov.8.30) with 79 votes");
    const { ok, data: g } = await tool(call, "get_passage", { reference: r.to });
    assert(ok && g.verses.length === 9, "a returned range id is accepted by get_passage");
    const { data: m } = await tool(call, "cross_references", { reference: "2 Corinthians 13:13-14", limit: 5 });
    assert(m.source_verses === 2 && m.refs.every((x: any) => /^2Cor\.13\.1[34]$/.test(x.from)), "multi-verse source carries from");
    const { data: ps } = await tool(call, "cross_references", { reference: "Psalm 23", limit: 3 });
    assert(ps.source_verses === 6 && ps.total > 50, "chapter as source: " + ps.total);
    const { data: nt } = await tool(call, "cross_references", { reference: "Genesis 1:1", testament: "NT", limit: 100 });
    assert(nt.total > 0 && nt.total < data.total && nt.refs.every((x: any) => !/^(Gen|Exod|Lev|Num|Deut|Josh|Judg|Ps|Prov|Isa|Jer)\./.test(x.to)), "testament filter");
    const { data: jn } = await tool(call, "cross_references", { reference: "Genesis 1:1", books: ["John", "Hebrews"], limit: 100 });
    assert(jn.refs.length > 0 && jn.refs.every((x: any) => /^(John|Heb)\./.test(x.to)), "books filter");
    const { data: tx } = await tool(call, "cross_references", { reference: "Genesis 1:1", translation: "kjv", limit: 100 });
    assert(tx.refs.find((x: any) => x.to === "Matt.11.25")?.text?.includes("Lord of heaven and earth"), "KJV text of a single-verse target");
    assert(tx.refs.find((x: any) => x.to === "Prov.8.22-30").text === null && tx.notes.some((n: string) => /omitted/.test(n)), "long ranges: text null with a note");
    return "Prov.8.22-30 (79 votes); Psalm 23 -> " + ps.total + " refs";
  } },
  { name: "X5 cross_references: OpenBible's 3 John 1:15 is remapped to KJV 3 John 1:14 through the versification table, marked remapped_from, and nothing is dropped", run: async (call) => {
    const { data } = await tool(call, "cross_references", { reference: "Acts 11:30", limit: 100 });
    const r = data.refs.find((x: any) => x.votes === 2 && x.remapped_from);
    assert(r && r.to === "2John.1.1-3John.1.14" && r.remapped_from.to === "2John.1.1-3John.1.15" && /tvtms/.test(r.remapped_from.via), JSON.stringify(data.refs.filter((x: any) => x.remapped_from)));
    assert(!("unmapped" in data), "nothing is unmapped any more");
    assert(data.notes.some((n: string) => /remapped_from/.test(n) && /3 John 1:14/.test(n)) && data.attribution.some((a: any) => a.id === "tvtms"), "note and TVTMS attribution");
    const { data: c1 } = await tool(call, "cross_references", { reference: "1 John 3:18", limit: 100 });
    assert(c1.refs.some((x: any) => x.to === "2John.1.1-3John.1.14" && x.votes === 11 && x.remapped_from), "1 John 3:18");
    const { data: j3 } = await tool(call, "cross_references", { reference: "3 John 1:14", limit: 100 });
    const s = j3.refs.find((x: any) => x.to === "John.10.3");
    assert(s && s.votes === 2 && s.remapped_from.from === "3John.1.15", "3 John 1:14 gets OpenBible's 3 John 1:15 reference: " + JSON.stringify(s));
    const { data: ok } = await tool(call, "cross_references", { reference: "John 3:16", limit: 1 });
    assert(!("unmapped" in ok) && !ok.refs.some((x: any) => x.remapped_from), "unaffected verses carry no remap marks");
    return "5 of 344,799 rows remapped, 0 unmapped; 3John.1.15 -> 3John.1.14";
  } },
  { name: "X6 cross_references: specific errors", run: async (call) => {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ reference: "John 3:16", order: "newest" }, /votes.*canonical/],
      [{ reference: "John 3:16", limit: 500 }, /limit must be/],
      [{ reference: "John 3:16", min_votes: "x" }, /min_votes must be/],
      [{ reference: "Genesis 1-50" }, /at most 200/],
      [{ reference: "Jhon 3:16" }, /Unknown book/],
      [{ reference: "John 3:16", translation: "ESV" }, /not openly licensed/],
      [{ reference: "John 3:16", testament: "XT" }, /testament must be/],
      [{ reference: "John 3:16", cursor: "zz" }, /Invalid cursor/],
    ];
    for (const [args, re] of bad) {
      const { ok, data } = await tool(call, "cross_references", args);
      assert(!ok && re.test(data.error.message), JSON.stringify(args) + " -> " + JSON.stringify(data));
    }
    return bad.length + " error shapes";
  } },
  { name: "M1 tagged_text John 3:8: surface, translit, Strong's with sense, morph code and expanded parsing per word", run: async (call) => {
    const { ok, data } = await tool(call, "tagged_text", { reference: "John 3:8" });
    assert(ok && data.language === "Greek" && data.verses[0].id === "John.3.8" && data.verses[0].words.length === 26, JSON.stringify(data).slice(0, 300));
    const w = data.verses[0].words;
    const last = w[25];
    assert(last.word.normalize("NFC").startsWith("πνεύματος".normalize("NFC")) && last.translit === "pneumatos" && last.strongs === "G4151H" && last.morph === "N-GSN" && last.parse === "Noun Genitive Singular Neuter", JSON.stringify(last));
    assert(w[1].strongs === "G4151H" && w[1].morph === "N-NSN" && /Nominative/.test(w[1].parse), "pneuma (nominative) " + JSON.stringify(w[1]));
    assert(w[3].morph === "V-PAI-3S" && /Verb Present Active Indicative/.test(w[3].parse), JSON.stringify(w[3]));
    assert(data.attribution.some((a: any) => a.id === "tegmc") && data.attribution.some((a: any) => a.id === "tagnt"), "attribution names the expansion table");
    return last.word + " " + last.strongs + " " + last.morph + " = " + last.parse;
  } },
  { name: "M2 tagged_text Genesis 1:1: Hebrew words, prefixes listed as parts, verb stem/tense expansion", run: async (call) => {
    const { data } = await tool(call, "tagged_text", { reference: "Genesis 1:1" });
    const w = data.verses[0].words;
    assert(data.language === "Hebrew/Aramaic" && w.length === 7, "7 words");
    assert(w[0].parts.length === 2 && w[0].parts[0].strongs === "H9003" && w[0].parts[0].morph === "HR" && w[0].parts[0].parse === "Preposition" && w[0].parts[1].strongs === "H7225G" && w[0].parts[1].morph === "HNcfsa", JSON.stringify(w[0]));
    assert(w[1].morph === "HVqp3ms" && /Qal/.test(w[1].parse) && /Third Singular Masculine/.test(w[1].parse), JSON.stringify(w[1]));
    assert(data.attribution.some((a: any) => a.id === "tehmc"), "TEHMC credited");
    return w[1].word + " " + w[1].morph + " = " + w[1].parse;
  } },
  { name: "M3 tagged_text: merged Greek word lists each part; paging; errors", run: async (call) => {
    const { data } = await tool(call, "tagged_text", { reference: "Matthew 2:8" });
    const k = data.verses[0].words.find((x: any) => x.translit === "kagō");
    assert(k && k.parts.length === 2 && k.parts[0].strongs === "G1473" && k.parts[0].morph === "P-1NS" && k.parts[1].strongs === "G2532" && k.parts[1].morph === "CONJ", JSON.stringify(k));
    const { data: big } = await tool(call, "tagged_text", { reference: "Psalm 119" });
    assert(big.returned < big.total && big.next_cursor && JSON.stringify(big.verses).length <= 33_000, "byte budget " + JSON.stringify(big.verses).length);
    const { data: p2 } = await tool(call, "tagged_text", { reference: "Psalm 119", cursor: big.next_cursor });
    assert(p2.verses[0].id === "Ps.119." + (big.returned + 1) && p2.attribution.every((a: any) => !a.url), "continuation");
    const { ok, data: e } = await tool(call, "tagged_text", { reference: "Hezekiah 3:1" });
    assert(!ok && e.error.code === "UNKNOWN_BOOK", JSON.stringify(e));
    const { data: mix } = await tool(call, "tagged_text", { reference: "Malachi 4:6; Matthew 1:1" });
    assert(mix.verses.length === 2 && mix.verses[0].language === "Hebrew/Aramaic" && mix.verses[1].language === "Greek", "mixed languages labelled per verse");
    return "Psalm 119: " + big.returned + "/" + big.total + " verses on page 1";
  } },
  { name: "M4 strongs_occurrences morph filter: genitive forms of G4151; case counts add up to the unfiltered total; words rows with legend", run: async (call) => {
    const { data: all } = await tool(call, "strongs_occurrences", { id: "G4151", translation: "none", limit: 1 });
    let sum = 0; const per: string[] = [];
    for (const c of ["Nominative", "Genitive", "Dative", "Accusative", "Vocative"]) {
      const { ok, data } = await tool(call, "strongs_occurrences", { id: "G4151", morph: { case: c.toLowerCase() }, translation: "none", limit: 1 });
      if (!ok) continue;
      sum += data.total_words; per.push(c[0] + data.total_words);
    }
    assert(all.total_words === 389 && sum === 389, "case counts " + per.join("/") + " vs " + all.total_words);
    const { data: g } = await tool(call, "strongs_occurrences", { id: "G4151", morph: { case: "genitive" }, words: true, limit: 50, translation: "none" });
    assert(g.morph_filter.case === "genitive" && g.total_words < 386 && g.occurrences.every((o: any) => o.words.length >= 1 && o.words.every((w: any) => /Genitive/.test(g.morph_legend[w.morph]))), "genitive only");
    assert(g.occurrences.every((o: any) => o.words.every((w: any) => w.strongs === "G4151G" || w.strongs === "G4151H")), "sense letters shown for a base id");
    assert(g.occurrences.find((o: any) => o.id === "John.3.8")?.words.length === 1 && g.occurrences.find((o: any) => o.id === "John.3.8").words[0].translit === "pneumatos", "John 3:8: only the genitive word (pneumatos), not the nominative pneuma");
    const { data: s } = await tool(call, "strongs_occurrences", { id: "G4151H", morph: { case: "genitive" }, words: true, translation: "none" });
    assert(s.total_verses === 1 && s.occurrences[0].id === "John.3.8" && !("strongs" in s.occurrences[0].words[0]), "sense id + morph: John 3:8 only; sense letter not repeated");
    return "G4151 cases " + per.join("/") + " = " + sum;
  } },
  { name: "M5 strongs_occurrences morph: wildcard code, Hebrew features, edition, default stays compact", run: async (call) => {
    const { data: h } = await tool(call, "strongs_occurrences", { id: "H1254", morph: { stem: "Niphal" }, translation: "none", limit: 2 });
    assert(h.total_words > 5 && h.total_words < 50 && h.morph_filter.stem === "Niphal", "bara Niphal " + h.total_words);
    const { data: c } = await tool(call, "strongs_occurrences", { id: "H1254A", morph_code: "HVqp3ms", translation: "none", limit: 3 });
    assert(c.occurrences[0].id === "Gen.1.1", "HVqp3ms: Gen 1:1 first");
    const { data: tr } = await tool(call, "strongs_occurrences", { id: "G3875", morph_code: "N-*", edition: "tr", translation: "none" });
    assert(tr.total_verses === 5 && tr.total_words === 5, "G3875 N-* in TR");
    const { data: d } = await tool(call, "strongs_occurrences", { id: "G3875", translation: "none" });
    assert(!("morph_filter" in d) && !("morph_legend" in d) && d.occurrences.every((o: any) => !("words" in o)) && JSON.stringify(d).length < 1800, "default response unchanged: " + JSON.stringify(d).length + " B");
    return "bara Niphal " + h.total_words + " words; default G3875 " + JSON.stringify(d).length + " B";
  } },
  { name: "M6 morph filter errors name the valid values; Hebrew has no case", run: async (call) => {
    let r = await tool(call, "strongs_occurrences", { id: "G4151", morph: { case: "genitiv" } });
    assert(!r.ok && r.data.error.code === "INVALID_ARGUMENT" && /Accusative, Dative, Genitive, Nominative, Vocative/.test(r.data.error.message), JSON.stringify(r.data));
    r = await tool(call, "strongs_occurrences", { id: "H7307", morph: { case: "genitive" } });
    assert(!r.ok && /no "case" feature/.test(r.data.error.message), JSON.stringify(r.data));
    r = await tool(call, "strongs_occurrences", { id: "G4151", morph: { colour: "red" } });
    assert(!r.ok && /Unknown morph feature/.test(r.data.error.message) && /case/.test(r.data.error.message), JSON.stringify(r.data));
    r = await tool(call, "strongs_occurrences", { id: "G4151", morph_code: "ZZZ*" });
    assert(!r.ok && /No Greek morphology code matches/.test(r.data.error.message), JSON.stringify(r.data));
    r = await tool(call, "strongs_occurrences", { id: "G4151", words: true, limit: 80 });
    assert(!r.ok && /1 to 50/.test(r.data.error.message), JSON.stringify(r.data));
    r = await tool(call, "strongs_occurrences", { id: "G4151", morph: { function: "Noun", tense: "Present" }, translation: "none" });
    assert(!r.ok && /combines/.test(r.data.error.message), JSON.stringify(r.data));
    return "6 error shapes";
  } },
  { name: "M7 merged Greek words are now indexed under every part (G4057 in Eph 3:20, G2532 in Matt 2:8), each with its own morph", run: async (call) => {
    const { data } = await tool(call, "strongs_occurrences", { id: "G4057", translation: "none" });
    assert(data.total_words === 9 && data.occurrences.some((o: any) => o.id === "Eph.3.20"), "G4057: " + data.total_words);
    const { data: k } = await tool(call, "strongs_occurrences", { id: "G2532", morph_code: "CONJ", words: true, books: ["Matthew"], translation: "none", limit: 50 });
    const m = k.occurrences.find((o: any) => o.id === "Matt.2.8");
    assert(m && m.words.some((w: any) => w.translit === "kagō" && w.morph === "CONJ"), JSON.stringify(m));
    return "ok";
  } },
  { name: "M8 get_passage original:words keeps its five documented fields (morph lives in tagged_text)", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "John 3:8", original: "words" });
    assert(data.verses[0].words.length === 26 && data.verses[0].words.every((x: string) => x.split("|").length <= 5), JSON.stringify(data.verses[0].words[25]));
    const { data: h } = await tool(call, "get_passage", { reference: "Genesis 1:1", original: "words" });
    assert(h.verses[0].words[0].includes("|be./re.Shit|H7225G|in/ beginning") && h.verses[0].words[0].split("|").length === 4, h.verses[0].words[0]);
    return data.verses[0].words[25];
  } },
  { name: "H1 strongs_lookup H7307: Strong's 1890 and the BDB outline as two separately labelled definitions, each with its source in attribution", run: async (call) => {
    const { ok, data } = await tool(call, "strongs_lookup", { id: "H7307" });
    assert(ok && !("definition" in data), "Hebrew has definitions, not a single definition: " + Object.keys(data).join(","));
    const s = data.definitions.strongs, b = data.definitions.bdb;
    assert(s.source === "oshb_strongs" && s.entry === "H7307" && s.definition.startsWith("wind; by resemblance breath") && s.kjv_usage.includes("spirit(-ual)") && s.derivation === "from H7306;" && s.pronunciation === "roo'-akh", JSON.stringify(s));
    assert(b.source === "oshb_bdb" && b.match === "exact" && b.bdb_key === "7307" && b.bdb_id === "t.bk.ab" && b.page === 924 && b.senses.length === 9 && b.senses[8].text.startsWith("spirit of God"), JSON.stringify(b).slice(0, 400));
    const ids = data.attribution.map((a: any) => a.id);
    for (const id of ["tahot", "oshb_strongs", "oshb_bdb", "tbesh_keys"]) assert(ids.includes(id), "attribution " + id);
    assert(data.attribution.find((a: any) => a.id === "oshb_bdb").credit.includes("Open Scriptures Hebrew Bible Project") && data.attribution.find((a: any) => a.id === "oshb_strongs").license.includes("CC BY 4.0"), "credit / license");
    assert(data.notes.some((n: string) => /Hebrew numbering/.test(n)), "versification note");
    const { data: g } = await tool(call, "strongs_lookup", { id: "G4151" });
    assert(g.definition.length > 100 && g.definition_source === "tbesg" && !g.definitions, "Greek keeps its single labelled definition");
    return "strongs: " + s.definition.slice(0, 40) + "...; bdb: " + b.text + " (" + b.senses.length + " senses)";
  } },
  { name: "H2 strongs_lookup H0122a: extended lowercase key matches BDB exactly (H122A -> 122a, H122B -> 122b)", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "H0122a" });
    const b = data.definitions.bdb;
    assert(data.id === "H122A" && b.match === "exact" && b.bdb_key === "122a" && b.bdb_id === "a.bd.ac" && /adj\. red/.test(b.text) && data.definitions.strongs.entry === "H122" && data.definitions.strongs.definition === "rosy", JSON.stringify(data.definitions).slice(0, 500));
    const { data: d } = await tool(call, "strongs_lookup", { id: "H0122b" });
    assert(d.definitions.bdb.match === "exact" && d.definitions.bdb.bdb_key === "122b" && /name of a condiment/.test(d.definitions.bdb.text), JSON.stringify(d.definitions.bdb));
    const { data: m } = await tool(call, "strongs_lookup", { id: "H6213H" });
    assert(m.definitions.bdb.match === "exact" && m.definitions.bdb.bdb_key === "6213a", "TBESH key table maps H6213H to BDB 6213a: " + JSON.stringify(m.definitions.bdb).slice(0, 200));
    return b.text + " | " + d.definitions.bdb.text;
  } },
  { name: "H3 a suffixed STEPBible sense with no BDB split of its own falls back to the number's BDB entry and says so", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "H7307G" });
    const b = data.definitions.bdb;
    assert(b.match === "base_number" && b.bdb_key === "7307" && b.bdb_id === "t.bk.ab", JSON.stringify(b).slice(0, 300));
    assert(data.notes.some((n: string) => /H7307G is a STEPBible sense of H7307; BDB has no split of its own/.test(n)) && data.notes.some((n: string) => /shows the entry for H7307/.test(n)), JSON.stringify(data.notes));
    assert(data.definitions.strongs.entry === "H7307", "Strong's has one entry per number");
    return "H7307G -> match base_number, key 7307";
  } },
  { name: "H4 a bare number that BDB splits (H3588 kiy) lists the splits instead of guessing", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "H3588" });
    const b = data.definitions.bdb;
    assert(b.match === "none" && b.variants.map((v: any) => v.id).join() === "H3588A,H3588B,H3588C" && b.variants[0].key === "3588a" && !b.senses, JSON.stringify(b));
    assert(data.notes.some((n: string) => /BDB divides H3588 into 3 separate entries/.test(n)), JSON.stringify(data.notes));
    const { data: a } = await tool(call, "strongs_lookup", { id: "H3588A" });
    assert(a.definitions.bdb.match === "exact" && a.definitions.bdb.bdb_key === "3588a", "H3588A");
    return b.variants.map((v: any) => v.key + " " + v.index_gloss).join("; ");
  } },
  { name: "H5 BDB outline is truncated like Greek definitions (about 1500 characters, whole senses) and full_definition returns all of it", run: async (call) => {
    const { data } = await tool(call, "strongs_lookup", { id: "H6" });
    const t = data.definitions.bdb;
    assert(t.truncated === true && t.senses_returned < t.senses_total && data.notes.some((n: string) => /truncated to about 1500 characters.*full_definition: true/.test(n)), JSON.stringify({ r: t.senses_returned, t: t.senses_total }));
    const size = (n: any): number => (n.text?.length ?? 0) + (n.senses ?? []).reduce((s: number, x: any) => s + size(x), 0);
    assert(size(t) < 1700, "truncated size " + size(t));
    const { data: f } = await tool(call, "strongs_lookup", { id: "H6", full_definition: true });
    const count = (l: any[] | undefined): number => (l ?? []).reduce((s, x) => s + 1 + count(x.senses), 0);
    assert(!f.definitions.bdb.truncated && count(f.definitions.bdb.senses) === t.senses_total && size(f.definitions.bdb) > size(t) * 2, "full outline");
    const { data: sh } = await tool(call, "strongs_lookup", { id: "H7307" });
    assert(!sh.definitions.bdb.truncated, "short outlines are not truncated");
    return t.senses_returned + " of " + t.senses_total + " senses by default; " + size(f.definitions.bdb) + " chars with full_definition";
  } },
  { name: "H6 every Strong's number H1-H8674 can be looked up; Aramaic and a number the tagged text never uses; H9001 morpheme codes are not Strong's numbers", run: async (call) => {
    const { data: a } = await tool(call, "strongs_lookup", { id: "H2" });
    assert(a.definitions.strongs.language === "Aramaic" && a.definitions.strongs.definition === undefined && /father/.test(a.definitions.strongs.kjv_usage) && /n\.m\. father/.test(a.definitions.bdb.text), JSON.stringify(a.definitions).slice(0, 300));
    const { data: z } = await tool(call, "strongs_lookup", { id: "H8674" });
    assert(z.definitions.strongs.entry === "H8674", "last number");
    const r = await tool(call, "strongs_lookup", { id: "H9001" });
    assert(!r.ok && r.data.error.code === "UNKNOWN_STRONGS", JSON.stringify(r.data));
    return "H2 Aramaic, H8674, H9001 -> UNKNOWN_STRONGS";
  } },
);

import { CHECKS_V05 } from "./checks-v05.ts";
CHECKS.push(...CHECKS_V05);

import { CHECKS_V051 } from "./checks-v051.ts";
CHECKS.push(...CHECKS_V051);
import { CHECKS_V052 } from "./checks-v052.ts";
CHECKS.push(...CHECKS_V052);
import { CHECKS_V053 } from "./checks-v053.ts";
CHECKS.push(...CHECKS_V053);
import { CHECKS_V054 } from "./checks-v054.ts";
CHECKS.push(...CHECKS_V054);
import { CHECKS_V060 } from "./checks-v060.ts";
CHECKS.push(...CHECKS_V060);
import { CHECKS_V061 } from "./checks-v061.ts";
CHECKS.push(...CHECKS_V061);
import { CHECKS_V070 } from "./checks-v070.ts";
CHECKS.push(...CHECKS_V070);
