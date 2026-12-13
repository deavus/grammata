// v0.5.1 acceptance checks (the test user's retest of v0.5.0). Shared by the in-process tests and the HTTP smoke script.
import { tool, type Caller } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

const bare = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}]/gu, "");

export const CHECKS_V051: Check[] = [
  { name: "W1 the closing amen of an epistle is verse text, not part of the TR subscription (all 14 endings, get_passage and tagged_text)", run: async (call) => {
    const ends: [string, string][] = [["Romans 16:27", "Rom.16.27"], ["1 Corinthians 16:24", "1Cor.16.24"], ["2 Corinthians 13:14", "2Cor.13.14"], ["Galatians 6:18", "Gal.6.18"], ["Ephesians 6:24", "Eph.6.24"],
      ["Philippians 4:23", "Phil.4.23"], ["Colossians 4:18", "Col.4.18"], ["1 Thessalonians 5:28", "1Thess.5.28"], ["2 Thessalonians 3:18", "2Thess.3.18"], ["1 Timothy 6:21", "1Tim.6.21"],
      ["2 Timothy 4:22", "2Tim.4.22"], ["Titus 3:15", "Titus.3.15"], ["Philemon 1:25", "Phlm.1.25"], ["Hebrews 13:25", "Heb.13.25"]];
    for (const [ref, id] of ends) {
      const { data } = await tool(call, "get_passage", { reference: ref, original: "text" });
      const o: string = data.verses[0].original;
      const m = o.match(/\{subscription: ([^}]*)\}/);
      assert(m, id + " has no subscription: " + o);
      assert(!bare(m![1]).startsWith("αμην"), id + " subscription starts with amen: " + m![1]);
      assert(bare(m![1]).startsWith("προς"), id + " subscription starts with the pros heading: " + m![1]);
      const { data: t } = await tool(call, "tagged_text", { reference: ref });
      const words: any[] = t.verses[0].words;
      const amen = words.filter((w) => bare(w.word).startsWith("αμην")).pop();
      assert(amen && !amen.subscription, id + " tagged_text marks the amen as subscription");
      assert(words.some((w) => w.subscription), id + " subscription words still marked");
      assert(/Amen/.test(data.verses[0].kjv), id + " KJV prints Amen");
    }
    const { data: c } = await tool(call, "get_passage", { reference: "2 Corinthians 13:14", original: "text" });
    assert(/\{TR: ἀμήν\} \{subscription: πρός/.test(c.verses[0].original), "2 Cor 13:14: " + c.verses[0].original.slice(-160));
    return "14 endings: amen outside the subscription, subscription starts at pros";
  } },
  { name: "W2 topic_lookup search: total_heading_matches and total_label_matches equal the listed results for every query (limit 100)", run: async (call) => {
    let checked = 0;
    for (const q of ["spirit", "Holy Spirit", "holy ghost", "love", "god", "comforter", "spirits", "angel", "spiritual", "king", "faith", "water", "jerusalem", "sin", "prayer"]) {
      const { data } = await tool(call, "topic_lookup", { search: q, limit: 100 });
      const heads = data.heading_matches ?? [], labels = data.label_matches ?? [];
      if (data.total <= 100) {
        assert(data.total_heading_matches === heads.length, q + ": heading total " + data.total_heading_matches + " vs listed " + heads.length);
        assert(data.total_label_matches === labels.length, q + ": label total " + data.total_label_matches + " vs listed " + labels.length);
      } else {
        assert(data.total_heading_matches >= heads.length && data.total_label_matches >= labels.length, q + " totals below listed");
      }
      assert(heads.every((h: any) => h.match !== "entry_label") && labels.every((h: any) => h.match === "entry_label"), q + ": a match is in the wrong list");
      assert(data.total === data.total_heading_matches + data.total_label_matches, q + ": total");
      checked++;
    }
    const { data: s } = await tool(call, "topic_lookup", { search: "spirit", limit: 100 });
    assert(s.heading_matches.some((h: any) => h.topic === "ANGEL (a spirit)" && h.match === "heading_word") && s.total_heading_matches === 4, "ANGEL (a spirit) counted as a heading match");
    // paging: the union of pages lists exactly the totals
    let cursor: string | undefined, h = 0, l = 0, guard = 0;
    do {
      const { data } = await tool(call, "topic_lookup", { search: "god", limit: 40, ...(cursor ? { cursor } : {}) });
      h += (data.heading_matches ?? []).length; l += (data.label_matches ?? []).length; cursor = data.next_cursor;
      if (!cursor) { assert(h === data.total_heading_matches && l === data.total_label_matches, "paged totals: " + h + "/" + data.total_heading_matches + " " + l + "/" + data.total_label_matches); }
    } while (cursor && guard++ < 20);
    return checked + " queries agree; paged 'god' agrees";
  } },
  { name: "W3 Psalm verses after verse 1 carry the superscription offset note when alt numbering differs", run: async (call) => {
    const { data } = await tool(call, "get_passage", { reference: "Psalm 51:11" });
    assert(data.verses[0].alt_numbering.hebrew === "Ps.51.13", JSON.stringify(data.verses[0].alt_numbering));
    assert(data.notes.some((n: string) => /superscription offset/.test(n) && /Ps\.51\.11/.test(n)), JSON.stringify(data.notes));
    const { data: h } = await tool(call, "get_passage", { reference: "Psalm 51:13", versification: "hebrew" });
    assert(h.notes.some((n: string) => /superscription offset/.test(n)), "hebrew input: " + JSON.stringify(h.notes));
    const { data: n } = await tool(call, "get_passage", { reference: "Psalm 23:2" });
    assert(!(n.notes ?? []).some((x: string) => /superscription/.test(x)), "no note for a psalm without a title");
    const { data: v1 } = await tool(call, "get_passage", { reference: "Psalm 51:1" });
    assert(v1.notes.some((x: string) => /Psalm superscription:/.test(x)) && !v1.notes.some((x: string) => /offset/.test(x)), "verse 1 keeps its own note");
    return "ok";
  } },
  { name: "W4 source_flags.see is the repo-relative doc path plus the registry id, and the note is self-contained", run: async (call) => {
    const { data } = await tool(call, "topic_lookup", { topic: "Holy Spirit", limit: 100 });
    const f = data.source_flags[0];
    assert(f.see === "KNOWN-SOURCE-ERRORS.md#" + f.id, f.see);
    assert(f.note.length > 40 && /Luke 12:10/.test(f.note), f.note);
    const { data: t } = await tool(call, "tagged_text", { reference: "1 Chronicles 27:12" });
    assert(t.source_flags[0].see === "KNOWN-SOURCE-ERRORS.md#" + t.source_flags[0].id, JSON.stringify(t.source_flags));
    return f.see;
  } },
  { name: "W5 topic_lookup pages after the first keep the notes and attribution (topic, verse and search modes)", run: async (call) => {
    for (const a of [{ topic: "Holy Spirit", limit: 20 }, { verse: "Psalm 119", limit: 5 }, { search: "love", limit: 5 }] as Record<string, unknown>[]) {
      const { data: p1 } = await tool(call, "topic_lookup", a);
      assert(p1.next_cursor, JSON.stringify(a) + " needs a second page");
      const { data: p2 } = await tool(call, "topic_lookup", { ...a, cursor: p1.next_cursor });
      assert(Array.isArray(p2.notes) && p2.notes.length > 0 && p2.notes.some((n: string) => /1896 editorial classification/.test(n)), JSON.stringify(a) + " page 2 notes: " + JSON.stringify(p2.notes));
      assert(Array.isArray(p2.attribution) && p2.attribution.length > 0 && p2.attribution[0].license, JSON.stringify(a) + " page 2 attribution");
      if (a.topic) assert(p1.notes.filter((n: string) => !/shortened/.test(n)).every((n: string) => p2.notes.includes(n)), "page 2 has every note of page 1");
    }
    return "ok";
  } },
  { name: "W6 strongs_occurrences hint suggests a morph feature the id's words actually have (Hebrew: stem/state/form, never case)", run: async (call) => {
    for (const id of ["H7307", "H430", "H1254", "H1961", "H853", "H3068", "H7225", "G4151", "G3056", "G2532"]) {
      const { data } = await tool(call, "strongs_occurrences", { id, limit: 1, translation: "none" });
      const hint = (data.notes as string[]).find((n) => /Add words: true/.test(n))!;
      const m = hint.match(/morph: \{"(\w+)": "([^"]+)"\}/);
      assert(m, id + " hint has no example: " + hint);
      if (id.startsWith("H")) assert(m![1] !== "case", id + " suggests case: " + hint);
      const { ok, data: f } = await tool(call, "strongs_occurrences", { id, morph: { [m![1]]: m![2] }, limit: 1, translation: "none" });
      assert(ok && f.total_words > 0, id + " suggested filter " + m![1] + "=" + m![2] + " fails or matches nothing: " + JSON.stringify(f).slice(0, 200));
    }
    return "suggested filters all apply and match";
  } },
  { name: "W7 compact tagged_text: the morph slot of a word with several parts holds the slash-joined codes of extra.parts, in order", run: async (call) => {
    for (const ref of ["Genesis 1:1", "Matthew 2:8", "Psalm 119:1"]) {
      const { data } = await tool(call, "tagged_text", { reference: ref, compact: true });
      let multi = 0;
      for (const v of data.verses) for (const w of v.words) {
        if (w[5]?.parts) { multi++; assert(w[4] === w[5].parts.map((p: any[]) => p[1]).join("/") && w[4] !== "", ref + " " + JSON.stringify(w)); }
        else assert(typeof w[4] === "string", "slot");
      }
      assert(multi > 0, ref + " has multi-part words");
    }
    const { data: d } = await tool(call, "tagged_text", { reference: "Genesis 1:1" });
    assert(d.verses[0].words[0].parts && !Array.isArray(d.verses[0].words[0]), "default stays labeled");
    return "ok";
  } },
];
