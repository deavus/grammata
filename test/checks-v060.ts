// v0.6.0 acceptance checks: SBLGNT apparatus (textual_variants), Westminster Standards (confession_lookup), Thayer in strongs_lookup,
// the G4309 known-error flag and cross_references "from" on single-verse requests. Shared by the in-process tests and the HTTP smoke script.
import { tool } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

export const CHECKS_V060: Check[] = [
  { name: "V1 textual_variants Romans 8:1: SBLGNT text and the RP addition, verbatim, with sigla and CC BY attribution", run: async (call) => {
    const { ok, data } = await tool(call, "textual_variants", { reference: "Romans 8:1" });
    assert(ok, JSON.stringify(data));
    const v = data.verses[0];
    assert(v.id === "Rom.8.1" && v.text.startsWith("Οὐδὲν ἄρα νῦν κατάκριμα"), "text: " + v.text);
    assert(v.variants.length === 1 && v.variants[0] === "Ἰησοῦ WH Treg NA28 ] + μὴ κατὰ σάρκα περιπατοῦσιν ἀλλὰ κατὰ πνεῦμα RP", "entry: " + JSON.stringify(v.variants));
    assert(data.sigla.RP && data.sigla.WH && data.sigla.NA28 && !data.sigla.TR, "sigla only for editions used: " + Object.keys(data.sigla));
    const at = data.attribution.find((x: any) => x.id === "sblgnt");
    assert(at && at.license === "CC BY 4.0" && /Society of Biblical Literature/.test(at.credit), "attribution: " + JSON.stringify(data.attribution));
    return "1 entry, sigla " + Object.keys(data.sigla).join(",");
  } },
  { name: "V2 textual_variants numbering: SBLGNT 2 Cor 13:13 is KJV 13:14; Matt 17:21 is not in the SBLGNT and its entry sits on 17:20; 3 John 1:15 (greek) is KJV 1:14", run: async (call) => {
    const a = (await tool(call, "textual_variants", { reference: "2 Corinthians 13:12-14", text: false })).data;
    const v14 = a.verses.find((x: any) => x.id === "2Cor.13.14");
    assert(v14 && v14.sblgnt_ref === "2Cor.13.13" && JSON.stringify(a.not_in_sblgnt) === '["2Cor.13.13"]', JSON.stringify(a.verses) + JSON.stringify(a.not_in_sblgnt));
    const b = (await tool(call, "textual_variants", { reference: "Matthew 17:20-21", text: false })).data;
    assert(JSON.stringify(b.not_in_sblgnt) === '["Matt.17.21"]' && b.verses[0].variants.some((e: string) => e.includes("+ 21 Τοῦτο δὲ τὸ γένος")), JSON.stringify(b));
    const c = (await tool(call, "textual_variants", { reference: "3 John 1:15", versification: "greek" })).data;
    assert(c.verses.length === 1 && c.verses[0].id === "3John.1.14" && c.verses[0].sblgnt_ref === "3John.1.15", JSON.stringify(c.verses));
    return "2Cor.13.13->13.14, Matt.17.21 omitted, 3John.1.15->1.14";
  } },
  { name: "V3 textual_variants: OT reference is INVALID_ARGUMENT; Mark 16 pages within 32,768 bytes; only_variants filters", run: async (call) => {
    const ot = await tool(call, "textual_variants", { reference: "Genesis 1:1" });
    assert(!ot.ok && ot.data.error.code === "INVALID_ARGUMENT" && /New Testament only/.test(ot.data.error.message), JSON.stringify(ot.data));
    let cursor: string | undefined, pages = 0, verses = 0, max = 0;
    do { const r = await tool(call, "textual_variants", { reference: "Mark 16", ...(cursor ? { cursor } : {}) }); max = Math.max(max, r.bytes); verses += r.data.returned; cursor = r.data.next_cursor; pages++; } while (cursor && pages < 10);
    assert(max <= 32768 && verses === 20, "Mark 16: " + verses + " verses, max " + max + " bytes");
    const o = (await tool(call, "textual_variants", { reference: "Romans 8", only_variants: true, text: false })).data;
    assert(o.verses.every((x: any) => x.variants.length) && o.total_verses === o.verses_with_variants && o.total_verses < 39, JSON.stringify([o.total_verses, o.verses_with_variants]));
    return "Mark 16: " + pages + " page(s), max " + max + " bytes; Romans 8 verses with variants " + o.total_verses;
  } },
  { name: "V4 confession_lookup: WSC Q1 verbatim, WCF 1.6 with proofs, WLC Q1 proofs, contents, errors", run: async (call) => {
    const q1 = (await tool(call, "confession_lookup", { document: "wsc", section: "1" })).data;
    assert(q1.results[0].answer === "Man's chief end is to glorify God, and to enjoy him for ever.", JSON.stringify(q1.results[0]));
    const s = (await tool(call, "confession_lookup", { document: "Westminster Confession", section: "1.6" })).data;
    const r = s.results[0];
    assert(r.section === "1.6" && r.chapter_title === "Of the Holy Scripture" && r.proofs?.length && /\[\d+\]/.test(r.text_with_proof_marks), JSON.stringify(r).slice(0, 300));
    const l = (await tool(call, "confession_lookup", { document: "wlc", section: "1" })).data.results[0];
    assert(l.proofs[0].n === "1" && JSON.stringify(l.proofs[0].refs) === '["Rom.11.36","1Cor.10.31"]', JSON.stringify(l.proofs));
    const toc = (await tool(call, "confession_lookup", { document: "wcf" })).data;
    assert(toc.chapters.length === 33 && toc.chapters[9].title === "Of Effectual Calling", "toc " + toc.chapters.length);
    const bad = await tool(call, "confession_lookup", { document: "belgic" });
    assert(!bad.ok && bad.data.error.code === "INVALID_ARGUMENT", JSON.stringify(bad.data));
    const two = await tool(call, "confession_lookup", { document: "wcf", section: "1", search: "grace" });
    assert(!two.ok && two.data.error.code === "INVALID_ARGUMENT", JSON.stringify(two.data));
    assert(s.attribution[0].id === "westminster" && /Public Domain/.test(s.attribution[0].license), JSON.stringify(s.attribution));
    return "WSC 1, WCF 1.6 (" + r.proofs.length + " proofs), WLC 1, 33 chapters";
  } },
  { name: "V5 confession_lookup verse and search: Romans 8:28 is a proof text of WCF 3.6 and 5.7; 'effectual calling' finds WCF 10", run: async (call) => {
    const v = (await tool(call, "confession_lookup", { verse: "Romans 8:28" })).data;
    const secs = v.results.map((x: any) => x.document + " " + (x.section ?? x.question_number));
    assert(secs.includes("WCF 3.6") && secs.includes("WCF 5.7") && v.results.every((x: any) => x.matched_proofs?.length), secs.join(", "));
    const s = (await tool(call, "confession_lookup", { search: "effectual calling", document: "wcf" })).data;
    assert(s.total >= 1 && s.results.every((x: any) => x.document === "WCF") && s.results.some((x: any) => x.chapter === 10), JSON.stringify(s.results.map((x: any) => x.section)));
    return "Rom 8:28 -> " + secs.join(", ");
  } },
  { name: "V6 strongs_lookup Thayer is opt-in (thayer: true): G4309 carries thayer (Rom 8:29) and the TBESG Rom 8:26 known-error flag; G1909 truncates; H7307 has none", run: async (call) => {
    const g0 = (await tool(call, "strongs_lookup", { id: "G4309" })).data;
    assert(!("thayer" in g0) && g0.thayer_hint?.available === true && /thayer: true/.test(g0.thayer_hint.how) && !g0.attribution.some((x: any) => x.id === "thayer") && !(g0.notes ?? []).some((n: string) => /Thayer/.test(n)), "default is opt-out with a hint: " + JSON.stringify(g0.thayer_hint));
    const bad = await tool(call, "strongs_lookup", { id: "G4309", thayer: "yes" });
    assert(!bad.ok && bad.data.error.code === "INVALID_ARGUMENT", JSON.stringify(bad.data));
    const g = (await tool(call, "strongs_lookup", { id: "G4309", thayer: true })).data;
    assert(g.thayer?.source === "thayer" && g.thayer.headword.normalize("NFC").startsWith("προορίζω".normalize("NFC")) && /Rom 8:29/.test(g.thayer.definition), JSON.stringify(g.thayer));
    assert(JSON.stringify(g.definition_flags) === '["tbesg-g4309-rom-8-26"]' && g.source_flags?.[0]?.id === "tbesg-g4309-rom-8-26" && g.source_flags[0].see === "KNOWN-SOURCE-ERRORS.md#tbesg-g4309-rom-8-26", JSON.stringify(g.source_flags));
    assert(/Rom\.8:26/.test(g.definition), "definition still as printed");
    assert(g.attribution.some((x: any) => x.id === "thayer" && /CC0/.test(x.license)), JSON.stringify(g.attribution.map((x: any) => x.id)));
    const e = (await tool(call, "strongs_lookup", { id: "G1909", thayer: true })).data;
    assert(e.thayer.truncated === true && e.thayer.full_length > 30000 && e.thayer.definition.length <= 1600, "G1909 " + e.thayer.definition.length);
    const ef = (await tool(call, "strongs_lookup", { id: "G1909", thayer: true, full_definition: true })).data;
    assert(ef.thayer.definition.length === e.thayer.full_length && !ef.thayer.truncated, "full " + ef.thayer.definition.length);
    const sense = (await tool(call, "strongs_lookup", { id: "G4151G", thayer: true })).data;
    assert(sense.thayer?.strongs === "G4151" && sense.notes.some((n: string) => /keyed to plain Strong's numbers/.test(n)), "sense " + JSON.stringify(sense.thayer?.strongs));
    const h = (await tool(call, "strongs_lookup", { id: "H7307", thayer: true })).data;
    assert(!("thayer" in h) && !("thayer_hint" in h) && !h.attribution.some((x: any) => x.id === "thayer"), "H7307 has no thayer");
    return "G4309 thayer + flag; G1909 " + e.thayer.full_length + " chars";
  } },
  { name: "V7 cross_references Romans 8:3: every reference carries from (single-verse requests too)", run: async (call) => {
    const d = (await tool(call, "cross_references", { reference: "Romans 8:3", limit: 5 })).data;
    assert(d.from === "Rom.8.3" && d.refs.length === 5 && d.refs.every((r: any) => r.from === "Rom.8.3"), JSON.stringify(d.refs));
    return "5 refs with from";
  } },
];
