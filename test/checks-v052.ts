// v0.5.2 acceptance checks (the test user's retest of v0.5.1). Shared by the in-process tests and the HTTP smoke script.
import { tool, type Caller } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

const supNotes = (d: any): string[] => (d.notes ?? []).filter((n: string) => /Psalm superscription/.test(n));

export const CHECKS_V052: Check[] = [
  { name: "X1 superscription note only where the psalm's Hebrew numbering actually differs, worded with the real offset (all 150 psalms)", run: async (call) => {
    let withOffset = 0, without = 0;
    const bad: string[] = [];
    for (let p = 1; p <= 150; p++) {
      const { data: d } = await tool(call, "get_passage", { reference: "Psalm " + p });
      const vs: any[] = d.verses;
      // offset of the psalm: from verse 1's Hebrew span, or from any later verse whose Hebrew number differs
      let off = 0;
      for (const v of vs) {
        const h: string | undefined = v.alt_numbering?.hebrew;
        if (!h) continue;
        const ev = Number(v.id.split(".")[2]);
        const parts = h.split("-");
        const first = Number(parts[0].split(".").pop()), last = Number(parts[parts.length - 1].split(".").pop());
        const o = ev === 1 ? (parts.length > 1 && first === 1 ? last - 1 : 0) : first - ev;
        if (o > 0) off = Math.max(off, o);
      }
      const notes = supNotes(d);
      if (off) {
        withOffset++;
        if (!notes.length) bad.push("Ps " + p + " has offset " + off + " but no note");
        for (const n of notes) {
          const m = n.match(/run (\d+) higher/);
          if (!m || Number(m[1]) !== off) bad.push("Ps " + p + " offset " + off + " but note says " + (m ? m[1] : "?"));
          if (/1 or 2/.test(n)) bad.push("Ps " + p + " note still says 1 or 2");
        }
      } else {
        without++;
        if (notes.length) bad.push("Ps " + p + " has no offset but carries a superscription note");
      }
      // verse level: each verse 1 is noted iff it has alt_numbering
      const { data: v1 } = await tool(call, "get_passage", { reference: "Psalm " + p + ":1" });
      const hasAlt = !!v1.verses[0].alt_numbering?.hebrew;
      if (hasAlt !== (supNotes(v1).length > 0)) bad.push("Ps " + p + ":1 alt=" + hasAlt + " note=" + (supNotes(v1).length > 0));
    }
    assert(!bad.length, bad.slice(0, 8).join("; "));
    for (const p of [23, 24, 100, 110]) {
      const { data } = await tool(call, "get_passage", { reference: "Psalm " + p + ":1" });
      assert(!data.verses[0].alt_numbering && !supNotes(data).length, "Ps " + p + ":1 still noted");
    }
    const { data: h } = await tool(call, "get_passage", { reference: "Psalm 23:2", versification: "hebrew" });
    assert(h.verses[0].id === "Ps.23.2" && !supNotes(h).length, "hebrew Ps 23:2");
    // a descending ;-list used to lose alt_numbering (and so the note)
    const { data: dl } = await tool(call, "get_passage", { reference: "Psalm 23; Psalm 3" });
    assert(dl.verses.find((v: any) => v.id === "Ps.3.1").alt_numbering?.hebrew === "Ps.3.1-2" && supNotes(dl).some((n) => /Ps\.3\.1 /.test(n)), "descending list: " + JSON.stringify(supNotes(dl)));
    return withOffset + " psalms with an offset carry the note with the real offset; " + without + " without an offset carry none";
  } },
  { name: "X2 Titus 3:15 subscription: STEPBible's G3109 tag on the last Krētōn is kept and flagged", run: async (call) => {
    const id = "tagnt-titus-3-15-kreton-mistagged";
    const { data: t } = await tool(call, "tagged_text", { reference: "Titus 3:15" });
    const kr = t.verses[0].words.filter((w: any) => w.translit === "Krētōn");
    assert(kr.length === 2 && kr[0].strongs === "G2912" && kr[1].strongs === "G3109", "kept as tagged: " + JSON.stringify(kr.map((w: any) => w.strongs)));
    for (const [n, a] of [["tagged_text", { reference: "Titus 3:15" }], ["get_passage", { reference: "Titus 3:15", original: "words" }], ["get_passage", { reference: "Titus 3:15", original: "text" }], ["strongs_occurrences", { id: "G3109" }]] as [string, any][]) {
      const { data } = await tool(call, n, a);
      const f = (data.source_flags ?? []).find((x: any) => x.id === id);
      assert(f && f.see === "KNOWN-SOURCE-ERRORS.md#" + id && f.verse === "Titus.3.15", n + " flag: " + JSON.stringify(data.source_flags));
    }
    const { data: g } = await tool(call, "strongs_occurrences", { id: "G2912" });
    assert(!(g.source_flags ?? []).some((x: any) => x.id === id), "G2912 not flagged");
    const { data: o } = await tool(call, "get_passage", { reference: "Titus 3:15" });
    assert(!o.source_flags, "no flag on translation-only text");
    return "STEPBible mistag kept, flagged in 4 places";
  } },
  { name: "X3 topic_lookup search always returns heading_matches and label_matches arrays, empty included", run: async (call) => {
    for (const q of ["Holy Ghost", "zzzzqq", "spirit", "comforter", "love"]) {
      let cursor: string | undefined; let pages = 0;
      do {
        const { data } = await tool(call, "topic_lookup", { search: q, limit: 20, ...(cursor ? { cursor } : {}) });
        assert(Array.isArray(data.heading_matches) && Array.isArray(data.label_matches), q + " page " + pages + ": " + Object.keys(data).join(","));
        cursor = data.next_cursor; pages++;
      } while (cursor && pages < 20);
    }
    const { data } = await tool(call, "topic_lookup", { search: "Holy Ghost" });
    assert(data.total_label_matches === 0 && data.label_matches.length === 0, "Holy Ghost");
    const { data: v } = await tool(call, "topic_lookup", { verse: "Obadiah 1:5" });
    assert(Array.isArray(v.topics), "verse topics");
    const { data: x } = await tool(call, "cross_references", { reference: "John 3:16" });
    assert(Array.isArray(x.refs), "refs");
    const { data: s } = await tool(call, "search_text", { query: "zzzzqqq" });
    assert(Array.isArray(s.results), "results");
    return "arrays present on every page";
  } },
];
