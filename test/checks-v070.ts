// v0.7.0 acceptance checks: commentary, commentary_search, commentary_works (tags and filters) and cross_references per_verse. Shared by the in-process tests and the HTTP smoke script.
import { tool } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }
const bytes = (d: unknown) => new TextEncoder().encode(JSON.stringify(d)).length;
const IDS = ["jfb", "mhc", "barnes", "clarke", "scofield"];

export const CHECKS_V070: Check[] = [
  { name: "K10 commentary max_chars: long entries are excerpted with truncated + continue_cursor, continue_cursor reads on, and the pieces rejoin the full text", run: async (call) => {
    const d = (await tool(call, "commentary", { reference: "Matthew 12:1-8", authors: ["mhc"], max_chars: 1500 })).data;
    const e = d.entries.find((x: any) => x.range === "Matt.12.1-13");
    assert(e && e.truncated === true && e.continue_cursor && e.text.length <= 1500 && e.characters > 19000 && e.text_range.from === 0, JSON.stringify(d.entries.map((x: any) => [x.range, x.text.length, x.truncated])));
    assert(d.notes.some((n: string) => /excerpted/.test(n)), "note");
    let text = e.text, cur = e.continue_cursor, steps = 0, end = e.text_range.to;
    while (cur && steps < 30) {
      const c = (await tool(call, "commentary", { reference: "Matthew 12:1-8", authors: ["mhc"], max_chars: 1500, cursor: cur })).data;
      const x = c.entries[0];
      assert(x.n === e.n && x.text_range.from >= end && x.text_range.from <= end + 2, "continuation starts where the previous piece ended (a paragraph break between them is skipped): " + JSON.stringify(x.text_range) + " vs " + end);
      text += (text.endsWith("\n") || x.text.startsWith("\n") ? "" : "") + x.text; end = x.text_range.to; cur = x.continue_cursor; steps++;
      if (!x.truncated) break;
    }
    const full = (await tool(call, "commentary", { reference: "Matthew 12:1-8", authors: ["mhc"] })).data;
    let whole = "", cursor: string | undefined;
    do { const p = (await tool(call, "commentary", { reference: "Matthew 12:1-8", authors: ["mhc"], ...(cursor ? { cursor } : {}) })).data; for (const y of p.entries) if (y.range === "Matt.12.1-13") whole += y.text; cursor = p.next_cursor; } while (cursor);
    const squash = (t: string) => t.replace(/\s+/g, "");
    assert(squash(text) === squash(whole) && whole.length > 19000, "rejoined " + text.length + " vs full " + whole.length);
    const bad = await tool(call, "commentary", { reference: "John 3:16", max_chars: 10 });
    assert(!bad.ok && bad.data.error.code === "INVALID_ARGUMENT", "max_chars 10");
    const plain = (await tool(call, "commentary", { reference: "Matthew 12:1-8", authors: ["mhc"] })).data;
    assert(!plain.entries.some((x: any) => x.truncated), "no truncated flag without max_chars");
    return steps + 1 + " pieces of " + whole.length + " characters rejoined";
  } },
  { name: "K1 commentary_works: five works, entry counts, attribution, tags on three axes each with a source and basis", run: async (call) => {
    const d = (await tool(call, "commentary_works", {})).data;
    assert(d.works.map((w: any) => w.id).join() === IDS.join(), JSON.stringify(d.works.map((w: any) => w.id)));
    const n = Object.fromEntries(d.works.map((w: any) => [w.id, w.entries]));
    assert(n.jfb === 16945 && n.mhc === 5357 && n.barnes === 7457 && n.clarke === 22077 && n.scofield === 3214, JSON.stringify(n));
    for (const w of d.works) {
      assert(w.author && w.year && w.scope, w.id + " missing author/year/scope");
      for (const ax of ["soteriology", "eschatology", "tradition"]) {
        const t = w.tags[ax];
        assert(t && t.value && t.source.length > 20 && ["denomination", "own-text", "secondary", "biographical"].includes(t.basis), w.id + "." + ax + ": " + JSON.stringify(t));
      }
    }
    const v = (id: string, ax: string) => JSON.stringify(d.works.find((w: any) => w.id === id).tags[ax].value);
    assert(v("clarke", "soteriology") === '"arminian"' && v("mhc", "soteriology") === '"calvinist"' && v("barnes", "soteriology") === '"calvinist"' && v("scofield", "eschatology") === '"dispensational-premillennial"' && v("clarke", "tradition") === '["methodist"]', "tag values");
    const jfb = d.works.find((w: any) => w.id === "jfb").tags;
    assert(jfb.eschatology.value === "mixed" && jfb.eschatology.contributors.length === 2 && jfb.tradition.value.join() === "presbyterian,anglican", JSON.stringify(jfb.eschatology));
    assert(d.attribution.length === 5 && d.attribution.every((a: any) => a.license && a.url && a.credit), JSON.stringify(d.attribution.map((a: any) => a.id)));
    assert(/neither endorses/.test(d.notes.join(" ")) && /unstated/.test(d.notes.join(" ")), "notes");
    return IDS.map((i) => i + " " + n[i]).join(", ");
  } },
  { name: "K2 commentary outline Ephesians 6:10-20: entries from all five works labelled with work, year and range; Barnes covers NT only", run: async (call) => {
    const d = (await tool(call, "commentary", { reference: "Ephesians 6:10-20", detail: "outline" })).data;
    for (let c = d.next_cursor; c;) { const p = (await tool(call, "commentary", { reference: "Ephesians 6:10-20", detail: "outline", cursor: c })).data; d.entries.push(...p.entries); c = p.next_cursor; } // outline pages hold at most 20 entries since v0.7.1
    const w = new Set(d.entries.map((e: any) => e.work));
    assert(["jfb", "mhc", "barnes", "clarke"].every((x) => w.has(x)), [...w].join());
    assert(d.entries.every((e: any) => /\(\d{4}(-\d{4})?\)$/.test(e.source) && e.range && e.opening), "labels");
    assert(d.excluded_works === undefined, "nothing is excluded by default");
    assert(d.attribution.length === w.size && bytes(d) <= 32768, "attribution/bytes");
    const o = (await tool(call, "commentary", { reference: "Genesis 1:1", authors: ["barnes", "jfb"], detail: "outline" })).data;
    assert(o.works_without_entries.some((x: any) => x.work === "barnes" && /New Testament only/.test(x.reason)), JSON.stringify(o.works_without_entries));
    return d.entries.length + " entries from " + [...w].join(",");
  } },
  { name: "K3 commentary full text is verbatim and consistent with the outline; a chapter pages within 32 KB and the cursor chain covers every entry once", run: async (call) => {
    const out = (await tool(call, "commentary", { reference: "Ephesians 6:11", authors: ["jfb"], detail: "outline" })).data;
    const full = (await tool(call, "commentary", { reference: "Ephesians 6:11", authors: ["jfb"] })).data;
    assert(full.entries.length === out.entries.length && full.entries[0].text.startsWith(out.entries[0].opening.replace(/ \.\.\.$/, "").slice(0, 60)), "outline/full mismatch");
    assert(/<|&amp;|&#/.test(full.entries.map((e: any) => e.text).join("")) === false, "markup left in text");
    let cursor: string | undefined, pages = 0; const seen: number[] = [];
    do {
      const p = (await tool(call, "commentary", { reference: "Romans 8", authors: ["mhc", "jfb"], ...(cursor ? { cursor } : {}) })).data;
      assert(bytes(p) <= 32768, "page " + pages + " is " + bytes(p) + " bytes");
      for (const e of p.entries) if (!e.text_range || e.text_range.from === 0) seen.push(e.n);
      cursor = p.next_cursor; pages++;
    } while (cursor && pages < 200);
    assert(!cursor && pages > 1, "pages " + pages);
    const total = (await tool(call, "commentary", { reference: "Romans 8", authors: ["mhc", "jfb"], detail: "outline" })).data.total_entries;
    assert(seen.length === total && seen.every((n, i) => n === i + 1), seen.length + " entries started over " + pages + " pages, outline says " + total);
    return pages + " pages, " + total + " entries";
  } },
  { name: "K4 commentary: no reference lists the works; unknown author is UNKNOWN_WORK naming the available ids; bad reference and oversize range are errors", run: async (call) => {
    const l = (await tool(call, "commentary", {})).data;
    assert(l.works.length === 5, "list");
    const u = await tool(call, "commentary", { reference: "John 3:16", authors: ["spurgeon"] });
    assert(!u.ok && u.data.error.code === "UNKNOWN_WORK" && /jfb/.test(u.data.error.message) && /Spurgeon|spurgeon/.test(u.data.error.message), JSON.stringify(u.data));
    const s = await tool(call, "commentary", { reference: "John 3:16", authors: ["Matthew Henry", "Adam Clarke"], detail: "outline" });
    assert(s.ok && s.data.works.join() === "mhc,clarke", JSON.stringify(s.data.works));
    const b = await tool(call, "commentary", { reference: "Hezekiah 99" });
    assert(!b.ok && b.data.error.code === "UNKNOWN_BOOK", JSON.stringify(b.data).slice(0, 200));
    const big = await tool(call, "commentary", { reference: "Genesis 1-10" });
    assert(!big.ok && big.data.error.code === "INVALID_ARGUMENT", JSON.stringify(big.data).slice(0, 200));
    return "list, UNKNOWN_WORK, aliases, INVALID_REFERENCE";
  } },
  { name: "K5 commentary_search: words with snippets, phrase, prefix, book filter, canonical order, paging; no stemming", run: async (call) => {
    const a = (await tool(call, "commentary_search", { query: "principalities", limit: 5 })).data;
    assert(a.total > 20 && a.returned === 5 && a.next_cursor && a.results.every((r: any) => /«principalities»/i.test(r.snippet) && r.source && r.range), JSON.stringify(a.results[0]));
    const b = (await tool(call, "commentary_search", { query: "principalities", cursor: a.next_cursor, limit: 5 })).data;
    assert(b.results[0].range !== a.results[0].range || b.results[0].work !== a.results[0].work, "page 2 differs");
    const p = (await tool(call, "commentary_search", { query: "whole armour", match: "phrase", books: ["Eph"] })).data;
    assert(p.total >= 1 && p.results.every((r: any) => /^Eph\./.test(r.range) || /introduction/.test(r.range)), JSON.stringify(p.results.map((r: any) => r.range)));
    const c = (await tool(call, "commentary_search", { query: "armou*", order: "canonical", testament: "NT", detail: "brief", limit: 30 })).data;
    const rs = c.results.map((r: any) => r.range); assert(c.results.length > 5 && c.results.every((r: any) => r.opening) && !rs.some((x: string) => /^Gen\./.test(x)), rs.join());
    const bad = await tool(call, "commentary_search", { query: "" });
    assert(!bad.ok && bad.data.error.code === "INVALID_ARGUMENT", "empty query");
    assert(bytes(a) <= 32768 && bytes(c) <= 32768, "bytes");
    return a.total + " matches for principalities; " + p.total + " 'whole armour' in Ephesians";
  } },
  { name: "K6 exclude filters: soteriology:arminian removes Clarke and says so; default excludes nothing; works allow-list; combined", run: async (call) => {
    const d = (await tool(call, "commentary", { reference: "Ephesians 6:10-20", detail: "outline", exclude: ["soteriology:arminian"] })).data;
    assert(d.works.join() === "jfb,mhc,barnes,scofield" && JSON.stringify(d.excluded_works) === JSON.stringify([{ work: "clarke", excluded_by: ["soteriology:arminian"] }]), JSON.stringify([d.works, d.excluded_works]));
    assert(!d.entries.some((e: any) => e.work === "clarke") && d.notes.some((n: string) => /removed clarke/.test(n)), "clarke still present or no note");
    const s = (await tool(call, "commentary_search", { query: "grace", exclude: ["soteriology:calvinist"], limit: 50 })).data;
    assert(s.excluded_works.map((e: any) => e.work).join() === "jfb,mhc,barnes" && s.results.every((r: any) => r.work === "clarke" || r.work === "scofield"), JSON.stringify(s.excluded_works));
    const w = (await tool(call, "commentary", { reference: "John 3:16", detail: "outline", works: ["clarke", "mhc", "jfb"], exclude: ["tradition:methodist", "tradition:anglican"] })).data;
    assert(w.works.join() === "mhc" && w.excluded_works.length === 2, JSON.stringify(w.works)); // jfb is tagged presbyterian AND anglican, so excluding either removes it
    assert(w.excluded_works.some((e: any) => e.work === "clarke" && e.excluded_by[0] === "tradition:methodist"), JSON.stringify(w.excluded_works));
    const t = (await tool(call, "commentary_search", { query: "grace", works: ["scofield", "clarke"] })).data;
    assert(t.works.join() === "scofield,clarke" && t.excluded_works === undefined, JSON.stringify(t.works));
    return "excluded_works named for commentary and commentary_search";
  } },
  { name: "K7 mixed works are tagged, not guessed: excluding postmillennial keeps JFB (mixed) with a note naming the contributor, and removes Henry and Barnes", run: async (call) => {
    const d = (await tool(call, "commentary_search", { query: "millennium", exclude: ["eschatology:postmillennial"] })).data;
    assert(d.works.join() === "jfb,clarke,scofield" && d.excluded_works.map((e: any) => e.work).join() === "mhc,barnes", JSON.stringify([d.works, d.excluded_works]));
    assert(d.notes.some((n: string) => /jfb is tagged eschatology:mixed/.test(n) && /David Brown/.test(n)), JSON.stringify(d.notes));
    const m = (await tool(call, "commentary_search", { query: "millennium", exclude: ["eschatology:mixed", "eschatology:unstated"] })).data;
    assert(m.works.join() === "mhc,barnes,scofield" && m.excluded_works.length === 2, JSON.stringify(m.excluded_works));
    return "jfb kept with note; mixed/unstated filters work";
  } },
  { name: "K8 filter errors: unknown axis or value, malformed tag, works and authors together, and an exclude that removes everything are INVALID_ARGUMENT", run: async (call) => {
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ exclude: ["politics:left"] }, /axis:value/], [{ exclude: ["soteriology:baptist"] }, /Unknown soteriology value/], [{ exclude: ["calvinist"] }, /axis:value/],
      [{ works: ["jfb"], authors: ["mhc"] }, /not both/], [{ exclude: ["soteriology:calvinist", "soteriology:arminian", "soteriology:unstated"] }, /removed every requested work/],
    ];
    for (const [args, re] of cases) {
      const r = await tool(call, "commentary_search", { query: "grace", ...args });
      assert(!r.ok && r.data.error.code === "INVALID_ARGUMENT" && re.test(r.data.error.message), JSON.stringify(args) + " -> " + JSON.stringify(r.data).slice(0, 200));
    }
    const u = await tool(call, "commentary", { reference: "John 3:16", works: ["nobody"] });
    assert(!u.ok && u.data.error.code === "UNKNOWN_WORK", "unknown work in works");
    return cases.length + " error cases + UNKNOWN_WORK";
  } },
  { name: "K9 cross_references per_verse: at most n per source verse, spread over more verses than the default, default unchanged, size cap kept", run: async (call) => {
    const def = (await tool(call, "cross_references", { reference: "Ephesians 6", limit: 100 })).data;
    const pv = (await tool(call, "cross_references", { reference: "Ephesians 6", per_verse: 2, limit: 100 })).data;
    const per = new Map<string, number>(); for (const r of pv.refs) per.set(r.from, (per.get(r.from) ?? 0) + 1);
    assert(Math.max(...per.values()) <= 2 && per.size >= 20, "max " + Math.max(...per.values()) + ", verses " + per.size);
    assert(new Set(def.refs.map((r: any) => r.from)).size === per.size || new Set(def.refs.map((r: any) => r.from)).size <= per.size, "spread");
    assert(pv.notes.some((n: string) => /per_verse 2: at most 2 references per source verse/.test(n)), JSON.stringify(pv.notes));
    assert(pv.total < def.total && def.refs.length > pv.refs.length, "per_verse should reduce the total");
    const again = (await tool(call, "cross_references", { reference: "Ephesians 6", limit: 100 })).data;
    assert(JSON.stringify(again.refs) === JSON.stringify(def.refs) && !def.notes.some((n: string) => /per_verse/.test(n)), "default changed");
    const bad = await tool(call, "cross_references", { reference: "Ephesians 6", per_verse: 0 });
    assert(!bad.ok && bad.data.error.code === "INVALID_ARGUMENT", "per_verse 0");
    assert(bytes(def) <= 32768 && bytes(pv) <= 32768, "bytes");
    return "default " + def.total + " refs; per_verse 2 -> " + pv.total + " over " + per.size + " verses";
  } },
];
