// v0.6.1 acceptance checks: dictionary_lookup (Easton 1897, ISBE 1915) and the opt-in Thayer entry. Shared by the in-process tests and the HTTP smoke script.
import { tool } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }
const bytes = (d: unknown) => new TextEncoder().encode(JSON.stringify(d)).length;

export const CHECKS_V061: Check[] = [
  { name: "D0 paged article: the last page of a split article says complete true when it reaches the end (ISBE SABBATH page 2), and page 1 says complete false with next_cursor", run: async (call) => {
    const p1 = (await tool(call, "dictionary_lookup", { term: "SABBATH", dictionary: "isbe" })).data;
    assert(p1.articles[0].complete === false && p1.next_cursor, JSON.stringify({ c: p1.articles[0].complete, n: p1.next_cursor }));
    const p2 = (await tool(call, "dictionary_lookup", { term: "SABBATH", dictionary: "isbe", cursor: p1.next_cursor })).data;
    const a = p2.articles[0];
    assert(!p2.next_cursor && a.complete === true && a.text_range.to === a.text_range.of, JSON.stringify({ next: p2.next_cursor, c: a.complete, r: a.text_range }));
    return "page 1 complete false + cursor; page 2 ends at " + a.text_range.to + "/" + a.text_range.of + " with complete true";
  } },
  { name: "D1 dictionary_lookup with no argument lists both works with article counts", run: async (call) => {
    const d = (await tool(call, "dictionary_lookup", {})).data;
    const n = Object.fromEntries(d.dictionaries.map((x: any) => [x.dictionary, x.articles]));
    assert(n.easton === 3963 && n.isbe === 9349, JSON.stringify(n));
    assert(d.attribution.length === 2 && d.attribution.every((a: any) => a.license === "Public Domain" && a.url && a.credit), JSON.stringify(d.attribution));
    return "easton " + n.easton + ", isbe " + n.isbe;
  } },
  { name: "D2 term Nethinim: Easton and ISBE articles verbatim, labelled, with attribution for both", run: async (call) => {
    const { ok, data } = await tool(call, "dictionary_lookup", { term: "nethinim" });
    assert(ok && data.total_matches === 2, JSON.stringify(data).slice(0, 300));
    const [e, i] = data.articles;
    assert(e.dictionary === "easton" && e.headword === "Nethinim" && e.complete === true && e.text.startsWith("The name given to the hereditary temple servants") && e.text.includes("(Ezra 2:70; 7:7, 24; 8:20, etc.)"), e.text.slice(0, 120));
    assert(i.dictionary === "isbe" && i.headword === "NETHINIM" && i.text.startsWith("neth'-i-nim (nethinim, \"given\";") && i.source.includes("1915"), i.text.slice(0, 120));
    assert(data.attribution.map((a: any) => a.id).sort().join() === "easton,isbe", JSON.stringify(data.attribution.map((a: any) => a.id)));
    assert(bytes(data) <= 32768, "bytes " + bytes(data));
    return "Easton " + e.characters + " chars, ISBE " + i.characters + " chars";
  } },
  { name: "D3 term forms: numbered \"Amos (2)\", combined headword \"swaddling band\", dictionary filter, brief opening", run: async (call) => {
    const a = (await tool(call, "dictionary_lookup", { term: "amos (2)" })).data;
    assert(a.total_matches === 1 && a.articles[0].headword === "AMOS (2)" && /Luke's genealogy/.test(a.articles[0].text), JSON.stringify(a.matches));
    const s = (await tool(call, "dictionary_lookup", { term: "Swaddling-band", detail: "brief" })).data;
    assert(s.total === 1 && s.results[0].headword === "SWADDLE; SWADDLING-BAND" && s.results[0].opening.startsWith("swod'"), JSON.stringify(s.results));
    const e = (await tool(call, "dictionary_lookup", { term: "Amos", dictionary: "easton", detail: "brief" })).data;
    assert(e.total === 1 && e.results[0].dictionary === "easton" && e.attribution.length === 1 && e.attribution[0].id === "easton", JSON.stringify(e.results.map((r: any) => r.headword)));
    const all = (await tool(call, "dictionary_lookup", { term: "Amos", detail: "brief" })).data;
    assert(all.results.map((r: any) => r.headword).join("|") === "Amos|AMOS (1)|AMOS (2)", JSON.stringify(all.results.map((r: any) => r.headword)));
    return "AMOS (2), SWADDLE; SWADDLING-BAND, Easton-only filter";
  } },
  { name: "D4 unknown headword is UNKNOWN_TERM with near headwords; misspelling points to search; bad arguments are INVALID_ARGUMENT", run: async (call) => {
    const u = await tool(call, "dictionary_lookup", { term: "Abraha" });
    assert(!u.ok && u.data.error.code === "UNKNOWN_TERM" && /Easton: Abraham/.test(u.data.error.message) && /ISBE: ABRAHAM/.test(u.data.error.message), JSON.stringify(u.data));
    const m = await tool(call, "dictionary_lookup", { term: "Nethinimm" });
    assert(!m.ok && m.data.error.code === "UNKNOWN_TERM" && m.data.error.suggestions.some((s: string) => /search/.test(s)), JSON.stringify(m.data));
    for (const args of [{ term: "Abraham", search: "x" }, { search: "x", detail: "full" }, { term: "Abraham", detail: "snippet" }, { term: "Abraham", dictionary: "nave" }, { term: "Abraham", detail: "huge" }]) {
      const r = await tool(call, "dictionary_lookup", args);
      assert(!r.ok && r.data.error.code === "INVALID_ARGUMENT", JSON.stringify(args) + " " + JSON.stringify(r.data));
    }
    const c = await tool(call, "dictionary_lookup", { term: "Nethinim", cursor: "!!!" });
    assert(!c.ok && c.data.error.code === "INVALID_CURSOR", JSON.stringify(c.data));
    return "UNKNOWN_TERM, INVALID_ARGUMENT x5, INVALID_CURSOR";
  } },
  { name: "D5 a 73,929-character ISBE article pages within 32,768 bytes and the pages join back to the whole article length", run: async (call) => {
    let cursor: string | undefined, pages = 0, max = 0, len = 0, prevEnd = 0, midCut = false;
    do {
      const { ok, data } = await tool(call, "dictionary_lookup", { term: "BIBLE, THE", dictionary: "isbe", ...(cursor ? { cursor } : {}) });
      assert(ok, JSON.stringify(data).slice(0, 300));
      max = Math.max(max, bytes(data));
      const art = data.articles[0];
      assert(art.characters === 73929 && art.headword === "BIBLE, THE", "page " + pages);
      assert(data.attribution.some((x: any) => x.id === "isbe") && (!cursor || data.attribution[0].attribution === undefined), "attribution names ISBE on every page");
      if (pages) assert(art.text_range.from >= prevEnd, "range " + JSON.stringify(art.text_range));
      len += art.text.length + (pages && !midCut ? 2 : pages ? 1 : 0);
      prevEnd = art.text_range?.to ?? art.characters; midCut = !!art.cut_mid_paragraph;
      cursor = data.next_cursor; pages++;
    } while (cursor && pages < 8);
    assert(!cursor && pages >= 3 && max <= 32768, pages + " pages, max " + max);
    assert(len === 73929, "joined length " + len);
    return pages + " pages, max " + max + " bytes, joined " + len + " chars";
  } },
  { name: "D6 search: tabernacle curtains finds Taches and CLASPS; snippets mark the match; alphabetical order; phrase; paging", run: async (call) => {
    const s = (await tool(call, "dictionary_lookup", { search: "tabernacle curtains", detail: "snippet", limit: 5 })).data;
    assert(s.total > 20 && s.returned === 5 && s.next_cursor && s.results.every((r: any) => /«/.test(r.snippet)), JSON.stringify(s.results).slice(0, 300));
    const heads = (await tool(call, "dictionary_lookup", { search: "tabernacle curtains", limit: 40 })).data.results.map((r: any) => r.headword);
    assert(heads.includes("Taches") && heads.includes("CLASPS"), heads.join(","));
    const e = (await tool(call, "dictionary_lookup", { search: "circumcis*", dictionary: "easton", order: "alphabetical", limit: 50 })).data;
    assert(e.results.length > 3 && e.results.every((r: any) => r.dictionary === "easton"), JSON.stringify(e.results.map((r: any) => r.headword)));
    const p = (await tool(call, "dictionary_lookup", { search: "temple servants", match: "phrase", dictionary: "easton" })).data;
    assert(p.results.some((r: any) => r.headword === "Nethinim"), JSON.stringify(p.results.map((r: any) => r.headword)));
    const p2 = (await tool(call, "dictionary_lookup", { search: "tabernacle curtains", limit: 5, cursor: s.next_cursor })).data;
    assert(p2.results.length === 5 && !p2.results.some((r: any) => s.results.some((x: any) => x.headword === r.headword)), "page 2");
    const z = (await tool(call, "dictionary_lookup", { search: "qqzzxx" })).data;
    assert(z.total === 0 && z.notes.some((n: string) => /No article matched/.test(n)), JSON.stringify(z.notes));
    return "total " + s.total + "; Taches + CLASPS present";
  } },
  { name: "D7 verse: Genesis 22:2 lists Moriah and Burnt offering; Romans 8:15 lists Adoption and Abba; a whole-chapter citation needs the whole chapter", run: async (call) => {
    const g = (await tool(call, "dictionary_lookup", { verse: "Genesis 22:2", limit: 100 })).data;
    const gh = g.results.map((r: any) => r.dictionary + ":" + r.headword);
    assert(g.total >= 8 && gh.includes("easton:Moriah") && gh.includes("easton:Burnt offering") && g.results.every((r: any) => r.opening && r.characters), gh.join(","));
    const r15 = (await tool(call, "dictionary_lookup", { verse: "Romans 8:15", limit: 100 })).data.results.map((r: any) => r.headword);
    assert(r15.includes("Adoption") && r15.includes("Abba"), r15.join(","));
    const v28 = (await tool(call, "dictionary_lookup", { verse: "Romans 8:28", limit: 100 })).data;
    assert(!v28.results.some((r: any) => r.headword === "Fellowship"), "Fellowship cites only Rom. 8 as a whole chapter");
    const ch = (await tool(call, "dictionary_lookup", { verse: "Romans 8", limit: 100 })).data;
    assert(ch.results.some((r: any) => r.headword === "Fellowship") && ch.total > 100 && ch.results[0].cites, "chapter " + ch.total);
    const one = (await tool(call, "dictionary_lookup", { verse: "Rom 8:15", dictionary: "easton", limit: 100 })).data;
    assert(one.results.every((r: any) => r.dictionary === "easton") && one.attribution.length === 1, "filter");
    assert(g.notes.some((n: string) => /Continuation references/.test(n)), "limits are stated");
    const big = await tool(call, "dictionary_lookup", { verse: "Romans 8", limit: 100 });
    assert(bytes(big.data) <= 32768 && big.data.next_cursor && big.data.returned < 100, "fit " + bytes(big.data) + " returned " + big.data.returned);
    return "Gen 22:2 " + g.total + " articles; Rom 8 " + ch.total + "; 100-result request trimmed to " + big.data.returned;
  } },
  { name: "D8 dictionary_lookup annotations and schema: read-only, three mutually exclusive modes", run: async (call) => {
    const t = (await call("tools/list", {})).result.tools.find((x: any) => x.name === "dictionary_lookup");
    assert(t && t.annotations.readOnlyHint === true && t.annotations.openWorldHint === false, "annotations");
    for (const k of ["term", "search", "verse", "dictionary", "detail", "match", "order", "limit", "cursor", "versification"]) assert(t.inputSchema.properties[k], k);
    assert(/Easton/.test(t.description) && /ISBE|International Standard/.test(t.description) && /does not interpret/.test(t.description), "description");
    const s = (await call("tools/list", {})).result.tools.find((x: any) => x.name === "strongs_lookup");
    assert(s.inputSchema.properties.thayer.type === "boolean" && /Ask for it when/.test(s.inputSchema.properties.thayer.description), "thayer parameter documents when to ask for it");
    return "ok";
  } },
];
