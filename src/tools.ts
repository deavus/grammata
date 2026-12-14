// MCP tool implementations. Data only: no interpretation, no generated commentary.
import { AXES, TAGS, tagValues, type Axis } from "./commentary-meta.ts";
import type { Db } from "./db.ts";
import { ToolError } from "./errors.ts";
import { BOOKS, osisOf, humanOf, splitVid } from "./books.ts";
import { parseReference, expandRange, bookRanges, verseCount, type Range } from "./refs.ts";
import { parseStrongs, normTag } from "./strongs.ts";
import { attribution, TRANSLATIONS, UNAVAILABLE_TRANSLATIONS, type Translation } from "./sources.ts";
import { flagOf, navesFlags, verseFlags, strongsFlags, KNOWN_ERRORS_DOC, type KnownError } from "./known-errors.ts";

const MAX_PASSAGE_VERSES = 200;
const MAX_BYTES_TEXT = "32,768";
const MAX_RESPONSE_BYTES = 32_768;
const COMMENTARY_PAGE_BYTES = 5_000; // v0.7.1: commentary full-text pages are capped at 5,000 bytes (was 32,768) so a call stays under the 10 ms free-tier CPU budget; next_cursor continues
const READ_ONLY = { readOnlyHint: true, idempotentHint: true, openWorldHint: false, destructiveHint: false } as const;
const utf8 = new TextEncoder();
const byteLen = (s: string) => utf8.encode(s).length;

const SENSE_DOC = "Sense suffixes: an optional letter after the number is STEPBible's Disambiguated Strong's (dStrong) sense, e.g. G4151G (spirit) and G4151H (breath/wind), or G2264G/H/I for three different Herods. " +
  "Per STEPBible, letters start at G unless the Extended Strong's (OpenScriptures/BDB) already subdivides the number with A, B...; a different letter marks a different person/place sharing one number or a significantly different sub-meaning (TBESG labels H \"a Meaning of\" G). " +
  "The base id (G4151) covers every sense; a lettered id (G4151G) selects one. " +
  "Sense letters are STEPBible's editorial judgments about which sub-meaning each word instance carries, not neutral data: for example STEPBible tags the second pneuma of John 3:8 (\"born of the Spirit\" is 3:8b) and Rev 11:11 as G4151H (breath), which is its reading, and the server relays it unaltered without endorsing it. Counts that must not depend on that judgment use the base id. Tagging is STEPBible's, unaltered.";
const SENSE_NOTE = "Sense letters (G4151G, G4151H ...) are STEPBible's editorial judgments about which sub-meaning a word carries, relayed unaltered; they are not neutral data and this server does not endorse them. The base id (G4151) counts every sense.";
const KJV_NOTE = "KJV: words in [square brackets] were supplied by the translators (printed in italics); they are not in the Hebrew/Greek.";
const SUBSCRIPTION_NOTE_TEXT = "subscription marks a colophon: the \"it was written from ...\" line the Textus Receptus prints after an epistle's last verse. STEPBible tags it as extra text (^) found only in traditional manuscripts (TR/Byz); no critical edition (NA, SBL, WH, Tregelles, Tyndale) has it. It is served as tagged, in the verse it follows, and marked so it is not read as part of the epistle's text; the server does not judge its status.";
const listIds = (ids: string[], max: number) => ids.slice(0, max).join(", ") + (ids.length > max ? " and " + (ids.length - max) + " more" : "");
const SUPERSCRIPTION_NOTE = (ids: string[], off: number) => "Psalm superscription: " + listIds(ids, 4) +
  " begin" + (ids.length === 1 ? "s" : "") + " with the psalm's title line. KJV prints the title unnumbered above verse 1, so in English numbering it is part of verse 1; the Hebrew text numbers the title as its own " +
  (off === 1 ? "verse (verse 1)" : "verses (verses 1-" + off + ")") + ", so the Hebrew verse numbers of " + (ids.length === 1 ? "this psalm" : "these psalms") + " run " + off + " higher (alt_numbering" +
  (off === 2 ? "; e.g. Ps.51.1-3 = English Ps.51.1: title plus first verse" : "") + ").";
const SUPERSCRIPTION_SHIFT_NOTE = (ids: string[], off: number) => "Psalm superscription offset: " + listIds(ids, 6) +
  " belong" + (ids.length === 1 ? "s" : "") + " to a psalm whose title line the KJV prints unnumbered above verse 1 (in English numbering it is part of verse 1), while the Hebrew text numbers the title as its own " +
  (off === 1 ? "verse" : off + " verses") + ". The Hebrew verse numbers of " + (new Set(ids.map((i) => i.split(".").slice(0, 2).join("."))).size === 1 ? "this psalm" : "these psalms") + " therefore run " + off +
  " higher than the English ones (alt_numbering" + (off === 2 ? "; e.g. English Ps.51.11 = Hebrew Ps.51.13, because the title of Psalm 51 is Hebrew verses 1-2" : "") + ").";
type SupItem = { id: string; off: number };
const byOffset = (items: SupItem[]) => { const m = new Map<number, string[]>(); for (const i of items) (m.get(i.off) ?? m.set(i.off, []).get(i.off)!).push(i.id); return [...m.entries()].sort((x, y) => x[0] - y[0]); };
/** Hebrew superscription offset of a psalm verse, from the verse's own alt_numbering (TVTMS-derived versification table):
 * verse 1 whose Hebrew numbering is a span starting at Hebrew verse 1 (Ps.51.1 = Hebrew Ps.51.1-3 -> 2); a later verse whose Hebrew number differs (Ps.51.2 = Hebrew Ps.51.4 -> 2).
 * 0 when the Hebrew numbering does not differ (e.g. Ps.23.1: TVTMS records the title as not separately numbered in Hebrew). */
function psalmOffset(vid: number, alt: unknown): number {
  if (vid < 19_000_000 || vid >= 20_000_000) return 0;
  const h = (alt as Record<string, string> | undefined)?.hebrew;
  if (!h) return 0;
  const v = vid % 1000;
  const parts = h.split("-");
  const first = Number(parts[0].split(".").pop());
  const last = Number(parts[parts.length - 1].split(".").pop());
  if (v === 1) return parts.length > 1 && first === 1 && last > 1 ? last - 1 : 0;
  return first > v ? first - v : 0;
}
/** Cut text to about max characters at a word boundary, never inside an open ( or [ pair, and end it with " ...". */
function cutText(s: string, max: number): string {
  if (s.length <= max) return s;
  let t = s.slice(0, max).replace(/\s+\S*$/, "");
  const open: number[] = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === "(" || c === "[") open.push(i);
    else if ((c === ")" || c === "]") && open.length) open.pop();
  }
  if (open.length) t = t.slice(0, open[0]);
  return t.replace(/[\s,;:(\[-]+$/, "") + " ...";
}

// ------------------------------------------------------------------ helpers
function encCursor(o: number) { return btoa(JSON.stringify({ o })).replace(/=+$/, ""); }
function decCursor(c: unknown): number {
  if (c == null || c === "") return 0;
  try {
    const o = JSON.parse(atob(String(c))).o;
    if (Number.isInteger(o) && o >= 0) return o;
  } catch { /* fall through */ }
  throw new ToolError("INVALID_CURSOR", "Invalid cursor. Pass the next_cursor value from the previous response unchanged, or omit it to start at the beginning.");
}
function intArg(v: unknown, name: string, def: number, min: number, max: number): number {
  if (v == null) return def;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ToolError("INVALID_ARGUMENT", name + " must be an integer from " + min + " to " + max + "; got " + JSON.stringify(v) + ".");
  return n;
}
function translationArg(v: unknown, def: Translation): Translation {
  if (v == null) return def;
  const t = String(v).trim().toLowerCase();
  if ((TRANSLATIONS as readonly string[]).includes(t)) return t as Translation;
  const avail = ["kjv (King James Version, 1769)", "web (World English Bible)", "bsb (Berean Standard Bible)"];
  const known = UNAVAILABLE_TRANSLATIONS[t.replace(/[^a-z]/g, "")];
  if (known) throw new ToolError("INVALID_TRANSLATION",
    "Translation \"" + v + "\" (" + known + ") is not available: it is not openly licensed, and this server only serves public-domain or openly licensed texts. Available: " + TRANSLATIONS.join(", ") + ".",
    [...avail, "For a modern English reading, web or bsb are the closest openly licensed options."]);
  throw new ToolError("INVALID_TRANSLATION", "Unknown translation \"" + v + "\". Available: " + TRANSLATIONS.join(", ") + ".", avail);
}
const MAX_BOOKS = 30;
/** The books filter shared by every tool that has one: at most MAX_BOOKS entries (declared in the schema as maxItems). */
function booksArg(v: unknown): string[] | undefined {
  const b = stringArray(v, "books");
  if (b && b.length > MAX_BOOKS) throw new ToolError("INVALID_ARGUMENT", "books accepts at most " + MAX_BOOKS + " entries; got " + b.length + ". Use testament, or book ranges like \"Matthew-John\".");
  return b;
}
function stringArray(v: unknown, name: string): string[] | undefined {
  if (v == null) return undefined;
  if (typeof v === "string") return [v];
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v;
  throw new ToolError("INVALID_ARGUMENT", name + " must be an array of strings.");
}
function inRanges(vid: number, rs: Range[] | null) { return !rs || rs.some((r) => vid >= r.start && vid <= r.end); }
const rangeLabel = (r: Range) => {
  const a = splitVid(r.start), z = splitVid(r.end);
  const b = BOOKS[a.book - 1].name;
  if (r.start === r.end) return humanOf(r.start);
  if (a.book !== z.book) return humanOf(r.start) + " - " + humanOf(r.end);
  if (a.ch === z.ch) return b + " " + a.ch + ":" + a.v + "-" + z.v;
  return b + " " + a.ch + ":" + a.v + "-" + z.ch + ":" + z.v;
};

async function fetchTexts(db: Db, tr: Translation, vids: number[]): Promise<Map<number, string>> {
  if (!vids.length) return new Map();
  const rows = await db.all<{ vid: number; text: string }>(
    "SELECT vid, text FROM text_" + tr + " WHERE vid IN (SELECT value FROM json_each(?))", [JSON.stringify(vids)]);
  return new Map(rows.map((r) => [r.vid, r.text]));
}

// ------------------------------------------------------------------ get_passage
const SCHEME_LABEL: Record<string, string> = { hebrew: "Hebrew (Masoretic)", greek: "Greek (NA critical text)" };

/** Highest verse per chapter in a source numbering scheme (from the TAHOT/TAGNT reference columns), keyed by book*1000+chapter. */
async function schemeMaxMap(db: Db, scheme: string): Promise<Map<number, number>> {
  const [r] = await db.all<{ v: string }>("SELECT v FROM meta WHERE k = ?", ["versemax_" + scheme]);
  if (!r) throw new ToolError("INTERNAL", "Numbering table for " + scheme + " is missing from this database; rebuild it with npm run build-db.");
  return new Map(Object.entries(JSON.parse(r.v) as Record<string, number>).map(([k, v]) => [Number(k), v]));
}

/** Reject verses that do not exist in the given source numbering, pointing at the English equivalent when there is one. */
async function checkSchemeRange(db: Db, scheme: string, r: Range, raw: string, max: Map<number, number>) {
  for (const vid of [r.start, r.end]) {
    const bk = Math.floor(vid / 1e6), ch = Math.floor(vid / 1000) % 1000, v = vid % 1000;
    if (ch === 999) continue; // open-ended "whole book"
    const b = BOOKS[bk - 1];
    const m = max.get(Math.floor(vid / 1000));
    const label = SCHEME_LABEL[scheme];
    if (m == null) {
      const n = [...max.keys()].filter((k) => Math.floor(k / 1000) === bk).length;
      throw new ToolError("CHAPTER_OUT_OF_RANGE", b.name + " has " + n + " chapter" + (n === 1 ? "" : "s") + " in " + label + " numbering; chapter " + ch + " does not exist (in \"" + raw + "\").",
        [b.name + " 1" + (n > 1 ? "-" + n : "") + " (" + scheme + " numbering)", "Use versification: \"english\" for English (KJV) numbering."]);
    }
    if (v !== 999 && v > m) {
      const sugg: string[] = [];
      const bn = BOOKS[bk - 1];
      // the same number may exist in English numbering, where it is a different verse in this scheme
      const enOk = ch <= (verseCountsLen(bn)) && v <= verseCount(bn, ch);
      if (enOk) {
        const alt = await db.all<{ src: number }>("SELECT src FROM versification WHERE scheme = ? AND kjv = ? ORDER BY src", [scheme, vid]);
        if (alt.length) sugg.push("English (KJV) " + humanOf(vid) + " = " + SCHEME_LABEL[scheme].split(" ")[0] + " " + humanOf(alt[0].src) + ". Use \"" + humanOf(alt[0].src) + "\" with versification \"" + scheme + "\", or \"" + humanOf(vid) + "\" with versification \"english\".");
        else sugg.push("English (KJV) " + humanOf(vid) + " exists; use versification: \"english\" (the default).");
      }
      sugg.push(b.name + " " + ch + ":" + m);
      throw new ToolError("VERSE_OUT_OF_RANGE", b.name + " " + ch + " has " + m + " verses in " + label + " numbering; " + ch + ":" + v + " does not exist (in \"" + raw + "\").", sugg);
    }
  }
}
const verseCountsLen = (b: (typeof BOOKS)[number]) => { let n = 0; while (verseCount(b, n + 1) > 0) n++; return n; };

/** Expand a range written in a source numbering into its source verse ids, in order. */
function expandScheme(r: Range, keys: number[], max: Map<number, number>): number[] {
  const out: number[] = [];
  const c0 = Math.floor(r.start / 1000), c1 = Math.floor(r.end / 1000);
  for (const ck of keys) {
    if (ck < c0 || ck > c1) continue;
    const m = max.get(ck)!;
    const lo = ck === c0 ? r.start % 1000 : 1, hi = ck === c1 ? Math.min(r.end % 1000, m) : m;
    for (let v = Math.max(1, lo); v <= hi; v++) out.push(ck * 1000 + v);
  }
  return out;
}

/** Resolve a reference argument written in one of the numbering schemes to English (KJV) verse ids. Shared by every tool that takes a reference. */
const SCHEMES = ["english", "hebrew", "greek"];
async function readRefs(db: Db, ref: string, schemeArg: unknown): Promise<{ ranges: Range[]; all: number[]; scheme: string; notes: string[] }> {
  const scheme = String(schemeArg ?? "english").toLowerCase();
  if (!SCHEMES.includes(scheme)) throw new ToolError("INVALID_ARGUMENT", "versification must be \"english\" (default, KJV numbering), \"hebrew\" (Masoretic numbering) or \"greek\" (NA28/critical Greek NT numbering).");
  if (scheme === "english") {
    const ranges = parseReference(ref, true);
    return { ranges, all: ranges.flatMap(expandRange), scheme, notes: [] };
  }
  // The reference is read in the requested scheme: verses that do not exist there are rejected, then mapped to English (KJV) ids.
  const raw = parseReference(ref, false);
  const max = await schemeMaxMap(db, scheme);
  for (const r of raw) await checkSchemeRange(db, scheme, r, ref, max);
  const keys = [...max.keys()].sort((x, y) => x - y);
  const srcIds = raw.map((r) => expandScheme(r, keys, max));
  const rows = await db.all<{ src: number; kjv: number }>("SELECT src, kjv FROM versification WHERE scheme = ? AND src IN (SELECT value FROM json_each(?))", [scheme, JSON.stringify(srcIds.flat())]);
  const m = new Map(rows.map((r) => [r.src, r.kjv]));
  const seen = new Set<number>();
  const all: number[] = [];
  const ranges: Range[] = [];
  for (const ids of srcIds) {
    const mapped = ids.map((s) => m.get(s) ?? s);
    if (mapped.length) ranges.push({ start: mapped[0], end: mapped[mapped.length - 1] });
    for (const v of mapped) if (!seen.has(v)) { seen.add(v); all.push(v); }
  }
  return { ranges, all, scheme, notes: ["Reference read in " + SCHEME_LABEL[scheme] + " numbering and mapped to English (KJV) verse ids (STEPBible TVTMS-derived table); alt_numbering shows the source numbering where it differs."] };
}

/** Serialize-and-shrink: the response (everything, not just the verse array) must fit MAX_RESPONSE_BYTES. make(n) builds the response with the first n rows. */
function fitResponse<R>(maxN: number, rowBytes: number[], make: (n: number) => R): R {
  let n = Math.min(maxN, rowBytes.length);
  let r = make(n);
  let size = byteLen(JSON.stringify(r));
  if (size <= MAX_RESPONSE_BYTES) return r;
  const fixed = byteLen(JSON.stringify(make(0)));
  let used = fixed + 60; // room for the cursor and the larger counts
  n = 0;
  while (n < rowBytes.length && used + rowBytes[n] <= MAX_RESPONSE_BYTES) used += rowBytes[n++];
  n = Math.max(1, Math.min(n, maxN));
  r = make(n);
  while (n > 1 && byteLen(JSON.stringify(r)) > MAX_RESPONSE_BYTES) r = make(--n);
  return r;
}

async function getPassage(db: Db, a: Record<string, unknown>) {
  const ref = a.reference;
  if (typeof ref !== "string") throw new ToolError("INVALID_ARGUMENT", "reference is required, e.g. \"John 3:16\" or \"2 Corinthians 13:14\".");
  const trs = (stringArray(a.translations, "translations") ?? ["kjv"]).map((t) => translationArg(t, "kjv"));
  if (!trs.length) throw new ToolError("INVALID_ARGUMENT", "translations must list at least one of: " + TRANSLATIONS.join(", ") + ".");
  if (trs.length > TRANSLATIONS.length) throw new ToolError("INVALID_ARGUMENT", "translations lists " + trs.length + " names; at most " + TRANSLATIONS.length + " (" + TRANSLATIONS.join(", ") + ").");
  const original = String(a.original ?? "none");
  if (!["none", "text", "words"].includes(original)) throw new ToolError("INVALID_ARGUMENT", "original must be \"none\", \"text\" or \"words\".");
  const { ranges, all, scheme, notes: refNotes } = await readRefs(db, ref, a.versification);
  const notes: string[] = [...refNotes];
  if (!all.length) throw new ToolError("INVALID_REFERENCE", "No verses found for \"" + ref + "\".", ["John 3:16", "Psalm 23"]);
  const offset = decCursor(a.cursor);
  const page = all.slice(offset, offset + MAX_PASSAGE_VERSES);
  if (!page.length) throw new ToolError("INVALID_CURSOR", "Cursor is past the end of this passage (" + all.length + " verses). Omit the cursor to start at the beginning.");
  const texts = await Promise.all(trs.map((t) => fetchTexts(db, t, page)));
  // ;-separated lists keep the requested order, so use min/max rather than first/last (a descending list used to lose alt_numbering)
  const lo = Math.min(...page), hi = Math.max(...page);
  const alt = await db.all<{ scheme: string; src: number; kjv: number }>("SELECT scheme, src, kjv FROM versification WHERE kjv BETWEEN ? AND ? ORDER BY scheme, src", [lo, hi]);
  const altBy = new Map<number, Record<string, string>>();
  for (const r of alt) {
    const o = altBy.get(r.kjv) ?? {};
    // several source verses can be one English verse (e.g. a Psalm title + v.1): show as a range
    o[r.scheme] = o[r.scheme] ? o[r.scheme].split("-")[0] + "-" + (r.src % 1000) : osisOf(r.src);
    altBy.set(r.kjv, o);
  }

  let origBy: Map<number, string[]> | null = null;
  if (original !== "none") origBy = await loadOrigWords(db, page);

  const missing: Record<string, string[]> = {};
  let sawSub = false, sawSense = false;
  const built = page.map((vid, idx) => {
    const row: Record<string, unknown> = { id: osisOf(vid) };
    trs.forEach((t, i) => {
      const tx = texts[i].get(vid);
      row[t] = tx ?? null;
      if (tx == null) (missing[t] ??= []).push(osisOf(vid));
    });
    if (altBy.has(vid)) row.alt_numbering = altBy.get(vid);
    if (origBy) {
      const ws = (origBy.get(vid) ?? []).map(splitWord);
      if (ws.some((w) => w.flag === "S")) sawSub = true;
      if (ws.some((w) => /^[GH]\d+[A-Z]$/.test(w.strongs))) sawSense = true;
      if (original === "words") row.words = ws.map((w) => [w.word, w.translit, w.strongs, w.gloss, w.ed].join("|").replace(/\|+$/, "") + (w.flag === "S" ? (w.ed ? "" : "|") + "|subscription" : ""));
      else {
        const parts: string[] = [];
        for (let i = 0; i < ws.length; i++) {
          if (ws[i].flag === "S") { const g: string[] = []; while (i < ws.length && ws[i].flag === "S") g.push(ws[i++].word); i--; parts.push("{subscription: " + g.join(" ") + "}"); }
          else parts.push(ws[i].ed ? "{" + ws[i].ed + ": " + ws[i].word + "}" : ws[i].word);
        }
        row.original = parts.join(" ");
      }
    }
    return { idx, row };
  });
  // drop verse numbers that exist in no requested translation (e.g. WEB-only Rom 14:24-26 when only KJV requested)
  const present = built.filter((b) => trs.some((t) => b.row[t] != null));

  const make = (n: number) => {
    const kept = present.slice(0, n);
    const byBudget = n < present.length;
    const nextOffset = byBudget ? offset + (kept.length ? kept[kept.length - 1].idx + 1 : 0) : offset + page.length;
    const next = nextOffset < all.length ? encCursor(nextOffset) : undefined;
    const verses = kept.map((b) => b.row);
    const ns = [...notes];
    for (const [t, ids] of Object.entries(missing)) {
      const real = ids.filter((id) => verses.some((v) => v.id === id));
      if (real.length) ns.push(t.toUpperCase() + " has no text at " + real.join(", ") + " (omitted or numbered differently in that translation's base text; e.g. WEB places Rom 16:25-27 at Rom 14:24-26).");
    }
    const titled: SupItem[] = [], shifted: SupItem[] = [];
    for (const b of kept) {
      const off = psalmOffset(page[b.idx], b.row.alt_numbering);
      if (off) (page[b.idx] % 1000 === 1 ? titled : shifted).push({ id: String(b.row.id), off });
    }
    for (const [off, ids] of byOffset(titled)) ns.push(SUPERSCRIPTION_NOTE(ids, off));
    for (const [off, ids] of byOffset(shifted)) ns.push(SUPERSCRIPTION_SHIFT_NOTE(ids, off));
    if (trs.includes("kjv")) ns.push(KJV_NOTE);
    if (trs.includes("web") && (trs.includes("kjv") || trs.includes("bsb"))) ns.push("KJV and BSB print the divine name (YHWH) as LORD; WEB prints Yahweh.");
    if (origBy && original === "words") ns.push("words: surface|transliteration|Strong's|English gloss[|edition][|subscription]. Edition TR/NA/other marks Greek words found only in that text tradition. The gloss is STEPBible's contextual word gloss (TAGNT/TAHOT); strongs_lookup also gives the lexicon gloss, which can differ. For morphology use tagged_text or strongs_occurrences with words: true.");
    if (origBy && original === "text") ns.push("original: {TR: ...}/{NA: ...} marks Greek words found only in that text tradition.");
    if (sawSub) ns.push(SUBSCRIPTION_NOTE_TEXT);
    if (sawSense && origBy) ns.push(SENSE_NOTE);
    if (next) {
      ns.push("Passage has " + all.length + " verses; returned " + verses.length + (byBudget ? " (the whole response is kept within " + MAX_BYTES_TEXT + " bytes; " : " (max " + MAX_PASSAGE_VERSES + " verses per call; ") + "more remain). Pass next_cursor to continue.");
    }
    const src: string[] = [...trs];
    if (alt.length || scheme !== "english") src.push("tvtms");
    if (origBy) src.push(lo < 40_000_000 ? "tahot" : "tagnt", hi >= 40_000_000 ? "tagnt" : "tahot");
    const flags = origBy ? [...verseFlags("tahot", verses.map((v) => String(v.id))), ...verseFlags("tagnt", verses.map((v) => String(v.id)))] : [];
    return {
      reference: ranges.map(rangeLabel).join("; "),
      versification: "English (KJV)",
      ...(scheme !== "english" ? { input_versification: scheme } : {}),
      total: all.length, returned: verses.length,
      ...(next ? { next_cursor: next } : {}),
      verses,
      ...(flags.length ? { source_flags: flags.map(flagOf) } : {}),
      ...(ns.length ? { notes: ns } : {}),
      attribution: attribution(src, !a.cursor),
    };
  };
  return fitResponse(present.length, present.map((b) => byteLen(JSON.stringify(b.row)) + 1), make);
}

// ------------------------------------------------------------------ search_text
function buildMatch(q: string, mode: string): string {
  if (mode === "fts5") return q;
  const toks = q.match(/[\p{L}\p{N}'\u2019*]+/gu)?.map((t) => t.replace(/^\*+/, "")).filter((t) => t.replace(/\*/g, "")) ?? [];
  if (!toks.length) throw new ToolError("INVALID_QUERY", "Search query has no words to search for.", ["Comforter", "\"Holy Ghost\" (match: phrase)"]);
  const quote = (t: string) => { const pre = t.endsWith("*"); const w = t.replace(/\*+$/, "").replace(/"/g, ""); return "\"" + w + "\"" + (pre ? "*" : ""); };
  if (mode === "phrase") return "\"" + toks.map((t) => t.replace(/[*"]/g, "")).join(" ") + "\"";
  return toks.map(quote).join(mode === "any" ? " OR " : " ");
}

/** Turn an SQLite FTS5 parse error into specific guidance (what is wrong with this query and what to type instead). */
const sqliteMsg = (m: string) => m.replace(/^fts5:\s*/i, "").replace(/\s+/g, " ").trim();
function ftsGuidance(msg: string, q: string): { message: string; suggestions: string[] } {
  const why: string[] = [];
  const fix: string[] = [];
  const t = q.trim();
  const quotes = (q.match(/"/g) ?? []).length;
  const words = t.match(/[\p{L}\p{N}'*]+/gu) ?? [];
  const terms = words.filter((w) => !/^(AND|OR|NOT|NEAR)$/.test(w));
  const op = (re: RegExp) => t.match(re);
  if (/unterminated/i.test(msg) || quotes % 2 === 1) {
    why.push("a double quote is not closed (quote whole phrases, e.g. \"holy ghost\")");
    fix.push("\"" + (terms.slice(0, 3).join(" ") || "holy ghost") + "\"  -> the words as an exact phrase");
  }
  const open = (q.match(/\(/g) ?? []).length, close = (q.match(/\)/g) ?? []).length;
  if (open !== close) { why.push("parentheses are unbalanced"); fix.push("Every ( needs a matching ), e.g. (spirit OR ghost) AND holy"); }
  const col = q.match(/([\p{L}\p{N}_]+)\s*:/u);
  if (col) { why.push("a colon means column filter in FTS5; quote the word (\"" + col[1] + "\") or drop the colon"); fix.push("\"" + col[1] + "\"" + (terms.length > 1 ? " " + terms.filter((x) => x !== col[1]).slice(0, 2).join(" ") : "")); }
  else if (/no such column/i.test(msg)) { why.push("a hyphen between bare words is read as a column filter in FTS5; put the words in quotes or separate them with spaces"); fix.push("\"" + q.replace(/[-]/g, " ").trim() + "\"  -> as a phrase;  or  " + q.replace(/[-]/g, " ").trim() + "  -> words anywhere"); }
  // operators in the wrong place
  const lead = op(/^(AND|OR|NOT)\b/);
  if (lead) {
    if (lead[1] === "NOT") {
      why.push("NOT is a binary operator (a NOT b = a without b), so a query cannot start with it: it needs a word to keep on its left");
      fix.push("love NOT " + (terms[0] ?? "spirit") + "  -> verses with love but not " + (terms[0] ?? "spirit") + " (put the word you want first)");
    } else {
      why.push(lead[1] + " joins two terms, so a query cannot start with it: it needs a word on its left");
      fix.push(terms.length > 1 ? terms.slice(0, 2).join(" " + lead[1] + " ") : "<word> " + lead[1] + " " + (terms[0] ?? "spirit") + "  -> or just " + (terms[0] ?? "spirit") + " on its own");
    }
  }
  const trail = op(/\b(AND|OR|NOT)\s*$/);
  const nearInfix = /\bNEAR\b(?!\s*\()/.test(t);
  // the query with its infix NEAR written as the NEAR(...) function and any trailing operator removed: the one fix for both problems
  const m = nearInfix ? t.match(/([\p{L}\p{N}'*]+)\s+NEAR\s+([\p{L}\p{N}'*]+)/u) : null;
  const near = m ? "NEAR(" + m[1] + " " + m[2] + ", 10)" : "NEAR(spirit truth, 10)";
  const fixed = (nearInfix && m ? t.replace(m[0], near) : t).replace(/\s*\b(AND|OR|NOT)\s*$/, "");
  if (trail) why.push("the query ends with " + trail[1] + ", which needs a word on its right");
  if (/\b(AND|OR|NOT)\s+(AND|OR|NOT)\b/.test(t)) why.push("two operators in a row; each AND/OR/NOT needs a word on both sides");
  if (nearInfix) why.push("NEAR is a function, not an infix operator: write NEAR(word1 word2, distance)");
  if (nearInfix) fix.push(fixed + "  -> NEAR(a b, 10) finds the words within 10 words of each other" + (trail ? (m ? "" : "") : ""));
  else if (trail) fix.push(fixed + "  -> without the trailing " + trail[1]);
  if (trail) fix.push(fixed + " " + trail[1] + " <word>  -> or keep " + trail[1] + " and add a word after it");
  const lower = q.match(/(?:^|\s)(and|or|not|near)(?=\s|\()/);
  if (lower) { why.push("operators must be UPPERCASE (AND, OR, NOT, NEAR); \"" + lower[1] + "\" is read as an ordinary word"); fix.push(q.replace(/(^|\s)(and|or|not|near)(?=\s|\()/g, (_m, p, o) => p + o.toUpperCase())); }
  const punct = q.match(/[^\p{L}\p{N}\s"*()^:,_]/u);
  if (punct && !why.length) { why.push("the character \"" + punct[0] + "\" is not allowed outside a quoted phrase; wrap the words in double quotes or remove it"); fix.push("\"" + q.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim() + "\""); }
  const generic = !why.length;
  if (generic) why.push("the expression is not valid FTS5 (" + sqliteMsg(msg) + ")");
  return {
    message: "Search query is not valid FTS5 syntax: " + why.join("; ") + ". SQLite said: " + sqliteMsg(msg) + ".",
    suggestions: [
      ...fix,
      ...(generic ? ["NEAR(spirit truth, 3)  /  spirit AND truth  /  spirit OR truth  /  spirit NOT unclean  /  \"holy ghost\"  /  comfort*"] : []),
      "Or set match to \"all\", \"any\" or \"phrase\" and pass plain words (no syntax needed).",
    ],
  };
}

const NAME_NOTE = "The divine name (YHWH) is printed LORD in KJV and BSB but Yahweh in WEB, so counts for these words differ by translation; search ignores case, so Lord and LORD match together. To list the Hebrew divine name itself, use strongs_occurrences with id H3068.";

async function searchText(db: Db, a: Record<string, unknown>) {
  const q = a.query;
  if (typeof q !== "string" || !q.trim()) throw new ToolError("INVALID_ARGUMENT", "query is required, e.g. \"Comforter\".");
  const tr = translationArg(a.translation, "kjv");
  const mode = String(a.match ?? "all");
  if (!["all", "any", "phrase", "fts5"].includes(mode)) throw new ToolError("INVALID_ARGUMENT", "match must be \"all\" (every word), \"any\", \"phrase\" or \"fts5\" (raw SQLite FTS5 syntax).");
  const order = String(a.order ?? "canonical");
  if (!["canonical", "relevance"].includes(order)) throw new ToolError("INVALID_ARGUMENT", "order must be \"canonical\" or \"relevance\".");
  const limit = intArg(a.limit, "limit", 20, 1, 100);
  const offset = decCursor(a.cursor);
  const rs = bookRanges(booksArg(a.books), a.testament as string | undefined);
  const match = buildMatch(q, mode);
  const where = ["fts_" + tr + " MATCH ?"];
  const params: unknown[] = [match];
  if (rs) { where.push("(" + rs.map(() => "f.rowid BETWEEN ? AND ?").join(" OR ") + ")"); for (const r of rs) params.push(r.start, r.end); }
  const W = where.join(" AND ");
  let total: number, rows: { vid: number; text: string }[];
  try {
    const [c] = await db.all<{ n: number }>("SELECT count(*) AS n FROM fts_" + tr + " f WHERE " + W, params);
    total = c.n;
    rows = await db.all<{ vid: number; text: string }>(
      "SELECT f.rowid AS vid, t.text AS text FROM fts_" + tr + " f JOIN text_" + tr + " t ON t.vid = f.rowid WHERE " + W +
      " ORDER BY " + (order === "relevance" ? "bm25(fts_" + tr + "), f.rowid" : "f.rowid") + " LIMIT ? OFFSET ?", [...params, limit, offset]);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (mode === "fts5" || /fts5|syntax|MATCH|no such column|unterminated/i.test(msg)) {
      const g = ftsGuidance(msg, q);
      throw new ToolError("INVALID_QUERY", g.message, g.suggestions);
    }
    throw e;
  }
  const notes: string[] = [];
  if (total === 0) notes.push("No verses matched. Matching is on whole words without stemming; add * for prefixes (e.g. comfort*) or try another translation.");
  if (/\b(lord|yahweh|jehovah)\b/i.test(q)) notes.push(NAME_NOTE);
  if (mode === "fts5" && /\bNEAR\b(?!\s*\()/.test(q)) notes.push("match fts5: NEAR without parentheses was searched as an ordinary word; the operator is NEAR(word1 word2, distance), e.g. NEAR(holy spirit, 10).");
  if (mode === "fts5") { const lw = q.match(/(?:^|\s)(and|or|not|near)(?=\s|$)/); if (lw) notes.push("match fts5: \"" + lw[1] + "\" in lowercase was searched as an ordinary word; FTS5 operators must be UPPERCASE (AND, OR, NOT, NEAR)."); }
  if (tr === "kjv" && rows.length) notes.push(KJV_NOTE);
  const results = rows.map((r) => ({ id: osisOf(r.vid), text: r.text }));
  return fitResponse(results.length, results.map((r) => byteLen(JSON.stringify(r)) + 1), (n) => {
    const next = offset + n < total ? encCursor(offset + n) : undefined;
    return {
      query: q, match: mode, translation: tr, total, returned: n,
      ...(next ? { next_cursor: next } : {}),
      results: results.slice(0, n),
      ...(notes.length || n < results.length ? { notes: [...notes, ...(n < results.length ? ["Page shortened to " + n + " results to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : [])] } : {}),
      attribution: attribution([tr], !a.cursor),
    };
  });
}

// ------------------------------------------------------------------ Strong's
interface StrongsRow {
  id: string; base: string; lang: string; lemma: string | null; translit: string | null; morph: string | null; gloss: string | null;
  definition: string | null; def_source: string | null; senses: string | null; word_glosses: string | null;
  occ_words: number; occ_words_tr: number | null; occ_words_na: number | null; occ_verses: number; verses: string; word_morph?: string | null; thayer?: string | null;
  hdef?: string | null; bdb?: string | null;
}
const STRONGS_COLS = "id, base, lang, lemma, translit, morph, gloss, definition, def_source, senses, word_glosses, occ_words, occ_words_tr, occ_words_na, occ_verses, hdef, bdb, thayer";

// ---- Hebrew definitions (Open Scriptures HebrewLexicon): Strong's 1890 entry + condensed BDB outline, shown as two separate, labelled sources.
const BDB_BUDGET = 1500; // characters of outline text returned unless full_definition is true (same default as Greek definitions)
type Outline = { n?: string; text?: string; senses?: Outline[]; after?: string };
const outlineCount = (l: Outline[] | undefined): number => (l ?? []).reduce((t, x) => t + 1 + outlineCount(x.senses), 0);
/** Keep whole senses, in order, until about `budget` characters of text have been returned (always at least the first). Never cuts inside a sense except a head text longer than the budget. */
function fitOutline(entry: Record<string, unknown> & Outline, budget: number): { entry: Record<string, unknown> & Outline; truncated: boolean } {
  let used = 0, dropped = false;
  const out: Record<string, unknown> & Outline = { ...entry };
  if (out.text && out.text.length > budget) { out.text = cutText(out.text, budget); dropped = true; }
  used += out.text?.length ?? 0;
  let emitted = 0;
  const fit = (list: Outline[] | undefined): Outline[] | undefined => {
    if (!list) return undefined;
    const kept: Outline[] = [];
    for (const x of list) {
      const own = (x.text?.length ?? 0) + (x.after?.length ?? 0);
      if (emitted > 0 && used + own > budget) { dropped = true; break; }
      emitted++;
      const { senses: _drop, ...rest } = x;
      if (used + own > budget) { // only the very first sense can get here: cut it at a word boundary, like a Greek definition
        const room = Math.max(budget - used, 200);
        kept.push({ ...rest, text: (x.text ?? "").length > room ? cutText(x.text ?? "", room) : (x.text ?? "") + " ...", after: undefined });
        used += room; dropped = true; break;
      }
      used += own;
      const subs = fit(x.senses);
      kept.push(subs ? { ...rest, senses: subs } : rest);
    }
    return kept.length ? kept : undefined;
  };
  const kept = fit(entry.senses);
  if (kept) out.senses = kept; else delete out.senses;
  if (dropped && entry.after) delete out.after;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return { entry: out, truncated: dropped };
}
async function hebrewDefinitions(db: Db, row: StrongsRow, base: StrongsRow | undefined, full: boolean, notes: string[]) {
  const num = base?.base ?? row.base;
  const baseRow = base ?? row;
  const defs: Record<string, unknown> = {};
  const ids = ["tahot"];
  if (baseRow.hdef) {
    defs.strongs = { source: "oshb_strongs", entry: baseRow.id, ...JSON.parse(baseRow.hdef) };
    ids.push("oshb_strongs");
    if (row.id !== baseRow.id) notes.push("Strong's 1890 has one entry per number, so " + row.id + " shows the entry for " + baseRow.id + ".");
  }
  const b = row.bdb ? (JSON.parse(row.bdb) as { match: string; key?: string; ref?: string; entry?: Record<string, unknown> & Outline; variants?: { key: string; id?: string; headword?: string; index_gloss?: string }[] }) : null;
  if (b) {
    ids.push("oshb_bdb");
    let entry = b.entry;
    if (!entry && b.ref) {
      const r = await db.all<{ bdb: string | null }>("SELECT bdb FROM strongs WHERE id = ?", [b.ref]);
      entry = r[0]?.bdb ? JSON.parse(r[0].bdb).entry : undefined;
    }
    if (entry) {
      ids.push("tbesh_keys");
      const fitted = full ? { entry, truncated: false } : fitOutline(entry, BDB_BUDGET);
      defs.bdb = { source: "oshb_bdb", match: b.match, bdb_key: b.key, ...fitted.entry, ...(fitted.truncated ? { truncated: true, senses_returned: outlineCount(fitted.entry.senses), senses_total: outlineCount(entry.senses) } : {}) };
      if (fitted.truncated) notes.push("BDB outline truncated to about " + BDB_BUDGET + " characters (" + outlineCount(fitted.entry.senses) + " of " + outlineCount(entry.senses) + " senses); pass full_definition: true for the whole entry.");
      if (b.match === "base_number") notes.push(row.id + " is a STEPBible sense of " + num + "; BDB has no split of its own for it, so definitions.bdb is the BDB entry for the number (key " + b.key + "), not one specific to this sense.");
    } else if (b.variants?.length) {
      defs.bdb = { source: "oshb_bdb", match: "none", variants: b.variants };
      notes.push("BDB divides " + num + " into " + b.variants.length + " separate entries (" + b.variants.map((v) => v.id ?? v.key).join(", ") + "); none is the bare number. Look up one of those ids for its BDB outline.");
    }
    if (defs.bdb) notes.push("definitions.bdb is OSHB's condensed BDB: a sense outline with most citations omitted (status: base, ref, made, done or new = OSHB's completeness mark). Scripture ids in it use BDB's Hebrew numbering (Joel.4.14 = English Joel 3:14); use get_passage with versification \"hebrew\".");
  }
  if (!defs.bdb && num && Number(num.slice(1)) <= 8674) notes.push("No BDB entry is mapped to " + row.id + " by OSHB's index.");
  return { defs, ids };
}
/** Look up an id. A sense-specific id (G4151H) that is not attested is an error (UNKNOWN_SENSE) in every tool; it never silently falls back to the base entry. */
async function loadStrongs(db: Db, input: unknown, cols: string): Promise<{ row: StrongsRow; base?: StrongsRow }> {
  const p = parseStrongs(String(input ?? ""));
  if (!p) throw new ToolError("INVALID_STRONGS", "Invalid Strong's number " + JSON.stringify(input) + ". Use G + number for Greek or H + number for Hebrew/Aramaic, optionally followed by a STEPBible sense letter (G4151G).", ["G4151 (pneuma)", "H7307 (ruach)", "G3875 (parakletos)"]);
  const want = p.ext ?? p.base;
  const rows = await db.all<StrongsRow>("SELECT " + cols + " FROM strongs WHERE id IN (?, ?)", [want, p.base]);
  const row = rows.find((r) => r.id === want);
  const base = rows.find((r) => r.id === p.base);
  if (row) return { row, base: row.id !== base?.id ? base : undefined };
  if (base) {
    const sib = await db.all<{ id: string }>("SELECT id FROM strongs WHERE base = ? AND id != base ORDER BY id", [p.base]);
    throw new ToolError("UNKNOWN_SENSE", p.base + " has no sense " + want + " in the STEPBible tagging. " +
      (sib.length ? "Attested senses of " + p.base + ": " + sib.map((s) => s.id).join(", ") + "." : p.base + " has no lettered senses."),
      [p.base + " (all senses)", ...sib.map((s) => s.id)]);
  }
  const range = p.lang === "G"
    ? "Standard Strong's Greek is G1-G5624 (G3203-G3302 are unused), and STEPBible's tagging adds extended numbers above G5624 (for example G6063, a form of οἶδα); this dataset has the extended numbers that appear in STEPBible's TBESG lexicon or TAGNT/TAHOT tagging, and " + want + " is not one of them."
    : "Standard Strong's Hebrew is H1-H8674; STEPBible's H9000-H9099 are prefix/suffix codes, not words. " + want + " is not in this dataset.";
  throw new ToolError("UNKNOWN_STRONGS", "No Strong's entry " + want + " in this dataset. " + range,
    p.lang === "G" ? ["Hebrew/Aramaic numbers start with H (e.g. H" + p.num + ")", "G4151 (pneuma)", "G6063 (an extended number: a form of G1492)"] : ["Greek numbers start with G (e.g. G" + p.num + ")", "H7307 (ruach)"]);
}
function occSummary(r: { lang: string; occ_verses: number; occ_words: number; occ_words_tr: number | null; occ_words_na: number | null }) {
  return r.lang === "G"
    ? { verses: r.occ_verses, words_all_editions: r.occ_words, words_tr: r.occ_words_tr, words_na: r.occ_words_na }
    : { verses: r.occ_verses, words: r.occ_words };
}
const isExtendedGreek = (id: string) => id[0] === "G" && Number(id.slice(1).replace(/\D/g, "")) > 5624;
/** What STEPBible says about the range an extended Greek number is in (TBESG header, paraphrased closely). */
function extendedGreekRange(id: string): string {
  const n = Number(id.slice(1).replace(/\D/g, ""));
  if (n <= 6090) return "extra numbers from the NASB, mainly for variant words Strong did not number (G6000-G6090)";
  if (n <= 6099) return "extra Greek for variants that are in neither NASB nor the Apostolic Bible (G6091-G6099)";
  if (n <= 9979) return "extra Greek from the Apostolic Bible Project, mainly LXX words not found in the New Testament (G6100-G9979)";
  if (n <= 9999) return "extra Greek for variants that are in neither NASB nor the Apostolic Bible (G9980-G9999)";
  if (n <= 19999) return "Greek equivalents of Hebrew numbers, for names and transliterated words (G10000-G19999)";
  return "words the full LSJ entry says occur in the LXX but that the Apostolic Bible tagging does not use (G20000-G20199)";
}

interface XwalkRow { from_id: string; relation: string; to_id: string; to_base: string; raw: string; id: string; lemma: string | null; gloss: string | null; lang: string; occ_verses: number | null; occ_words: number | null; occ_words_tr: number | null; occ_words_na: number | null }
/** STEPBible's own statements of how a number relates to others (TBESG "G6063 = a Form of G1492H"), with each related id's own counts. Nothing is merged or inferred. */
async function crosswalk(db: Db, row: { id: string; base: string; senses: string | null }) {
  const senseIds = row.id === row.base && row.senses ? (JSON.parse(row.senses) as { id: string }[]).map((s) => s.id) : [];
  const mine = [...new Set([row.id, row.base, ...senseIds])];
  const [out, inc] = await Promise.all([
    db.all<XwalkRow>("SELECT x.from_id, x.relation, x.to_id, x.to_base, x.raw, t.id AS id, t.lemma, t.gloss, t.lang, t.occ_verses, t.occ_words, t.occ_words_tr, t.occ_words_na FROM strongs_xwalk x LEFT JOIN strongs t ON t.id = x.to_id WHERE x.from_id IN (SELECT value FROM json_each(?)) ORDER BY x.from_id, x.to_id", [JSON.stringify(mine)]),
    db.all<XwalkRow>("SELECT x.from_id, x.relation, x.to_id, x.to_base, x.raw, f.id AS id, f.lemma, f.gloss, f.lang, f.occ_verses, f.occ_words, f.occ_words_tr, f.occ_words_na FROM strongs_xwalk x LEFT JOIN strongs f ON f.id = x.from_id WHERE x.to_base = ? ORDER BY x.from_id", [row.base]),
  ]);
  const card = (r: XwalkRow, who: "to" | "from") => {
    const id = who === "to" ? r.to_id : r.from_id;
    const l = who === "to" ? r.to_id[0] : r.from_id[0];
    const base = normTag(id)?.base ?? id;
    return {
      relation: r.relation, id, ...(base !== id ? { base_id: base } : {}),
      ...(r.id ? { lemma: r.lemma, gloss: r.gloss, occurrences: occSummary({ lang: l, occ_verses: r.occ_verses ?? 0, occ_words: r.occ_words ?? 0, occ_words_tr: r.occ_words_tr, occ_words_na: r.occ_words_na }) } : {}),
      ...(who === "to" && r.raw !== r.to_id && /[()+]/.test(r.raw) ? { as_listed: r.raw } : {}),
    };
  };
  const referencedBy = inc.filter((r) => row.id === row.base || r.to_id === row.id || r.to_id === row.base);
  return { relations: out.map((r) => ({ ...(r.from_id !== row.id ? { from: r.from_id } : {}), ...card(r, "to") })), referenced_by: referencedBy.map((r) => card(r, "from")) };
}
const crosswalkNotes = (id: string, x: { relations: { relation: string; id: string }[]; referenced_by: { relation: string; id: string }[] }, counts: string): string[] => {
  const n: string[] = [];
  if (x.relations.length) n.push("crosswalk: STEPBible's TBESG lists " + id + " as " + x.relations.map((r) => r.relation + " " + r.id).join("; ") + ". " + counts);
  if (x.referenced_by.length) n.push("crosswalk: STEPBible's TBESG lists " + x.referenced_by.map((r) => r.id + " as " + r.relation + " " + id).join("; ") + ". " + counts);
  return n;
};
const SEPARATE_COUNTS = "Counts are kept separate and nothing is merged: words tagged with a related id are not counted under this one (look each id up for its own counts).";

async function strongsLookup(db: Db, a: Record<string, unknown>) {
  const { row, base } = await loadStrongs(db, a.id, STRONGS_COLS + ", '' AS verses");
  const full = a.full_definition === true;
  let def = row.definition ?? base?.definition ?? null;
  let truncated = false;
  if (def && !full && def.length > 1500) { def = cutText(def, 1500); truncated = true; }
  const notes: string[] = [];
  if (truncated) notes.push("Definition truncated to about 1500 characters (at a word boundary, never inside brackets or parentheses); pass full_definition: true for the whole entry.");
  const heb = row.lang === "H" ? await hebrewDefinitions(db, row, base, full, notes) : null;
  if (row.lang === "H") notes.push("lemma, gloss and transliteration (the most frequent inflected form) come from STEPBible TAHOT; definitions.strongs (Strong's 1890) and definitions.bdb (Brown-Driver-Briggs) are two separate sources, each labelled.");
  if (row.lang === "G") notes.push("Greek counts: words_tr = Textus Receptus (Scrivener 1894, the KJV's Greek); words_na = Nestle-Aland 27/28; words_all_editions = union of TAGNT editions.");
  const ext = isExtendedGreek(row.id);
  if (ext) notes.push(row.id + " is one of STEPBible's extended Greek numbers, outside Strong's original G1-G5624: " + extendedGreekRange(row.id) + ". Its definition is TBESG's, not necessarily Abbott-Smith's (see definition_basis).");
  const xw = await crosswalk(db, row);
  const hasX = xw.relations.length || xw.referenced_by.length;
  if (hasX) notes.push(...crosswalkNotes(row.id, xw, SEPARATE_COUNTS));
  else if (ext) notes.push("STEPBible's TBESG lists no standard Strong's number related to " + row.id + ".");
  const wg = row.word_glosses ? (JSON.parse(row.word_glosses) as [string, number][]) : null;
  const glossSrc = row.lang === "G" ? "tbesg" : "tahot";
  if (wg?.length && row.gloss && !wg.some(([g]) => g.toLowerCase().replace(/[^a-z]/g, "") === row.gloss!.toLowerCase().replace(/[^a-z]/g, "")))
    notes.push("gloss is the lexicon gloss (" + (row.lang === "G" ? "TBESG, Abbott-Smith based" : "TAHOT lexical tag") + "); word_glosses are the contextual English glosses STEPBible attaches to each tagged word in " + (row.lang === "G" ? "TAGNT" : "TAHOT") + " (what get_passage original: \"words\" shows). They are different sources and can differ.");
  if (row.senses || row.id !== row.base) notes.push(SENSE_NOTE);
  const basis = row.lang === "G" && def
    ? (ext ? "TBESG brief lexicon, extended number: per the TBESG header the definitions are Abbott-Smith's where he has one, otherwise Middle Liddell or STEPBible scholars'; the file does not say which for this entry. Bracketed and parenthetical remarks inside a definition are the cited lexicographer's, not this server's."
            : "Abbott-Smith, A Manual Greek Lexicon of the New Testament (1922), as edited by STEPBible's TBESG; remarks in brackets or parentheses (e.g. [in LXX chiefly for ידע]) are Abbott-Smith's own, not STEPBible's or this server's.")
    : null;
  const defFlags = row.lang === "G" && def ? strongsFlags(row.base) : [];
  // Thayer's Greek-English Lexicon (1889): a second, separately labelled Greek definition, on the base number (sense ids read their base's entry).
  const thRaw = row.lang === "G" ? (row.thayer ?? base?.thayer ?? null) : null;
  let thayer: Record<string, unknown> | null = null;
  let thayerHint: Record<string, unknown> | null = null;
  const wantThayer = a.thayer === true || a.thayer === "true";
  if (a.thayer != null && typeof a.thayer !== "boolean" && a.thayer !== "true" && a.thayer !== "false") throw new ToolError("INVALID_ARGUMENT", "thayer must be true or false.", ["{id: \"" + row.id + "\", thayer: true}"]);
  if (thRaw && !wantThayer) thayerHint = { available: true, source: "thayer", how: "Pass thayer: true to add Thayer's Greek-English Lexicon (1889) entry for " + row.base + ": fuller classical and NT usage detail than the brief definition above." };
  if (thRaw && wantThayer) {
    const [headword, text] = JSON.parse(thRaw) as [string, string];
    const cut = !full && text.length > 1500;
    thayer = { source: "thayer", strongs: row.base, headword, definition: cut ? cutText(text, 1500) : text, ...(cut ? { truncated: true, full_length: text.length } : {}) };
    if (cut && !truncated) notes.push("thayer.definition truncated to about 1500 characters; pass full_definition: true for the whole entry.");
    if (row.id !== row.base) notes.push("Thayer's entries are keyed to plain Strong's numbers; thayer shows the entry for " + row.base + ", not one for the sense " + row.id + ".");
    notes.push("definition (Abbott-Smith via TBESG) and thayer (Thayer's 1889 lexicon, keyed to Strong's numbers by the Every Promise edition) are two separate lexicons, each labelled; neither is this server's wording. Thayer's text is served as digitized, including abbreviations of the editions he cites (L T Tr WH = Lachmann, Tischendorf, Tregelles, Westcott-Hort; Rec. = Textus Receptus) and occasional transcription artifacts.");
  }
  return {
    id: row.id, ...(row.id !== row.base ? { base_id: row.base } : {}),
    language: row.lang === "G" ? "Greek" : "Hebrew/Aramaic",
    lemma: row.lemma, transliteration: row.translit, ...(row.morph ? { part_of_speech: row.morph } : {}),
    gloss: row.gloss, ...(row.gloss ? { gloss_source: glossSrc } : {}),
    ...(wg?.length ? { word_glosses: { source: row.lang === "G" ? "tagnt" : "tahot", top: wg } } : {}),
    ...(heb ? { definitions: heb.defs } : { definition: def, ...(def ? { definition_source: "tbesg", ...(basis ? { definition_basis: basis } : {}), ...(defFlags.length ? { definition_flags: defFlags.map((k) => k.id) } : {}) } : {}) }),
    ...(thayer ? { thayer } : {}),
    ...(thayerHint ? { thayer_hint: thayerHint } : {}),
    ...(row.senses ? { senses: JSON.parse(row.senses) } : {}),
    ...(hasX ? { crosswalk: { source: "tbesg", ...xw } } : {}),
    occurrences: occSummary(row),
    ...(defFlags.length ? { source_flags: defFlags.map(flagOf) } : {}),
    ...(notes.length ? { notes } : {}),
    attribution: attribution(heb ? heb.ids : ["tbesg", "tagnt", ...(thayer ? ["thayer"] : [])], !a.cursor),
  };
}

/** The distinct parts of speech and morphology features the words of one id actually carry (from its packed morph list). */
async function idMorphProfile(db: Db, mitems: string[]) {
  const ids = new Set<number>();
  for (const it of mitems) for (const tok of it.split(".")) {
    const c = tok.charCodeAt(0);
    const body = c === 84 || c === 78 || c === 79 ? tok.slice(1) : tok;
    ids.add(body === "_" || body === "" ? 0 : parseInt(body, 36));
  }
  ids.delete(0);
  const rows = ids.size ? await db.all<{ n: number; code: string; feat: string }>("SELECT n, code, feat FROM morph_codes WHERE n IN (SELECT value FROM json_each(?))", [JSON.stringify([...ids])]) : [];
  const keys = new Set<string>(), functions = new Set<string>(), values = new Map<string, Set<string>>(), codes: string[] = [];
  for (const r of rows) {
    const f = JSON.parse(r.feat) as Record<string, string>;
    codes.push(r.code);
    if (f.function) functions.add(f.function);
    for (const [k, v] of Object.entries(f)) { keys.add(k); (values.get(k) ?? values.set(k, new Set()).get(k)!).add(v); }
  }
  return { keys, functions, values, codes };
}

/** The "add words: true ..." hint, with a morph filter example that uses a feature the id's own words actually have (Greek nouns: case; Hebrew verbs: stem; Hebrew nouns: state ...). */
async function morphHint(db: Db, row: { id: string; lang: string; word_morph?: string | null }): Promise<string> {
  const base = "Add words: true for the matching Hebrew/Greek words, their morph codes and a morph_legend";
  const p = await idMorphProfile(db, (row.word_morph ?? "").split(","));
  const order = row.lang === "G" ? ["case", "tense", "gender", "number", "voice", "mood", "person", "function"] : ["stem", "state", "form", "gender", "number", "person", "tense", "function"];
  for (const k of order) {
    const vals = [...(p.values.get(k) ?? [])].filter((v) => v && v.toLowerCase() !== "none");
    if (vals.length) return base + ", or morph: {\"" + k + "\": \"" + vals.sort()[0].toLowerCase() + "\"} to filter by parsing.";
  }
  return base + ".";
}

async function strongsOccurrences(db: Db, a: Record<string, unknown>) {
  const wantMorph = a.morph != null || a.morph_code != null;
  const wantWords = a.words === true;
  const { row } = await loadStrongs(db, a.id, "id, base, lang, lemma, translit, gloss, senses, occ_words, occ_words_tr, occ_words_na, occ_verses, verses, NULL AS definition, NULL AS def_source, NULL AS morph, NULL AS word_glosses, " + "word_morph");
  const limit = intArg(a.limit, "limit", wantWords ? 25 : 50, 1, wantWords ? 50 : 200);
  const offset = decCursor(a.cursor);
  const edition = String(a.edition ?? "all").toLowerCase();
  if (!["all", "tr", "na"].includes(edition)) throw new ToolError("INVALID_ARGUMENT", "edition must be \"all\", \"tr\" (Textus Receptus) or \"na\" (Nestle-Aland).");
  if (row.lang === "H" && edition !== "all") throw new ToolError("INVALID_ARGUMENT", "edition \"" + edition + "\" applies to Greek only (TR and NA are Greek text editions); " + row.id + " is Hebrew/Aramaic, which has a single text (TAHOT). Omit edition.", ["Omit edition for Hebrew/Aramaic ids"]);
  const rs = bookRanges(booksArg(a.books), a.testament as string | undefined);
  const textTr = a.translation === "none" ? null : translationArg(a.translation, "kjv");
  const sel = await resolveMorph(db, row.lang, a);
  const items = unpackVerses(row.verses);
  const mitems = sel ? (row.word_morph ?? "").split(",") : null;
  if (sel && mitems!.length !== items.length) throw new ToolError("INTERNAL", "Morphology index for " + row.id + " is out of step with its verse list; rebuild the database with npm run build-db.");
  // A morph filter must be able to apply to this id's words at all (a noun has no tense): if not, say so instead of returning an unexplained zero.
  let profile: Awaited<ReturnType<typeof idMorphProfile>> | null = null;
  if (sel) {
    profile = await idMorphProfile(db, mitems!);
    const crit = sel.criteria;
    const bad = Object.keys(crit).filter((k) => k !== "code" && !profile!.keys.has(k));
    const mineHint = row.id + "'s words are tagged " + ([...profile.functions].join("/") || "without a part of speech") + (profile.codes.length ? " (" + profile.codes.slice(0, 12).join(", ") + (profile.codes.length > 12 ? ", ..." : "") + ")" : "") + "; features that apply: " + [...profile.keys].join(", ") + ".";
    if (bad.length) throw new ToolError("INVALID_ARGUMENT", "morph." + bad.join(", morph.") + " does not apply to " + row.id + ": " + mineHint, ["Use only the features listed", "Omit morph to list every occurrence"]);
    const kind = (c: string) => (c.includes("-") ? c.split("-")[0] : c.slice(0, 2));
    if (crit.code && !profile.codes.some((c) => sel.codes.has(c)) && [...sel.codes].every((c) => !profile!.codes.some((x) => kind(x) === kind(c)))) throw new ToolError("INVALID_ARGUMENT", "morph_code " + crit.code + " does not apply to " + row.id + ": " + mineHint, ["Use a code of the kind listed"]);
  }
  const useEd = row.lang === "G" && edition !== "all";
  // n = words counted for this verse (all editions, or the chosen edition; only words matching the morph filter when one is given)
  const counted = items.map((x, i) => {
    const c = mitems ? morphCounts(mitems[i], sel!.ids) : { all: x.all, tr: x.tr, na: x.na };
    return { x, c, n: !useEd ? c.all : edition === "tr" ? c.tr : c.na };
  }).filter((y) => y.n > 0 && inRanges(y.x.vid, rs));
  const page = counted.slice(offset, offset + limit);
  const texts = textTr ? await fetchTexts(db, textTr, page.map((y) => y.x.vid)) : null;
  const words = counted.reduce((s, y) => s + y.n, 0);
  const isBase = row.id === row.base;
  // word rows: the words of this id in each page verse (restricted by the morph filter), from the per-chapter original-word rows
  const wordRows = new Map<number, Record<string, unknown>[]>();
  let legend: Map<string, string> | null = null;
  let sawSub = false;
  if (wantWords) {
    const orig = await loadOrigWords(db, page.map((y) => y.x.vid));
    const codes = new Set<string>();
    for (const y of page) {
      const out: Record<string, unknown>[] = [];
      for (const w of (orig.get(y.x.vid) ?? []).map(splitWord)) {
        for (const c of wordComponents(w)) {
          const n = normTag(c.s);
          if (!n || (n.base !== row.id && n.ext !== row.id)) continue;
          if (sel && !sel.codes.has(c.m)) continue;
          if (useEd && row.lang === "G" && w.ed && w.ed !== edition.toUpperCase()) continue;
          const o: Record<string, unknown> = { word: w.word, translit: w.translit };
          if (isBase && n.ext !== n.base) o.strongs = n.ext;
          if (c.m) { o.morph = c.m; codes.add(c.m); }
          if (w.flag === "S") { o.subscription = true; sawSub = true; }
          out.push(o);
        }
      }
      wordRows.set(y.x.vid, out);
    }
    legend = await morphParse(db, codes);
  }
  const src = [row.lang === "G" ? "tagnt" : "tahot", ...(wantWords || sel ? [row.lang === "G" ? "tegmc" : "tehmc"] : []), ...(textTr ? [textTr] : []), "tvtms"];
  const xw = !a.cursor ? await crosswalk(db, row) : { relations: [], referenced_by: [] };
  const hasX = xw.relations.length || xw.referenced_by.length;
  const lettered = (isBase && row.senses) || !isBase;
  const zeroNote = (() => {
    if (!sel || counted.length || !profile) return [];
    const inCorpus = items.reduce((s, x, i) => s + morphCounts(mitems![i], sel.ids).all, 0);
    if (inCorpus > 0) return ["No match inside the books/testament filter; " + row.id + " has " + inCorpus + " word" + (inCorpus === 1 ? "" : "s") + " with that parsing elsewhere."];
    const vals = Object.keys(sel.criteria).filter((k) => k !== "code" && profile!.values.has(k)).map((k) => k + ": " + [...profile!.values.get(k)!].join(", "));
    return ["No word of " + row.id + " matches the morph filter (" + Object.entries(sel.criteria).map(([k, v]) => k + "=" + String(v)).join(", ") + "). This feature applies to it but the value does not occur; values its words do have: " + (vals.join("; ") || [...profile.codes].join(", ")) + "."];
  })();
  const occurrenceRows = page.map((y) => {
    const x = y.x;
    const o: Record<string, unknown> = { id: osisOf(x.vid) };
    if (y.n > 1) o.count = y.n;
    if (row.lang === "G" && edition === "all") { if (y.c.tr === 0) o.editions = "not in TR"; else if (y.c.na === 0) o.editions = "not in NA"; }
    if (texts) o.text = texts.get(x.vid) ?? null;
    if (wantWords) o.words = wordRows.get(x.vid) ?? [];
    return o;
  });
  // known source defects in the tagging of a listed verse (e.g. the G3109 tag on Krētōn in the Titus 3:15 subscription) are flagged on the id the defect tags the word with
  const occFlags = (base: string, rows: Record<string, unknown>[]) => base === "G3109" ? verseFlags("tagnt", rows.map((o) => String(o.id))) : [];
  const hintText = !wantWords && !sel ? await morphHint(db, row) : "";
  const makeOcc = (n: number) => {
  const next = offset + n < counted.length ? encCursor(offset + n) : undefined;
  return {
    id: row.id, ...(isBase ? {} : { base_id: row.base }), lemma: row.lemma, transliteration: row.translit, gloss: row.gloss,
    ...(row.lang === "G" ? { edition } : {}),
    ...(sel ? { morph_filter: { ...sel.criteria, codes_matched: sel.codes.size } } : {}),
    total_verses: counted.length, total_words: words,
    ...(rs || sel ? {} : { all_counts: occSummary(row) }),
    ...(isBase && row.senses ? { senses: JSON.parse(row.senses) } : {}),
    ...(hasX ? { crosswalk: { source: "tbesg", ...xw } } : {}),
    returned: n,
    ...(next ? { next_cursor: next } : {}),
    occurrences: occurrenceRows.slice(0, n),
    ...(occFlags(row.base, occurrenceRows.slice(0, n)).length ? { source_flags: occFlags(row.base, occurrenceRows.slice(0, n)).map(flagOf) } : {}),
    ...(legend && legend.size ? { morph_legend: Object.fromEntries(legend) } : {}),
    notes: [
      "Verse ids use English (KJV) numbering; source Hebrew/Greek numbering is mapped via STEPBible data.",
      ...(isBase && row.senses ? ["Includes every STEPBible sense of " + row.base + "; senses = per-sense counts over the whole corpus. Pass a lettered id (e.g. " + (JSON.parse(row.senses)[0]?.id ?? row.base + "G") + ") to list one sense only."]
        : !isBase ? ["Only words tagged with STEPBible sense " + row.id + "; pass " + row.base + " for all senses."] : []),
      ...(lettered ? [SENSE_NOTE] : []),
      ...(isExtendedGreek(row.id) ? [row.id + " is one of STEPBible's extended Greek numbers, outside Strong's original G1-G5624: " + extendedGreekRange(row.id) + "."] : []),
      ...(hasX ? crosswalkNotes(row.id, xw, "Their words are NOT included in total_verses/total_words here; call this tool with the related id for its own list.") : []),
      ...(sel ? ["morph filter (" + Object.entries(sel.criteria).map(([k, v]) => k + "=" + v).join(", ") + "): total_words and count cover only the words of " + row.id + " with a matching morph code."] : []),
      ...zeroNote,
      ...(wantWords ? [MORPH_NOTE + " morph_legend gives STEPBible's expansion of each code shown."]
        : sel ? ["Add words: true to see the matching words with their morph codes and a morph_legend (STEPBible's expansion of each code)."]
        : [hintText]),
      ...(sawSub ? [SUBSCRIPTION_NOTE_TEXT] : []),
      ...(textTr === "kjv" && page.length ? [KJV_NOTE] : []),
      ...(n < page.length ? ["Page shortened to " + n + " verses to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : []),
    ],
    attribution: attribution(src, !a.cursor),
  };
  };
  return fitResponse(occurrenceRows.length, occurrenceRows.map((o) => byteLen(JSON.stringify(o)) + 1), makeOcc);
}

/** Decode the packed occurrence list written by scripts/build-db.ts ("<base36 delta>[:all.tr.na]", comma-separated). */
export function unpackVerses(packed: string) {
  const out: { vid: number; all: number; tr: number; na: number }[] = [];
  if (!packed) return out;
  let prev = 0;
  for (const s of packed.split(",")) {
    const i = s.indexOf(":");
    prev += parseInt(i < 0 ? s : s.slice(0, i), 36);
    const parts = i < 0 ? [1] : s.slice(i + 1).split(".").map(Number);
    const all = parts[0];
    out.push({ vid: prev, all, tr: parts[1] ?? all, na: parts[2] ?? all });
  }
  return out;
}

// ------------------------------------------------------------------ morphology (STEPBible TAGNT/TAHOT codes + TEGMC/TEHMC expansions)
const MORPH_KEYS = ["function", "stem", "form", "tense", "voice", "mood", "person", "case", "number", "gender", "state", "action", "extra", "name_type"];
const MORPH_NOTE = "Morph codes are STEPBible's tagging (TAGNT/TAHOT); their expansions are STEPBible's TEGMC/TEHMC text, verbatim. Hebrew verb tense, voice and mood are derived by STEPBible from stem and form (likely, not definite).";

interface MorphSel { ids: Set<number>; codes: Set<string>; criteria: Record<string, string>; }
const personVariants = (v: string) => {
  const ORD = ["1st", "2nd", "3rd"], WORD = ["first", "second", "third"];
  const i = [ORD.indexOf(v), WORD.indexOf(v), ["1", "2", "3"].indexOf(v)].find((x) => x >= 0);
  return i == null ? [v] : [ORD[i], WORD[i]];
};

/** Resolve the morph / morph_code arguments to the set of morph_codes.n (and code strings) they select for one language. */
async function resolveMorph(db: Db, lang: string, a: Record<string, unknown>): Promise<MorphSel | null> {
  const m = a.morph, mc = a.morph_code;
  if (m == null && mc == null) return null;
  const langName = lang === "G" ? "Greek" : "Hebrew/Aramaic";
  const crit: Record<string, string> = {};
  const clauses: { sql: string; params: unknown[]; label: string; key?: string }[] = [];
  if (m != null) {
    if (typeof m !== "object" || Array.isArray(m)) throw new ToolError("INVALID_ARGUMENT", "morph must be an object of features, e.g. {\"case\": \"genitive\"}. Features: " + MORPH_KEYS.join(", ") + ".");
    for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
      const key = k.toLowerCase().trim().replace(/[\s-]+/g, "_");
      if (!MORPH_KEYS.includes(key)) throw new ToolError("INVALID_ARGUMENT", "Unknown morph feature \"" + k + "\". Features: " + MORPH_KEYS.join(", ") + ".", ["{\"case\": \"genitive\"}", "{\"tense\": \"Aorist\", \"mood\": \"Participle\"}"]);
      if (typeof v !== "string" || !v.trim()) throw new ToolError("INVALID_ARGUMENT", "morph." + k + " must be a non-empty string, e.g. \"genitive\".");
      const vals = key === "person" ? personVariants(v.trim().toLowerCase()) : [v.trim().toLowerCase()];
      crit[key] = v.trim();
      clauses.push({ sql: "json_extract(feat, '$." + key + "') COLLATE NOCASE IN (" + vals.map(() => "?").join(",") + ")", params: vals, label: key + "=" + v.trim(), key });
    }
  }
  if (mc != null) {
    if (typeof mc !== "string" || !/^[A-Za-z0-9*?\/+-]{1,40}$/.test(mc)) throw new ToolError("INVALID_ARGUMENT", "morph_code must be a STEPBible code, optionally with * or ? wildcards, e.g. \"N-GSN\", \"V-*\" or \"HVqp3ms\".");
    crit.code = mc;
    clauses.push({ sql: "code GLOB ?", params: [mc], label: "code " + mc });
  }
  const run = (cs: typeof clauses) => db.all<{ n: number; code: string }>("SELECT n, code FROM morph_codes WHERE lang = ?" + cs.map((c) => " AND " + c.sql).join(""), [lang, ...cs.flatMap((c) => c.params)]);
  const rows = await run(clauses);
  if (!rows.length) {
    for (const c of clauses) {
      if ((await run([c])).length) continue;
      if (c.key) {
        const vals = await db.all<{ v: string }>("SELECT DISTINCT json_extract(feat, '$." + c.key + "') AS v FROM morph_codes WHERE lang = ? AND v IS NOT NULL ORDER BY v", [lang]);
        throw new ToolError("INVALID_ARGUMENT", vals.length
          ? "No " + langName + " morphology code has " + c.label + ". " + langName + " values for " + c.key + ": " + vals.map((x) => x.v).slice(0, 40).join(", ") + "."
          : langName + " morphology codes have no \"" + c.key + "\" feature (e.g. Hebrew has no case; Greek has no stem or state).");
      }
      throw new ToolError("INVALID_ARGUMENT", "No " + langName + " morphology code matches " + c.label + ". " + (lang === "G" ? "Greek codes look like N-GSN, V-PAI-3S, CONJ." : "Hebrew/Aramaic codes start with H or A, e.g. HVqp3ms, HNcfsa."));
    }
    throw new ToolError("INVALID_ARGUMENT", "No " + langName + " morphology code combines " + clauses.map((c) => c.label).join(" and ") + ".");
  }
  return { ids: new Set(rows.map((r) => r.n)), codes: new Set(rows.map((r) => r.code)), criteria: crit };
}

/** Count the words of one packed occurrence item (tokens "[T|N|O]<morph id base36>" joined by ".") that satisfy the morph selection. */
function morphCounts(tokens: string, sel: Set<number> | null) {
  let all = 0, tr = 0, na = 0, s = 0;
  const n = tokens.length;
  for (let i = 0; i <= n; i++) { // hand-rolled split: this runs once per verse of the most common words (G3588 has 7,070 verses)
    if (i !== n && tokens.charCodeAt(i) !== 46) continue;
    const c = tokens.charCodeAt(s);
    const flag = c === 84 ? "T" : c === 78 ? "N" : c === 79 ? "O" : "";
    const body = tokens.slice(flag ? s + 1 : s, i);
    s = i + 1;
    if (sel && !sel.has(body === "_" ? 0 : parseInt(body, 36))) continue;
    all++;
    if (flag === "" || flag === "T") tr++;
    if (flag === "" || flag === "N") na++;
  }
  return { all, tr, na };
}

interface WordRow { word: string; translit: string; strongs: string; gloss: string; ed: string; morph: string; parts: string; flag: string }
function splitWord(s: string): WordRow {
  const p = s.split("|");
  return { word: p[0] ?? "", translit: p[1] ?? "", strongs: p[2] ?? "", gloss: p[3] ?? "", ed: p[4] ?? "", morph: p[5] ?? "", parts: p[6] ?? "", flag: p[7] ?? "" };
}
/** The (Strong's, morph code) pairs of a stored word: several for merged Greek words and Hebrew words with prefixes. Hebrew codes after the first lose their language letter in the source ("HR/Ncfsa"); it is restored here. */
function wordComponents(w: WordRow): { s: string; m: string }[] {
  const segs = w.parts ? w.parts.split("/") : [w.strongs];
  const ms = w.morph ? w.morph.split("/") : [];
  const full = ms.map((x, i) => (i > 0 && x && /^[HA]/.test(ms[0]) && segs[0][0] === "H" ? ms[0][0] + x : x));
  if (segs.length === full.length) return segs.map((s, i) => ({ s, m: full[i] }));
  if (segs.length === 1) return [{ s: segs[0], m: w.morph }];
  return segs.map((s) => ({ s, m: "" }));
}
async function morphParse(db: Db, codes: Iterable<string>): Promise<Map<string, string>> {
  const list = [...new Set([...codes].filter(Boolean))];
  if (!list.length) return new Map();
  const rows = await db.all<{ code: string; parse: string | null }>("SELECT code, parse FROM morph_codes WHERE code IN (SELECT value FROM json_each(?))", [JSON.stringify(list)]);
  return new Map(rows.filter((r) => r.parse).map((r) => [r.code, r.parse!]));
}
async function loadOrigWords(db: Db, vids: number[]): Promise<Map<number, string[]>> {
  const chs = [...new Set(vids.map((v) => Math.floor(v / 1000)))];
  const rows = await db.all<{ chapter: number; words: string }>("SELECT chapter, words FROM orig_words WHERE chapter IN (SELECT value FROM json_each(?))", [JSON.stringify(chs)]);
  const out = new Map<number, string[]>();
  for (const r of rows) { const o = JSON.parse(r.words) as Record<string, string[]>; for (const [v, w] of Object.entries(o)) out.set(r.chapter * 1000 + Number(v), w); } // a chapter may span several parts
  return out;
}

// ------------------------------------------------------------------ tagged_text
const MAX_TAGGED_VERSES = 100;
async function taggedText(db: Db, a: Record<string, unknown>) {
  const ref = a.reference;
  if (typeof ref !== "string") throw new ToolError("INVALID_ARGUMENT", "reference is required, e.g. \"John 3:8\" or \"Genesis 1:1-3\".");
  if (a.compact != null && typeof a.compact !== "boolean") throw new ToolError("INVALID_ARGUMENT", "compact must be true or false.");
  const compact = a.compact === true;
  const tr = a.translation == null || a.translation === "none" ? null : translationArg(a.translation, "kjv");
  const { ranges, all, scheme, notes: refNotes } = await readRefs(db, ref, a.versification);
  if (!all.length) throw new ToolError("INVALID_REFERENCE", "No verses found for \"" + ref + "\".", ["John 3:8", "Genesis 1:1-3"]);
  const offset = decCursor(a.cursor);
  const page = all.slice(offset, offset + MAX_TAGGED_VERSES);
  if (!page.length) throw new ToolError("INVALID_CURSOR", "Cursor is past the end of this passage (" + all.length + " verses). Omit the cursor to start at the beginning.");
  const [orig, texts] = await Promise.all([loadOrigWords(db, page), tr ? fetchTexts(db, tr, page) : Promise.resolve(null)]);
  const codes = new Set<string>();
  const stored = page.map((vid) => ({ vid, words: (orig.get(vid) ?? []).map(splitWord) }));
  for (const v of stored) for (const w of v.words) for (const c of wordComponents(w)) if (c.m) codes.add(c.m);
  const parse = await morphParse(db, codes);
  let sawSub = false, sawSense = false;
  const rows = stored.map(({ vid, words }) => {
    const lang = vid < 40_000_000 ? "Hebrew/Aramaic" : "Greek";
    const usedCodes = new Set<string>();
    const wordsOut = words.map((w) => {
      const comps = wordComponents(w);
      if (/^[GH]\d+[A-Z]$/.test(w.strongs)) sawSense = true;
      if (w.flag === "S") sawSub = true;
      for (const c of comps) if (c.m) usedCodes.add(c.m);
      if (compact) {
        // [word, translit, gloss, strongs, morph, extra?]: no keys and no parse text; extra only when the word has parts, an edition mark or is a subscription word
        const extra: Record<string, unknown> = {};
        if (comps.length > 1) extra.parts = comps.map((c) => [normTag(c.s)?.ext ?? c.s, c.m]);
        if (w.ed) extra.edition = w.ed;
        if (w.flag === "S") extra.subscription = true;
        // a word with several parts has no single code: the slot carries STEPBible's own slash-joined code string (e.g. "HR/Ncfsa"), the same codes as extra.parts, in the same order
        const joined = comps.length === 1 ? comps[0].m : comps.every((c) => c.m) ? comps.map((c) => c.m).join("/") : w.morph;
        return [w.word, w.translit, w.gloss, w.strongs, joined, ...(Object.keys(extra).length ? [extra] : [])];
      }
      const o: Record<string, unknown> = { word: w.word, translit: w.translit, gloss: w.gloss, strongs: w.strongs };
      if (comps.length <= 1) { const c = comps[0]; if (c?.m) { o.morph = c.m; if (parse.has(c.m)) o.parse = parse.get(c.m); } }
      else o.parts = comps.map((c) => ({ strongs: normTag(c.s)?.ext ?? c.s, ...(c.m ? { morph: c.m } : {}), ...(parse.has(c.m) ? { parse: parse.get(c.m) } : {}) }));
      if (w.ed) o.edition = w.ed;
      if (w.flag === "S") o.subscription = true;
      return o;
    });
    return { vid, lang, id: osisOf(vid), ...(texts ? { text: texts.get(vid) ?? null } : {}), codes: usedCodes, words: wordsOut };
  });
  const make = (n: number) => {
    const kept = rows.slice(0, n);
    const nextOffset = offset + kept.length;
    const next = nextOffset < all.length ? encCursor(nextOffset) : undefined;
    const notes: string[] = [...refNotes];
    const empty = kept.filter((r) => !r.words.length).map((r) => r.id);
    if (empty.length) notes.push("No Hebrew/Greek words in STEPBible TAHOT/TAGNT for " + empty.join(", ") + " (the verse is absent from, or numbered differently in, that text).");
    const langs = new Set(kept.map((r) => r.lang));
    notes.push("Verse ids use English (KJV) numbering" + (scheme !== "english" ? " (your reference was read in " + scheme + " numbering and mapped)" : "") + ". strongs carries the STEPBible sense letter where it has one (G4151H); a word with several parts (merged Greek word, Hebrew prefix + word) lists each part's Strong's and morph under parts. H90xx are STEPBible's codes for Hebrew prefixes and suffixes (e.g. H9003 'in'), not Strong's numbers. Greek numbers above G5624 (e.g. G6063) are STEPBible's extended numbers: strongs_lookup shows how TBESG relates each to a standard number.");
    let legend: Record<string, string> | undefined;
    if (compact) {
      const used = new Set<string>();
      for (const r of kept) for (const c of r.codes) used.add(c);
      legend = {};
      for (const c of [...used].sort()) if (parse.has(c)) legend[c] = parse.get(c)!;
      notes.push("compact: each word is an array [word, translit, gloss, strongs, morph, extra?] (word_fields); extra is present only for a merged word (parts: [[strongs, morph], ...]), an edition mark or a subscription word; a word with several parts has no single morph code, so its morph slot is STEPBible's slash-joined code string (e.g. HR/Ncfsa = the codes of extra.parts in order); morph_legend gives STEPBible's expansion of every code used on this page instead of repeating it per word.");
    }
    notes.push(MORPH_NOTE);
    if (sawSense) notes.push(SENSE_NOTE);
    if (sawSub) notes.push(SUBSCRIPTION_NOTE_TEXT);
    if (tr === "kjv") notes.push(KJV_NOTE);
    if (next) notes.push("Passage has " + all.length + " verses; returned " + kept.length + " (the whole response is kept within " + MAX_BYTES_TEXT + " bytes and at most " + MAX_TAGGED_VERSES + " verses). Pass next_cursor to continue; compact: true fits more verses per page.");
    const src = ["tvtms"];
    if (kept.some((r) => r.lang === "Greek")) src.unshift("tagnt", "tegmc");
    if (kept.some((r) => r.lang !== "Greek")) src.unshift("tahot", "tehmc");
    const ids = kept.map((r) => r.id);
    const flags = [...verseFlags("tahot", ids), ...verseFlags("tagnt", ids)];
    return {
      reference: ranges.map(rangeLabel).join("; "),
      ...(scheme !== "english" ? { input_versification: scheme } : {}),
      language: langs.size === 1 ? [...langs][0] : "Hebrew/Aramaic and Greek",
      total: all.length, returned: kept.length,
      ...(next ? { next_cursor: next } : {}),
      verses: kept.map((r) => ({ id: r.id, ...(langs.size > 1 ? { language: r.lang } : {}), ...("text" in r ? { [tr!]: r.text } : {}), words: r.words })),
      ...(compact ? { word_fields: ["word", "translit", "gloss", "strongs", "morph", "extra?"] } : {}),
      ...(legend ? { morph_legend: legend } : {}),
      ...(flags.length ? { source_flags: flags.map(flagOf) } : {}),
      notes: [...notes],
      attribution: attribution([...src.filter((s) => s !== "tvtms"), ...(tr ? [tr] : []), ...(scheme !== "english" ? ["tvtms"] : [])], !a.cursor),
    };
  };
  return fitResponse(rows.length, rows.map((r) => byteLen(JSON.stringify(r.words)) + 80 + (r.text ? byteLen(r.text) : 0)), make);
}

// ------------------------------------------------------------------ cross_references
const MAX_XREF_VERSES = 200;
const MAX_XREF_TEXT_VERSES = 8;
/** Decode "<start36>[.<end36>]:<votes>" items written by scripts/build-db.ts. */
export function unpackXrefs(packed: string) {
  const out: { to: number; end: number; votes: number }[] = [];
  if (!packed) return out;
  for (const s of packed.split(",")) {
    const i = s.indexOf(":");
    const [a, z] = s.slice(0, i).split(".");
    const to = parseInt(a, 36);
    out.push({ to, end: z ? parseInt(z, 36) : to, votes: Number(s.slice(i + 1)) });
  }
  return out;
}
/** Compact OSIS range: John.3.16, Prov.8.22-30, Isa.52.13-53.12, 2John.1.1-3John.1.14. */
function osisRange(start: number, end: number) {
  if (start === end) return osisOf(start);
  const a = splitVid(start), z = splitVid(end);
  if (a.book !== z.book) return osisOf(start) + "-" + osisOf(end);
  if (a.ch === z.ch) return osisOf(start) + "-" + z.v;
  return osisOf(start) + "-" + z.ch + "." + z.v;
}
async function crossReferences(db: Db, a: Record<string, unknown>) {
  const ref = a.reference;
  if (typeof ref !== "string") throw new ToolError("INVALID_ARGUMENT", "reference is required, e.g. \"2 Corinthians 13:14\" or \"John 3:16-18\".");
  const order = String(a.order ?? "votes");
  if (order !== "votes" && order !== "canonical") throw new ToolError("INVALID_ARGUMENT", "order must be \"votes\" (most votes first, the default) or \"canonical\" (Genesis to Revelation by target).");
  const minVotes = intArg(a.min_votes, "min_votes", 0, -1000, 100000);
  const limit = intArg(a.limit, "limit", 25, 1, 100);
  const perVerse = a.per_verse == null ? null : intArg(a.per_verse, "per_verse", 3, 1, 50);
  const offset = decCursor(a.cursor);
  const rs = bookRanges(booksArg(a.books), a.testament as string | undefined);
  const textTr = a.translation == null || a.translation === "none" ? null : translationArg(a.translation, "kjv");
  const { ranges, all: verses, scheme, notes: refNotes } = await readRefs(db, ref, a.versification);
  if (!verses.length) throw new ToolError("INVALID_REFERENCE", "No verses found for \"" + ref + "\".", ["2 Corinthians 13:14", "John 3:16-18"]);
  if (verses.length > MAX_XREF_VERSES) throw new ToolError("INVALID_ARGUMENT", "\"" + ref + "\" spans " + verses.length + " verses; cross_references takes at most " + MAX_XREF_VERSES + " source verses per call.", ["Ask for a chapter or a shorter range", "Use books/testament/min_votes to narrow the targets"]);
  const chs = [...new Set(verses.map((v) => Math.floor(v / 1000)))];
  const rows = await db.all<{ chapter: number; data: string }>("SELECT chapter, data FROM xref WHERE chapter IN (SELECT value FROM json_each(?))", [JSON.stringify(chs)]);
  const packed = new Map<number, string>();
  for (const r of rows) for (const [v, p] of Object.entries(JSON.parse(r.data) as Record<string, string>)) packed.set(r.chapter * 1000 + Number(v), p);
  type Item = { from: number; to: number; end: number; votes: number };
  const found: Item[] = [];
  for (const vid of verses) for (const x of unpackXrefs(packed.get(vid) ?? "")) found.push({ from: vid, ...x });
  const inScope = found.filter((x) => inRanges(x.to, rs));
  let kept = inScope.filter((x) => x.votes >= minVotes);
  const excluded = inScope.length - kept.length;
  const byCanon = (p: Item, q: Item) => p.to - q.to || p.end - q.end || p.from - q.from;
  kept.sort(order === "votes" ? (p, q) => q.votes - p.votes || byCanon(p, q) : (p, q) => byCanon(p, q) || q.votes - p.votes);
  // per_verse (opt-in): keep each source verse's top n by votes, then list source verse by source verse (order applies within each verse)
  let capped = 0;
  if (perVerse != null) {
    const by = new Map<number, Item[]>();
    for (const x of [...kept].sort((p, q) => q.votes - p.votes || byCanon(p, q))) { const l = by.get(x.from) ?? (by.set(x.from, []), by.get(x.from)!); if (l.length < perVerse) l.push(x); else capped++; }
    const keep = new Set([...by.values()].flat());
    kept = kept.filter((x) => keep.has(x)).sort((p, q) => p.from - q.from || (order === "votes" ? q.votes - p.votes || byCanon(p, q) : byCanon(p, q) || q.votes - p.votes));
  }
  const page = kept.slice(offset, offset + limit);
  const spans = textTr ? page.map((x) => expandRange({ start: x.to, end: x.end })) : [];
  const texts = textTr ? await fetchTexts(db, textTr, [...new Set(spans.filter((s) => s.length <= MAX_XREF_TEXT_VERSES).flat())]) : null;
  const unmapped = await db.all<{ from_vid: number; to_ref: string; votes: number; reason: string }>("SELECT from_vid, to_ref, votes, reason FROM xref_unmapped WHERE from_vid IN (SELECT value FROM json_each(?)) ORDER BY from_vid, to_ref", [JSON.stringify(verses)]);
  const remapRows = await db.all<{ from_vid: number; to_vid: number; to_end: number; votes: number; from_orig: string | null; to_orig: string | null; scheme: string }>("SELECT from_vid, to_vid, to_end, votes, from_orig, to_orig, scheme FROM xref_remapped WHERE from_vid IN (SELECT value FROM json_each(?))", [JSON.stringify(verses)]);
  const remapOf = new Map(remapRows.map((r) => [r.from_vid + "|" + r.to_vid + "|" + r.to_end + "|" + r.votes, r]));
  const remappedOnPage = page.map((x) => remapOf.get(x.from + "|" + x.to + "|" + x.end + "|" + x.votes)).filter((x) => x != null);
  const single = verses.length === 1;
  const notes: string[] = [...refNotes];
  if (remappedOnPage.length) notes.push(remappedOnPage.length + " reference" + (remappedOnPage.length === 1 ? "" : "s") + " (marked remapped_from) used OpenBible's 3 John 1:15, which KJV numbering does not have (KJV 3 John has 14 verses). STEPBible's versification table (TVTMS, " + remappedOnPage[0].scheme + " tradition) equates it with KJV 3 John 1:14, so the id shown is 3John.1.14 and remapped_from gives OpenBible's original.");
  if (excluded) notes.push(excluded + " reference" + (excluded === 1 ? "" : "s") + " with fewer than " + minVotes + " net votes excluded" + (minVotes >= 0 ? " (OpenBible users vote references down; net-negative ones are excluded unless min_votes is negative, e.g. -100)." : "."));
  else if (minVotes >= 0 && !a.cursor) notes.push("Entries with net negative votes (users voted them down) are excluded by default; pass a negative min_votes (e.g. -100) to include them.");
  if (unmapped.length) notes.push(unmapped.length + " reference" + (unmapped.length === 1 ? "" : "s") + " from OpenBible could not be mapped to KJV numbering and " + (unmapped.length === 1 ? "is" : "are") + " listed under unmapped, not dropped.");
  if (texts && spans.some((s) => s.length > MAX_XREF_TEXT_VERSES)) notes.push("text is omitted for targets longer than " + MAX_XREF_TEXT_VERSES + " verses; fetch them with get_passage.");
  if (textTr === "kjv" && page.length) notes.push(KJV_NOTE);
  if (perVerse != null) notes.push("per_verse " + perVerse + ": at most " + perVerse + " reference" + (perVerse === 1 ? "" : "s") + " per source verse (its highest-voted), listed by source verse" + (order === "votes" ? ", most votes first within each verse" : ", canonical within each verse") + "; " + capped + " lower-voted reference" + (capped === 1 ? "" : "s") + " left out by the cap. total counts what remains.");
  notes.push("votes = net votes on OpenBible.info (sign included; zero means no net votes). Targets are verse ids or ranges in English (KJV) numbering (Prov.8.22-30 = Proverbs 8:22-30); pass one to get_passage to read it. Ordering by votes reflects only that popularity count.");
  const refRows = page.map((x, i) => {
      const o: Record<string, unknown> = { from: osisOf(x.from), to: osisRange(x.to, x.end), votes: x.votes };
      const rm = remapOf.get(x.from + "|" + x.to + "|" + x.end + "|" + x.votes);
      if (rm) o.remapped_from = { ...(rm.from_orig ? { from: rm.from_orig } : {}), ...(rm.to_orig ? { to: rm.to_orig } : {}), via: "tvtms/" + rm.scheme };
      if (texts) {
        const vs = spans[i];
        o.text = vs.length <= MAX_XREF_TEXT_VERSES ? vs.map((v) => texts.get(v)).filter((t) => t != null).join(" ") : null;
      }
      return o;
  });
  return fitResponse(refRows.length, refRows.map((o) => byteLen(JSON.stringify(o)) + 1), (n) => {
    const next = offset + n < kept.length ? encCursor(offset + n) : undefined;
    return {
    reference: ranges.map(rangeLabel).join("; "),
    ...(scheme !== "english" ? { input_versification: scheme } : {}),
    ...(single ? { from: osisOf(verses[0]) } : { source_verses: verses.length }),
    order, min_votes: minVotes, ...(perVerse != null ? { per_verse: perVerse } : {}),
    total: kept.length, returned: n,
    ...(next ? { next_cursor: next } : {}),
    refs: refRows.slice(0, n),
    ...(unmapped.length ? { unmapped: unmapped.map((u) => ({ from: osisOf(u.from_vid), to: u.to_ref, votes: u.votes, reason: u.reason })) } : {}),
    notes: n < refRows.length ? [...notes, "Page shortened to " + n + " references to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : notes,
    attribution: attribution(["openbible", ...(remappedOnPage.length || scheme !== "english" ? ["tvtms"] : []), ...(textTr ? [textTr] : [])], !a.cursor),
    };
  });
}

// ------------------------------------------------------------------ Nave's
interface NEntry { d: number; l?: string; r?: string[]; s?: string[]; x?: string }
interface Node { label?: string; refs?: string[]; see?: string[]; unparsed?: string; flags?: string[]; continued?: true; sub?: Node[] }

/** Render a flat slice of Nave's outline lines as nested nodes (sub = the next indentation level). Ancestors that fall on an earlier page appear as {continued: true} headings. */
function outline(entries: NEntry[], offset: number, limit: number, flagsOf?: (e: NEntry) => string[]): Node[] {
  const page = entries.slice(offset, offset + limit);
  const roots: Node[] = [];
  const levels: Node[] = [];
  const attach = (depth: number, n: Node) => {
    let p = depth - 1;
    while (p >= 0 && !levels[p]) p--;
    if (p < 0) roots.push(n); else (levels[p].sub ??= []).push(n);
    levels[depth] = n; levels.length = depth + 1;
  };
  if (offset > 0 && page.length) {
    const chain: { d: number; n: Node }[] = [];
    let cur = page[0].d;
    for (let j = offset - 1; j >= 0 && cur > 0; j--) if (entries[j].d < cur) { cur = entries[j].d; chain.unshift({ d: entries[j].d, n: { ...(entries[j].l ? { label: entries[j].l } : {}), continued: true } }); }
    for (const c of chain) attach(c.d, c.n);
  }
  for (const e of page) {
    const fl = flagsOf ? flagsOf(e) : [];
    attach(e.d, { ...(e.l ? { label: e.l } : {}), ...(e.r?.length ? { refs: e.r } : {}), ...(e.s ? { see: e.s } : {}), ...(e.x ? { unparsed: e.x } : {}), ...(fl.length ? { flags: fl } : {}) });
  }
  return roots;
}

const noteList = (n: string[]) => (n.length ? { notes: n } : {});

/** Headings Nave's does not have, mapped to the heading it uses. Kept deliberately tiny: Nave's own "See ..." headings (e.g. COMFORTER) are used first. */
const TOPIC_ALIASES: Record<string, string> = { "holy ghost": "HOLY SPIRIT" };
const ALIAS_NOTE = "Nave's has no heading \"HOLY GHOST\"; this is the KJV wording for the heading it files under HOLY SPIRIT (server alias, not a Nave's cross-reference).";
const OUTLINE_NOTE = "Outline: sub = next indentation level; see = Nave's own cross-reference headings; continued = heading repeated from the previous page; flags = ids of source_flags (known defects in Nave's, see " + KNOWN_ERRORS_DOC + "). Refs are OSIS ids, English (KJV) numbering, as printed (Acts.2.2-4 is a range; Num.17 is the whole chapter).";
const NAVES_NOTE = "Nave's headings, their grouping into sub-entries and the sub-entry labels are Nave's own 1896 editorial classification, not Scripture text and not this server's; only the references are scripture pointers. Source label on every entry: naves.";
const STOPWORDS = new Set(["of", "the", "and", "in", "a", "an", "to", "for", "on", "with", "by", "at", "from", "is", "as"]);

async function topicLookup(db: Db, a: Record<string, unknown>) {
  const topic = typeof a.topic === "string" ? a.topic.trim() : "";
  const search = typeof a.search === "string" ? a.search.trim() : "";
  const verse = typeof a.verse === "string" ? a.verse.trim() : "";
  const given = [topic && "topic", search && "search", verse && "verse"].filter(Boolean) as string[];
  const limit = intArg(a.limit, "limit", search ? 10 : 25, 1, 100);
  const offset = decCursor(a.cursor);
  if (!given.length) throw new ToolError("INVALID_ARGUMENT", "Pass one of: topic (exact Nave's heading, e.g. \"Holy Spirit\"), search (words to find headings, e.g. \"comforter\") or verse (topics that cite a verse, e.g. \"Acts 2:3\").");
  if (given.length > 1) throw new ToolError("INVALID_ARGUMENT", "Pass only one of topic, search or verse; got " + given.join(" and ") + ". topic = open one heading; search = find headings by words; verse = find headings that cite a verse.",
    ["topic_lookup {\"search\": \"" + (search || topic || "spirit") + "\"} to find headings first", "topic_lookup {\"topic\": \"" + (topic || "HOLY SPIRIT") + "\"} to open one"]);
  if (a.versification != null && !verse) throw new ToolError("INVALID_ARGUMENT", "versification applies only to verse (the numbering the verse reference is written in); topic and search take no verse numbers.");
  const ftsQuery = (s: string) => (s.match(/[\p{L}\p{N}]+/gu) ?? []).map((t) => "\"" + t + "\"").join(" ");

  if (verse) return topicsForVerse(db, verse, a.versification, limit, offset, !a.cursor);

  if (topic) {
    let rows = await db.all<{ id: number; name: string; entries: string; ref_count: number; see: string | null }>("SELECT id, name, entries, ref_count, see FROM topics WHERE name = ? COLLATE NOCASE LIMIT 1", [topic]);
    let aliasNote: string | undefined;
    const alias = TOPIC_ALIASES[topic.toLowerCase().replace(/\s+/g, " ")];
    if (!rows.length && alias) {
      rows = await db.all("SELECT id, name, entries, ref_count, see FROM topics WHERE name = ? COLLATE NOCASE LIMIT 1", [alias]);
      aliasNote = ALIAS_NOTE;
    }
    if (rows.length) {
      const r = rows[0];
      const entries = JSON.parse(r.entries) as NEntry[];
      const avail = Math.min(limit, Math.max(0, entries.length - offset));
      const rowSizes = entries.slice(offset, offset + avail).map((e) => byteLen(JSON.stringify(e)) + 12);
      return fitResponse(avail, rowSizes, (shown) => {
        const next = offset + shown < entries.length ? encCursor(offset + shown) : undefined;
        const flagged = new Map<string, KnownError>();
        const flagsOf = (e: NEntry) => navesFlags(r.name, e.r).map((k) => (flagged.set(k.id, k), k.id));
        const tree = outline(entries, offset, shown, flagsOf);
        return {
          topic: r.name, source: "naves", ...(aliasNote ? { requested: topic } : {}), total_entries: entries.length, total_refs: r.ref_count, returned: shown,
          ...(next ? { next_cursor: next } : {}),
          entries: tree,
          ...(flagged.size ? { source_flags: [...flagged.values()].map(flagOf) } : {}),
          ...noteList([...(aliasNote ? [aliasNote] : []), ...(r.see ? ["This heading only cross-references other headings (Nave's \"See ...\"); open one with topic."] : []), OUTLINE_NOTE, NAVES_NOTE, ...(shown < avail ? ["Page shortened to " + shown + " outline lines to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : [])]),
          attribution: attribution(["naves"], !a.cursor),
        };
      });
    }
    // Unknown heading: look for headings that really share its words (rarest word first, small words ignored) and point at search mode.
    const content = (topic.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !STOPWORDS.has(w));
    const sugg: string[] = [];
    if (content.length) {
      const counts = await Promise.all(content.map((w) => db.all<{ n: number }>("SELECT count(*) AS n FROM topics_fts WHERE topics_fts MATCH ?", ["name : \"" + w + "\""]).then((x) => ({ w, n: x[0].n }))));
      const all = await db.all<{ name: string }>("SELECT name FROM topics_fts WHERE topics_fts MATCH ? ORDER BY bm25(topics_fts, 10.0, 0.0) LIMIT 6", ["name : (" + content.map((w) => "\"" + w + "\"").join(" AND ") + ")"]);
      sugg.push(...all.map((x) => x.name));
      for (const { w } of counts.filter((c) => c.n > 0 && c.n <= 8).sort((p, q) => p.n - q.n)) { // a word that heads many headings ("god") only adds noise
        if (sugg.length >= 6) break;
        const rowsW = await db.all<{ name: string }>("SELECT name FROM topics_fts WHERE topics_fts MATCH ? ORDER BY bm25(topics_fts, 10.0, 0.0) LIMIT 4", ["name : \"" + w + "\""]);
        for (const x of rowsW) if (!sugg.includes(x.name) && sugg.length < 6) sugg.push(x.name);
      }
    }
    const searchHint = "topic_lookup {\"search\": \"" + topic.replace(/"/g, "") + "\"} searches headings and sub-entry labels";
    throw new ToolError("UNKNOWN_TOPIC", "No Nave's topic named \"" + topic + "\"." + (sugg.length ? " Headings that contain its words: " + sugg.join(", ") + "." : " No heading contains its words.") + " Use search mode (" + searchHint + ") to also find it inside sub-entries.",
      [...sugg, searchHint]);
  }

  // search: heading matches first (exact > heading prefix > word in heading), then headings whose sub-entry labels contain the words
  const q = ftsQuery(search);
  if (!q) throw new ToolError("INVALID_QUERY", "search has no words.");
  const flat = search.toLowerCase().replace(/\s+/g, " ");
  const headQ = "name : (" + q + ")";
  const aliasName = TOPIC_ALIASES[flat];
  const alias = aliasName ? (await db.all<{ id: number; name: string; ref_count: number; see: string | null }>("SELECT id, name, ref_count, see FROM topics WHERE name = ?", [aliasName]))[0] : undefined;
  const exclude = alias ? alias.id : -1;
  const [c] = await db.all<{ n: number }>("SELECT count(*) AS n FROM topics_fts WHERE topics_fts MATCH ? AND rowid != ?", [q, exclude]);
  const [hc] = await db.all<{ n: number }>("SELECT count(*) AS n FROM topics_fts WHERE topics_fts MATCH ? AND rowid != ?", [headQ, exclude]);
  const skip = alias ? Math.max(0, offset - 1) : offset;
  const take = alias && offset === 0 ? limit - 1 : limit;
  const rows = await db.all<{ name: string; ref_count: number; see: string | null; tier: number }>(
    "WITH h(id) AS (SELECT rowid FROM topics_fts WHERE topics_fts MATCH ?) " +
    "SELECT t.name AS name, t.ref_count AS ref_count, t.see AS see, " +
    "CASE WHEN lower(t.name) = ? THEN 0 WHEN instr(lower(t.name), ?) = 1 THEN 1 WHEN t.id IN (SELECT id FROM h) THEN 2 ELSE 3 END AS tier " +
    "FROM topics_fts f JOIN topics t ON t.id = f.rowid WHERE topics_fts MATCH ? AND t.id != ? " +
    "ORDER BY tier, bm25(topics_fts, 10.0, 1.0), t.name LIMIT ? OFFSET ?", [headQ, flat, flat, q, exclude, take, skip]);
  const MATCH = ["exact", "heading_prefix", "heading_word", "entry_label"];
  const item = (r: { name: string; ref_count: number; see: string | null }, match: string) => ({ topic: r.name, source: "naves", ref_count: r.ref_count, match, ...(r.see ? { see: JSON.parse(r.see) } : {}) });
  const heads = [
    ...(alias && offset === 0 ? [item({ name: alias.name, ref_count: alias.ref_count, see: alias.see }, "alias")] : []),
    ...rows.filter((r) => r.tier < 3).map((r) => item(r, MATCH[r.tier])),
  ];
  const labels = rows.filter((r) => r.tier === 3).map((r) => item(r, MATCH[3]));
  // totals come from the same tier rule that splits the lists (a heading such as SPIRITUALITY starts with "spirit" but is not an FTS word match for it)
  const tiers = await db.all<{ tier: number; n: number }>(
    "WITH h(id) AS (SELECT rowid FROM topics_fts WHERE topics_fts MATCH ?) " +
    "SELECT CASE WHEN lower(t.name) = ? THEN 0 WHEN instr(lower(t.name), ?) = 1 THEN 1 WHEN t.id IN (SELECT id FROM h) THEN 2 ELSE 3 END AS tier, count(*) AS n " +
    "FROM topics_fts f JOIN topics t ON t.id = f.rowid WHERE topics_fts MATCH ? AND t.id != ? GROUP BY tier", [headQ, flat, flat, q, exclude]);
  const totalHeads = tiers.filter((t) => t.tier < 3).reduce((s, t) => s + t.n, 0) + (alias ? 1 : 0);
  const totalLabels = tiers.filter((t) => t.tier === 3).reduce((s, t) => s + t.n, 0);
  void hc;
  const total = totalHeads + totalLabels;
  const shown = heads.length + labels.length;
  const next = offset + shown < total ? encCursor(offset + shown) : undefined;
  return {
    search, total, total_heading_matches: totalHeads, total_label_matches: totalLabels, returned: shown, ...(next ? { next_cursor: next } : {}),
    heading_matches: heads,
    label_matches: labels,
    notes: [
      "heading_matches: headings whose own name contains the words (exact, then heading starting with them, then containing them). label_matches: headings that only have the words in a sub-entry label (weaker; listed after every heading match). see = the heading is only a Nave's cross-reference to those headings. Open one with topic. Default page is 10; limit up to 100.",
      NAVES_NOTE,
      ...(alias ? [ALIAS_NOTE] : []),
    ],
    attribution: attribution(["naves"], !a.cursor),
  };
}

/** Topics whose references contain the verse(s): ranges ("Acts.2.2-4") and bare chapters ("Num.17") match every verse inside them. */
async function topicsForVerse(db: Db, verse: string, scheme: unknown, limit: number, offset: number, first: boolean) {
  const { ranges: rs, all: want, scheme: sch, notes: refNotes } = await readRefs(db, verse, scheme);
  if (want.length > 200) throw new ToolError("INVALID_ARGUMENT", "verse covers " + want.length + " verses; ask for at most 200 (a chapter or less).", ["John 3", "Acts 2:1-4"]);
  const chapters = [...new Set(want.map((v) => Math.floor(v / 1000)))];
  const rows = await db.all<{ chapter: number; data: string }>("SELECT chapter, data FROM topic_verse WHERE chapter IN (SELECT value FROM json_each(?)) ORDER BY chapter, part", [JSON.stringify(chapters)]);
  const seen = new Set<string>();
  const hits: { tid: number; crumb: string; ref: string }[] = [];
  for (const r of rows) for (const [tid, crumb, ref, s, e] of JSON.parse(r.data) as [number, string, string, number, number][]) {
    if (!rs.some((q) => s <= q.end && e >= q.start)) continue;
    const k = tid + "|" + crumb + "|" + ref;
    if (seen.has(k)) continue;
    seen.add(k); hits.push({ tid, crumb, ref });
  }
  hits.sort((x, y) => x.tid - y.tid); // topic ids follow Nave's alphabetical order; sort is stable within a topic
  const page = hits.slice(offset, offset + limit);
  const names = page.length ? await db.all<{ id: number; name: string }>("SELECT id, name FROM topics WHERE id IN (SELECT value FROM json_each(?))", [JSON.stringify([...new Set(page.map((h) => h.tid))])]) : [];
  const nm = new Map(names.map((n) => [n.id, n.name]));
  return fitResponse(page.length, page.map((h) => byteLen(JSON.stringify(h)) + 40), (shown) => {
  const flagged = new Map<string, KnownError>();
  const groups: { topic: string; source: string; matches: { in?: string; ref: string; flags?: string[] }[] }[] = [];
  for (const h of page.slice(0, shown)) {
    const name = nm.get(h.tid) ?? "?";
    let g = groups[groups.length - 1];
    if (!g || g.topic !== name) groups.push((g = { topic: name, source: "naves", matches: [] }));
    const ks = navesFlags(name, [h.ref].filter((x) => /^[1-3]?[A-Za-z]+\.\d+\.\d+$/.test(x)));
    ks.forEach((k) => flagged.set(k.id, k));
    g.matches.push({ ...(h.crumb ? { in: h.crumb } : {}), ref: h.ref, ...(ks.length ? { flags: ks.map((k) => k.id) } : {}) });
  }
  const next = offset + shown < hits.length ? encCursor(offset + shown) : undefined;
  return {
    verse: rs.map(rangeLabel).join("; "), ...(sch !== "english" ? { input_versification: sch } : {}), total_matches: hits.length, total_topics: new Set(hits.map((h) => h.tid)).size, returned: shown,
    ...(next ? { next_cursor: next } : {}),
    topics: groups,
    ...(flagged.size ? { source_flags: [...flagged.values()].map(flagOf) } : {}),
    notes: [
      ...refNotes,
      "A reference matches when the verse is inside it: Nave's ranges (Acts.2.2-4) and bare chapters (Num.17 = the whole chapter) count. ref is as printed in Nave's; in is the outline path (heading > sub-entry) it appears under. Open a heading with topic.",
      NAVES_NOTE,
      ...(hits.length === 0 ? ["No Nave's reference covers this verse."] : []),
      ...(shown < page.length ? ["Page shortened to " + shown + " matches to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : []),
    ],
    attribution: attribution(["naves"], first),
  };
  });
}


// ------------------------------------------------------------------ SBLGNT text + apparatus (v0.6.0)
const MAX_VARIANT_VERSES = 200;
const NT_FIRST_BOOK = 40;
const SBL_SIGLA: Record<string, string> = {
  WH: "Westcott and Hort, The New Testament in the Original Greek (1881)",
  WHmarg: "a reading Westcott and Hort print in their margin",
  Treg: "Tregelles, The Greek New Testament (1857-1879)",
  Tregmarg: "a reading Tregelles prints in his margin",
  NA28: "Nestle-Aland, Novum Testamentum Graece, 28th edition (cited on every entry in this CC BY release)",
  NA27: "Nestle-Aland, 27th edition",
  NIV: "Goodrich and Lukaszewski, A Reader's Greek New Testament (2003)",
  RP: "Robinson and Pierpont, The New Testament in the Original Greek: Byzantine Textform (2005)",
  TR: "Textus Receptus",
  Holmes: "a reading preferred by the SBLGNT editor (Michael W. Holmes) that is not in the primary editions",
  em: "emendation",
};
const VARIANT_NOTE = "Each entry is the SBLGNT apparatus line, verbatim: the SBLGNT reading and the editions that agree with it, then \"]\" and the other reading(s) with their editions (\"+\" adds words, \"–\" omits them, \";\" separates further readings). Marks in text such as ⸀ ⸂ ⸃ point to these entries. The SBLGNT apparatus compares the SBLGNT with the editions in sigla; it is the SBLGNT's, not this server's judgment. tagged_text marks, word by word, which words STEPBible's TAGNT finds in the TR and NA editions (a different source).";
async function textualVariants(db: Db, a: Record<string, unknown>) {
  const ref = a.reference;
  if (typeof ref !== "string") throw new ToolError("INVALID_ARGUMENT", "reference is required, e.g. \"Romans 8:1\" or \"Mark 16:8-20\".");
  const withText = a.text !== false;
  const onlyVariants = a.only_variants === true;
  const offset = decCursor(a.cursor);
  const scheme = String(a.versification ?? "english").toLowerCase();
  type Row = { vid: number; ref: string; text: string; app: string | null };
  let rows: Row[]; let label: string; let wanted: number[];
  if (scheme === "greek") {
    // read in SBLGNT (NA) numbering directly: the verse numbers are SBLGNT's own refs
    const raw = parseReference(ref, false);
    const max = await schemeMaxMap(db, "greek");
    for (const r of raw) await checkSchemeRange(db, "greek", r, ref, max);
    const keys = [...max.keys()].sort((x, y) => x - y);
    wanted = raw.flatMap((r) => expandScheme(r, keys, max));
    if (wanted.length > MAX_VARIANT_VERSES) throw new ToolError("INVALID_ARGUMENT", "\"" + ref + "\" spans " + wanted.length + " verses; textual_variants takes at most " + MAX_VARIANT_VERSES + " per call.", ["Ask for a chapter or a shorter range"]);
    const refs = wanted.map(osisOf);
    rows = await db.all<Row>("SELECT vid, ref, text, app FROM sblgnt WHERE ref IN (SELECT value FROM json_each(?))", [JSON.stringify(refs)]);
    const order = new Map(refs.map((r, i) => [r, i]));
    rows.sort((x, y) => order.get(x.ref)! - order.get(y.ref)!);
    label = raw.map(rangeLabel).join("; ");
  } else {
    const r = await readRefs(db, ref, scheme);
    wanted = r.all;
    if (wanted.length > MAX_VARIANT_VERSES) throw new ToolError("INVALID_ARGUMENT", "\"" + ref + "\" spans " + wanted.length + " verses; textual_variants takes at most " + MAX_VARIANT_VERSES + " per call.", ["Ask for a chapter or a shorter range"]);
    const set = new Set(wanted);
    rows = [];
    for (const rg of r.ranges) for (const x of await db.all<Row>("SELECT vid, ref, text, app FROM sblgnt WHERE vid BETWEEN ? AND ? ORDER BY vid, ref", [Math.min(rg.start, rg.end), Math.max(rg.start, rg.end)])) if (set.has(x.vid)) rows.push(x);
    label = r.ranges.map(rangeLabel).join("; ");
  }
  if (!wanted.length) throw new ToolError("INVALID_REFERENCE", "No verses found for \"" + ref + "\".", ["Romans 8:1", "Mark 16:8-20"]);
  if (wanted.every((v) => Math.floor(v / 1000000) < NT_FIRST_BOOK)) throw new ToolError("INVALID_ARGUMENT", "textual_variants covers the New Testament only (the SBL Greek New Testament and its apparatus); \"" + ref + "\" is in the Old Testament.", ["Romans 8:1", "John 7:53-8:11", "For Hebrew words use tagged_text"]);
  const have = new Set(rows.map((r) => (scheme === "greek" ? r.ref : osisOf(r.vid))));
  const missing = wanted.filter((v) => Math.floor(v / 1000000) >= NT_FIRST_BOOK).map(osisOf).filter((o) => !have.has(o));
  const items = rows.map((r) => {
    const app = r.app ? (JSON.parse(r.app) as { t: string; span?: string }[]) : [];
    return { id: osisOf(r.vid), ...(r.ref !== osisOf(r.vid) ? { sblgnt_ref: r.ref } : {}), ...(withText ? { text: r.text } : {}), variants: app.map((e) => e.t), ...(app.some((e) => e.span) ? { multi_verse: app.flatMap((e, i) => (e.span ? [{ entry: i, covers: e.span }] : [])) } : {}) };
  }).filter((x) => !onlyVariants || x.variants.length);
  const page = items.slice(offset);
  const usedSigla = new Set<string>();
  for (const it of page) for (const v of it.variants) for (const w of v.split(/[\s;\]]+/)) if (SBL_SIGLA[w]) usedSigla.add(w);
  const notes: string[] = [VARIANT_NOTE];
  if (scheme !== "greek" && page.some((x) => "sblgnt_ref" in x)) notes.push("sblgnt_ref is the SBLGNT's own verse number where it differs from the English (KJV) id (e.g. SBLGNT 2 Cor 13:13 = KJV 13:14; 3 John 1:15 is part of KJV 1:14).");
  if (missing.length && !a.cursor) notes.push("not_in_sblgnt: the SBLGNT text has no verse with this number (a verse the SBLGNT does not print, such as Matt 17:21, or one it numbers as part of a neighbouring verse). The apparatus entry for an omitted verse is listed under the verse before it.");
  return fitResponse(page.length, page.map((o) => byteLen(JSON.stringify(o)) + 1), (n) => {
    const next = offset + n < items.length ? encCursor(offset + n) : undefined;
    return {
      reference: label, ...(scheme !== "english" ? { input_versification: scheme } : {}),
      total_verses: items.length, verses_with_variants: items.filter((x) => x.variants.length).length, returned: n,
      ...(next ? { next_cursor: next } : {}),
      verses: page.slice(0, n),
      ...(missing.length && !a.cursor ? { not_in_sblgnt: missing } : {}),
      ...(usedSigla.size ? { sigla: Object.fromEntries([...usedSigla].sort().map((s) => [s, SBL_SIGLA[s]])) } : {}),
      notes: n < page.length ? [...notes, "Page shortened to " + n + " verses to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : notes,
      attribution: attribution(["sblgnt", ...(scheme === "hebrew" ? ["tvtms"] : [])], !a.cursor),
    };
  });
}

// ------------------------------------------------------------------ Westminster Standards (v0.6.0)
const WESTMINSTER: Record<string, { name: string; short: string; kind: "confession" | "catechism" }> = {
  wcf: { name: "Westminster Confession of Faith", short: "WCF", kind: "confession" },
  wlc: { name: "Westminster Larger Catechism", short: "WLC", kind: "catechism" },
  wsc: { name: "Westminster Shorter Catechism", short: "WSC", kind: "catechism" },
};
function docArg(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).toLowerCase().replace(/[^a-z]/g, "");
  if (["wcf", "westminsterconfession", "westminsterconfessionoffaith", "confession", "confessionoffaith"].includes(s)) return "wcf";
  if (["wlc", "largercatechism", "westminsterlargercatechism", "larger"].includes(s)) return "wlc";
  if (["wsc", "shortercatechism", "westminstershortercatechism", "shorter"].includes(s)) return "wsc";
  throw new ToolError("INVALID_ARGUMENT", "Unknown document " + JSON.stringify(v) + ". Available: wcf (Westminster Confession of Faith), wlc (Westminster Larger Catechism), wsc (Westminster Shorter Catechism).", ["wcf", "wlc", "wsc"]);
}
type ConfRow = { id: number; doc: string; num: string; chapter: number; title: string | null; text: string; text_proofs: string | null; proofs: string | null };
function confItem(r: ConfRow, proofs: boolean, extra: Record<string, unknown> = {}) {
  const d = WESTMINSTER[r.doc];
  const head = d.kind === "confession" ? { chapter: r.chapter, chapter_title: r.title, section: r.num } : { question_number: Number(r.num), question: r.title };
  const body = d.kind === "confession" ? { text: r.text } : { answer: r.text };
  const p = proofs && r.proofs ? { [d.kind === "confession" ? "text_with_proof_marks" : "answer_with_proof_marks"]: r.text_proofs, proofs: (JSON.parse(r.proofs) as [string, string[]][]).map(([n, refs]) => ({ n, refs })) } : {};
  return { document: d.short, ...head, ...body, ...p, ...extra };
}
const CONF_NOTE = "Text is the source transcription, verbatim. Proof texts (proofs: true) are the Scripture references footnoted in the transcription, as OSIS ids in English (KJV) numbering; [n] marks in the text point to proof n. The Shorter Catechism transcription carries no proof texts.";
async function confessionLookup(db: Db, a: Record<string, unknown>) {
  const doc = docArg(a.document);
  const modes = ["section", "search", "verse"].filter((k) => a[k] != null);
  if (modes.length > 1) throw new ToolError("INVALID_ARGUMENT", "Pass at most one of section, search or verse (got " + modes.join(", ") + ").");
  const offset = decCursor(a.cursor);
  const limit = intArg(a.limit, "limit", modes[0] === "section" ? 50 : 10, 1, 100);
  const notes: string[] = [CONF_NOTE];
  let rows: ConfRow[] = []; let proofs = a.proofs === true; let header: Record<string, unknown> = {};
  let extra = new Map<number, Record<string, unknown>>();
  const COLS = "id, doc, num, chapter, title, text, text_proofs, proofs";
  if (!modes.length) {
    if (!doc) {
      const c = await db.all<{ doc: string; n: number }>("SELECT doc, count(*) AS n FROM confession GROUP BY doc ORDER BY min(id)");
      return { documents: c.map((x) => ({ document: x.doc, name: WESTMINSTER[x.doc].name, [WESTMINSTER[x.doc].kind === "confession" ? "sections" : "questions"]: x.n })),
        notes: ["Pass document plus section (wcf \"1\" = chapter 1, \"1.6\" = one section; wlc/wsc \"21\" or \"21-25\" = questions), search (words), or verse (sections whose proof texts include the verse). Without section/search/verse, document alone returns its table of contents."],
        attribution: attribution(["westminster"], !a.cursor) };
    }
    const d = WESTMINSTER[doc];
    if (d.kind === "confession") {
      const ch = await db.all<{ chapter: number; title: string; n: number }>("SELECT chapter, title, count(*) AS n FROM confession WHERE doc = ? GROUP BY chapter ORDER BY chapter", [doc]);
      return { document: d.short, name: d.name, chapters: ch.map((c) => ({ chapter: c.chapter, title: c.title, sections: c.n })), attribution: attribution(["westminster"], !a.cursor) };
    }
    const step = a.limit != null ? limit : 100;
    const qs = await db.all<{ num: string; title: string }>("SELECT num, title FROM confession WHERE doc = ? ORDER BY chapter LIMIT ? OFFSET ?", [doc, step, offset]);
    const total = (await db.all<{ n: number }>("SELECT count(*) AS n FROM confession WHERE doc = ?", [doc]))[0].n;
    return { document: d.short, name: d.name, total_questions: total, questions: qs.map((q) => ({ n: Number(q.num), question: q.title })), ...(offset + qs.length < total ? { next_cursor: encCursor(offset + qs.length) } : {}), attribution: attribution(["westminster"], !a.cursor) };
  }
  if (modes[0] === "section") {
    if (!doc) throw new ToolError("INVALID_ARGUMENT", "section needs document (wcf, wlc or wsc).", ["{document: \"wcf\", section: \"1.6\"}", "{document: \"wsc\", section: \"1\"}"]);
    if (a.proofs == null) proofs = true;
    const s = String(a.section).trim().replace(/^(q|question|ch|chapter)\.?\s*/i, "");
    const d = WESTMINSTER[doc];
    let m: RegExpMatchArray | null;
    if (d.kind === "confession" && (m = s.match(/^(\d+)\.(\d+)$/))) rows = await db.all<ConfRow>("SELECT " + COLS + " FROM confession WHERE doc = ? AND num = ?", [doc, m[1] + "." + m[2]]);
    else if ((m = s.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/))) {
      const x = +m[1], y = m[2] ? +m[2] : x;
      if (y < x || y - x > 49) throw new ToolError("INVALID_ARGUMENT", "section range must run forwards and cover at most 50 " + (d.kind === "confession" ? "chapters" : "questions") + ".");
      rows = await db.all<ConfRow>("SELECT " + COLS + " FROM confession WHERE doc = ? AND chapter BETWEEN ? AND ? ORDER BY id", [doc, x, y]);
    } else throw new ToolError("INVALID_ARGUMENT", "section " + JSON.stringify(a.section) + " is not understood. " + (d.kind === "confession" ? "Use a chapter (\"1\"), a chapter range (\"1-3\") or a section (\"1.6\")." : "Use a question number (\"21\") or a range (\"21-25\")."));
    if (!rows.length) {
      const max = (await db.all<{ n: number }>("SELECT max(chapter) AS n FROM confession WHERE doc = ?", [doc]))[0].n;
      throw new ToolError("INVALID_ARGUMENT", d.name + " has no " + (d.kind === "confession" ? "chapter/section " : "question ") + s + " (it has " + max + " " + (d.kind === "confession" ? "chapters" : "questions") + ").");
    }
    header = { document: d.short, section: s };
  } else if (modes[0] === "search") {
    const words = String(a.search).toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean).slice(0, 8);
    if (!words.length) throw new ToolError("INVALID_ARGUMENT", "search needs at least one word, e.g. \"effectual calling\".");
    const where = words.map(() => "instr(lower(ifnull(title, '') || ' ' || text), ?) > 0").join(" AND ");
    rows = await db.all<ConfRow>("SELECT " + COLS + " FROM confession WHERE " + (doc ? "doc = ? AND " : "") + where + " ORDER BY id", [...(doc ? [doc] : []), ...words]);
    header = { search: a.search, ...(doc ? { document: WESTMINSTER[doc].short } : {}) };
    notes.push("search matches sections (or questions with their answers) that contain every word, as a substring, case-insensitive; results are in document order.");
  } else {
    const r = await readRefs(db, String(a.verse), a.versification);
    if (r.all.length > MAX_PASSAGE_VERSES) throw new ToolError("INVALID_ARGUMENT", "verse spans " + r.all.length + " verses; at most " + MAX_PASSAGE_VERSES + ".");
    const set = new Set(r.all);
    const chs = [...new Set(r.all.map((v) => Math.floor(v / 1000)))];
    const hits = await db.all<{ vstart: number; vend: number; sec: number; proof: string }>("SELECT vstart, vend, sec, proof FROM confession_verse WHERE chapter IN (SELECT value FROM json_each(?))", [JSON.stringify(chs)]);
    const bySec = new Map<number, Set<string>>();
    for (const h of hits) {
      let on = false; for (const v of set) if (v >= h.vstart && v <= h.vend) { on = true; break; }
      if (!on) continue;
      (bySec.get(h.sec) ?? bySec.set(h.sec, new Set()).get(h.sec)!).add(h.proof);
    }
    if (bySec.size) rows = await db.all<ConfRow>("SELECT " + COLS + " FROM confession WHERE id IN (SELECT value FROM json_each(?))" + (doc ? " AND doc = ?" : "") + " ORDER BY id", [JSON.stringify([...bySec.keys()]), ...(doc ? [doc] : [])]);
    for (const row of rows) extra.set(row.id, { matched_proofs: [...bySec.get(row.id)!].sort((x, y) => Number(x) - Number(y)) });
    header = { verse: r.ranges.map(rangeLabel).join("; "), ...(doc ? { document: WESTMINSTER[doc].short } : {}) };
    notes.push(...r.notes, "verse lists the sections/questions whose proof texts include the verse (or a range containing it); matched_proofs are the proof numbers ([n] marks). Proof texts are the Westminster Assembly's footnotes as transcribed, not this server's selection.");
  }
  const total = rows.length;
  const pageRows = rows.slice(offset, offset + limit);
  const items = pageRows.map((r) => confItem(r, proofs, extra.get(r.id)));
  return fitResponse(items.length, items.map((o) => byteLen(JSON.stringify(o)) + 1), (n) => {
    const next = offset + n < total ? encCursor(offset + n) : undefined;
    return { ...header, total, returned: n, ...(next ? { next_cursor: next } : {}), results: items.slice(0, n),
      notes: n < items.length ? [...notes, "Page shortened to " + n + " results to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : notes,
      attribution: attribution(["westminster"], !a.cursor) };
  });
}


// ------------------------------------------------------------------ Bible dictionaries: Easton (1897) and ISBE (1915) (v0.6.1)
const DICTS: Record<string, { name: string; short: string }> = {
  easton: { name: "Easton's Bible Dictionary (1897)", short: "Easton" },
  isbe: { name: "International Standard Bible Encyclopedia (1915)", short: "ISBE" },
};
const dictNorm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function dictsArg(v: unknown): string[] {
  if (v == null || v === "") return ["easton", "isbe"];
  const s = String(v).toLowerCase().replace(/[^a-z]/g, "");
  if (s === "all" || s === "both") return ["easton", "isbe"];
  if (["easton", "eastons", "eastonsbibledictionary"].includes(s)) return ["easton"];
  if (["isbe", "internationalstandardbibleencyclopedia", "internationalstandardbibleencyclopaedia"].includes(s)) return ["isbe"];
  throw new ToolError("INVALID_ARGUMENT", "Unknown dictionary " + JSON.stringify(v) + ". Available: easton (Easton's Bible Dictionary, 1897), isbe (International Standard Bible Encyclopedia, 1915), all (default).", ["easton", "isbe", "all"]);
}
const leadOf = (t: string) => { const x = String(t ?? ""); return x.length > 520 ? x.slice(0, 520).replace(/\s+\S*$/, "") + " ..." : x; };
function encCursorAt(i: number, o: number) { return btoa(JSON.stringify({ i, o })).replace(/=+$/, ""); }
function decCursorAt(c: unknown): { i: number; o: number } {
  if (c == null || c === "") return { i: 0, o: 0 };
  try { const j = JSON.parse(atob(String(c))); if (Number.isInteger(j.i) && Number.isInteger(j.o) && j.i >= 0 && j.o >= 0) return { i: j.i, o: j.o }; } catch { /* fall through */ }
  throw new ToolError("INVALID_CURSOR", "Invalid cursor. Pass the next_cursor value from the previous response unchanged, or omit it to start at the beginning.");
}
/** The longest prefix of raw whose JSON string form fits budget bytes, cut at a paragraph boundary when it cannot all be sent. */
export function jsonStringBytes(x: string): number {
  let n = 0;
  for (let i = 0; i < x.length; i++) {
    const c = x.charCodeAt(i);
    if (c < 0x80) n += c === 0x22 || c === 0x5c || c === 0x08 || c === 0x09 || c === 0x0a || c === 0x0c || c === 0x0d ? 2 : c < 0x20 ? 6 : 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { const d = x.charCodeAt(i + 1); if (d >= 0xdc00 && d <= 0xdfff) { n += 4; i++; } else n += 6; }
    else if (c >= 0xdc00 && c <= 0xdfff) n += 6;
    else n += 3;
  }
  return n;
}

function fitPiece(raw: string, atEnd: boolean, budget: number, sep = "\n\n"): { piece: string; used: number; done: boolean; midParagraph: boolean } {
  // v0.7.1: was byteLen(JSON.stringify(x)) - 2, called ~15 times per binary-search step on prefixes of long entries (John 3:16: 370k characters
  // stringified per call, most of the Worker CPU). Same result, computed by scanning the UTF-8 bytes once: quote, backslash and control characters
  // below 0x20 take two bytes (\n, \u0001 ...), except \b \t \n \f \r; a trailing high surrogate is escaped by JSON.stringify as \udXXX.
  const jb = jsonStringBytes;
  if (atEnd && jb(raw) <= budget) return { piece: raw, used: raw.length, done: true, midParagraph: false };
  let lo = 0, hi = raw.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (jb(raw.slice(0, mid)) <= budget) lo = mid; else hi = mid - 1; }
  const n = lo;
  if (n >= raw.length && atEnd) return { piece: raw, used: raw.length, done: true, midParagraph: false };
  const head = raw.slice(0, n);
  const para = head.lastIndexOf(sep);
  if (para >= Math.min(n * 0.25, 4000) && para > 0) return { piece: raw.slice(0, para), used: para + sep.length, done: false, midParagraph: false };
  const sp = Math.max(head.lastIndexOf(". "), head.lastIndexOf(" "));
  if (sp > 0) return { piece: raw.slice(0, sp + 1), used: sp + 1, done: false, midParagraph: true };
  return { piece: head, used: n, done: false, midParagraph: true };
}
type DictRow = { id: number; dict: string; head: string; chars: number; links: string | null };
async function dictionaryLookup(db: Db, a: Record<string, unknown>) {
  const dicts = dictsArg(a.dictionary);
  const modes = ["term", "search", "verse"].filter((k) => a[k] != null && a[k] !== "");
  if (modes.length > 1) throw new ToolError("INVALID_ARGUMENT", "Pass at most one of term, search or verse (got " + modes.join(", ") + ").", ["{term: \"Nethinim\"}", "{search: \"tabernacle curtains\"}", "{verse: \"Romans 8:28\"}"]);
  const mode = modes[0] as "term" | "search" | "verse" | undefined;
  const detail = String(a.detail ?? (mode === "term" ? "full" : "brief"));
  if (!["brief", "full", "snippet"].includes(detail)) throw new ToolError("INVALID_ARGUMENT", "detail must be \"full\" (the whole article, paged), \"brief\" (headword, size and the opening text) or \"snippet\" (search only: the matching passages).");
  if (detail === "full" && mode !== "term") throw new ToolError("INVALID_ARGUMENT", "detail \"full\" is for term lookups. Use search or verse to find articles (brief), then ask for them with term.", ["{term: \"<headword from the results>\"}"]);
  if (detail === "snippet" && mode !== "search") throw new ToolError("INVALID_ARGUMENT", "detail \"snippet\" is for search only.");
  const dIn = JSON.stringify(dicts);
  const COMMON_NOTE = "Article text is the source's, verbatim (markup stripped); Easton (1897) and ISBE (1915) are historical works whose statements are their authors' own, not this server's. links are the source's own cross-references (headwords of other articles).";

  if (!mode) {
    const c = await db.all<{ dict: string; n: number; chars: number }>("SELECT dict, count(*) AS n, sum(chars) AS chars FROM dictionary WHERE dict IN (SELECT value FROM json_each(?)) GROUP BY dict ORDER BY min(id)", [dIn]);
    return { dictionaries: c.map((x) => ({ dictionary: x.dict, name: DICTS[x.dict].name, articles: x.n, characters: x.chars })),
      notes: ["Pass term (a headword; detail \"full\" returns the whole article, paged), search (words in article text and headwords) or verse (articles that cite the verse by name). dictionary: easton, isbe or all (default)."],
      attribution: attribution(c.map((x) => x.dict), !a.cursor) };
  }

  if (mode === "term") {
    const termRaw = String(a.term);
    const pm = termRaw.trim().match(/^(.*?)\s*\((\d+)\)\s*$/);
    const norm = dictNorm(pm ? pm[1] : termRaw), num = pm ? +pm[2] : null;
    if (!norm) throw new ToolError("INVALID_ARGUMENT", "term needs a headword, e.g. \"Nethinim\" or \"Abraham\".");
    let rows = await db.all<DictRow & { lead_text?: string }>("SELECT id, dict, head, chars, links, substr(text, 1, 520) AS lead_text FROM dictionary WHERE norm = ?" + (num != null ? " AND num = ?" : "") + " AND dict IN (SELECT value FROM json_each(?)) ORDER BY id LIMIT 50", num != null ? [norm, num, dIn] : [norm, dIn]);
    let matchKind = "headword";
    let sugg: DictRow[] = [];
    if (!rows.length) {
      // headword is one of several in a combined entry ("SWADDLE; SWADDLING-BAND"): phrase match in the headword column, then check the parts
      const cand = await db.all<DictRow & { lead_text?: string }>("SELECT d.id, d.dict, d.head, d.chars, d.links, substr(d.text, 1, 520) AS lead_text FROM dictionary_fts f JOIN dictionary d ON d.id = f.rowid WHERE dictionary_fts MATCH ? AND d.dict IN (SELECT value FROM json_each(?)) ORDER BY d.id LIMIT 60", ["head : \"" + norm.replace(/"/g, "") + "\"", dIn]);
      rows = cand.filter((r) => r.head.split(";").some((p) => dictNorm(p.replace(/\s*\(\d+\)\s*$/, "")) === norm));
      if (rows.length) matchKind = "part of a combined headword";
      sugg = cand.filter((r) => !rows.includes(r));
    }
    if (!rows.length) {
      const pre = await db.all<DictRow>("SELECT id, dict, head, chars, links FROM dictionary WHERE norm >= ? AND norm < ? AND dict IN (SELECT value FROM json_each(?)) ORDER BY norm, id LIMIT 12", [norm, norm + "\uffff", dIn]);
      const names = [...pre, ...sugg].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i).slice(0, 15).map((r) => DICTS[r.dict].short + ": " + r.head);
      throw new ToolError("UNKNOWN_TERM", "No dictionary headword \"" + termRaw.trim() + "\" in " + dicts.map((d) => DICTS[d].short).join(" or ") + "." + (names.length ? " Headwords that start with or contain it: " + names.join("; ") + "." : " No headword starts with or contains its words.") + " Use search to find the word inside articles.", [...names.slice(0, 6), "{search: \"" + termRaw.trim() + "\"}"]);
    }
    const matches = rows.map((r) => ({ dictionary: r.dict, headword: r.head, characters: r.chars, match: matchKind }));
    const notes = [COMMON_NOTE];
    const srcIds = [...new Set(rows.map((r) => r.dict))];
    if (detail === "brief") {
      const results = rows.map((r) => ({ dictionary: r.dict, headword: r.head, characters: r.chars, opening: leadOf(r.lead_text ?? ""), ...(r.links ? { links: JSON.parse(r.links) } : {}) }));
      return { term: termRaw.trim(), total: results.length, results, notes: [...notes, "detail \"brief\" shows only the opening of each article; use detail \"full\" for the text."], attribution: attribution(srcIds, !a.cursor) };
    }
    const cur = decCursorAt(a.cursor);
    if (cur.i >= rows.length) throw new ToolError("INVALID_CURSOR", "Cursor is past the last matching article; start again without a cursor.");
    const skeleton = (arts: unknown[], next?: string) => ({ term: termRaw.trim(), total_matches: matches.length, matches, ...(next ? { next_cursor: next } : {}), articles: arts, notes, attribution: attribution(srcIds, !a.cursor) });
    const pageNote = "The response is limited to " + MAX_BYTES_TEXT + " bytes: next_cursor continues the article (text_range gives the character positions; pages end at a paragraph break where possible).";
    const fixed = byteLen(JSON.stringify(skeleton([], encCursorAt(999, 99999999)))) + byteLen(JSON.stringify(pageNote)) + 1;
    let budget = MAX_RESPONSE_BYTES - fixed - 100; // slack for text_range numbers and flags
    const arts: Record<string, unknown>[] = [];
    let i = cur.i, o = cur.o, next: string | undefined;
    while (i < rows.length) {
      const r = rows[i];
      const meta = { dictionary: r.dict, source: DICTS[r.dict].name, headword: r.head, characters: r.chars };
      const metaBytes = byteLen(JSON.stringify({ ...meta, text: "", complete: false, text_range: { from: 0, to: 0, of: 0 }, ...(r.links && o === 0 ? { links: JSON.parse(r.links) } : {}) })) + 2;
      if (arts.length && budget - metaBytes < 1500) { next = encCursorAt(i, o); break; }
      const want = Math.max(1, Math.min(r.chars - o, budget - metaBytes));
      const [{ t: raw }] = await db.all<{ t: string }>("SELECT substr(text, ?, ?) AS t FROM dictionary WHERE id = ?", [o + 1, want, r.id]);
      const fit = fitPiece(raw, o + raw.length >= r.chars, Math.max(200, budget - metaBytes));
      const done = fit.done || o + fit.used >= r.chars;
      arts.push({ ...meta, text: fit.piece, complete: done, ...(done && o === 0 ? {} : { text_range: { from: o, to: o + fit.piece.length, of: r.chars } }), ...(r.links && o === 0 ? { links: JSON.parse(r.links) } : {}), ...(fit.midParagraph ? { cut_mid_paragraph: true } : {}) });
      budget -= metaBytes + byteLen(JSON.stringify(fit.piece)) - 2;
      if (done) { i++; o = 0; } else { o += fit.used; next = encCursorAt(i, o); break; }
    }
    if (!next && i < rows.length) next = encCursorAt(i, 0);
    const res = skeleton(arts, next) as Record<string, unknown>;
    if (next) res.notes = [...notes, pageNote];
    return res;
  }

  const limit = intArg(a.limit, "limit", 20, 1, 100);
  const offset = decCursor(a.cursor);
  const notes: string[] = [COMMON_NOTE];
  type Item = Record<string, unknown>;
  let total = 0; let items: Item[] = []; let header: Record<string, unknown> = {};

  if (mode === "search") {
    const q = String(a.search);
    const m = String(a.match ?? "all");
    if (!["all", "any", "phrase"].includes(m)) throw new ToolError("INVALID_ARGUMENT", "match must be \"all\" (every word, default), \"any\" or \"phrase\".");
    const order = String(a.order ?? "relevance");
    if (!["relevance", "alphabetical"].includes(order)) throw new ToolError("INVALID_ARGUMENT", "order must be \"relevance\" (default) or \"alphabetical\".");
    const match = buildMatch(q, m);
    const snip = detail === "snippet";
    try {
      const [c] = await db.all<{ n: number }>("SELECT count(*) AS n FROM dictionary_fts f JOIN dictionary d ON d.id = f.rowid WHERE dictionary_fts MATCH ? AND d.dict IN (SELECT value FROM json_each(?))", [match, dIn]);
      total = c.n;
      const rows = await db.all<DictRow & { lead_text: string; snip: string }>("SELECT d.id, d.dict, d.head, d.chars, d.links, " + (snip ? "snippet(dictionary_fts, 1, '\u00ab', '\u00bb', ' ... ', 28) AS snip, '' AS lead_text" : "substr(d.text, 1, 520) AS lead_text, '' AS snip") +
        " FROM dictionary_fts f JOIN dictionary d ON d.id = f.rowid WHERE dictionary_fts MATCH ? AND d.dict IN (SELECT value FROM json_each(?)) ORDER BY " + (order === "relevance" ? "bm25(dictionary_fts, 10.0, 1.0), d.id" : "d.id") + " LIMIT ? OFFSET ?", [match, dIn, limit, offset]);
      items = rows.map((r) => ({ dictionary: r.dict, headword: r.head, characters: r.chars, ...(snip ? { snippet: r.snip } : { opening: leadOf(r.lead_text) }) }));
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/fts5|syntax|MATCH|no such column|unterminated/i.test(msg)) { const g = ftsGuidance(msg, q); throw new ToolError("INVALID_QUERY", g.message, g.suggestions); }
      throw e;
    }
    header = { search: q, match: m, order };
    if (!total) notes.push("No article matched. Matching is on whole words without stemming; add * for prefixes (e.g. circumcis*), or try term for a headword.");
    notes.push("Search covers headwords and article text. relevance order is SQLite bm25 with headword matches weighted 10x; it is a text-match score, not a judgment of importance." + (snip ? " «...» marks the matched words inside the source text." : ""));
  } else {
    const r = await readRefs(db, String(a.verse), a.versification);
    if (r.all.length > MAX_PASSAGE_VERSES) throw new ToolError("INVALID_ARGUMENT", "verse spans " + r.all.length + " verses; at most " + MAX_PASSAGE_VERSES + ".");
    const set = new Set(r.all);
    const chs = [...new Set(r.all.map((v) => Math.floor(v / 1000)))];
    const parts = await db.all<{ chapter: number; data: string }>("SELECT chapter, data FROM dictionary_verse WHERE chapter IN (SELECT value FROM json_each(?)) ORDER BY chapter, part", [JSON.stringify(chs)]);
    const cites = new Map<number, Set<number>>();
    for (const p of parts) {
      const d = JSON.parse(p.data) as number[];
      for (let k = 0; k < d.length; k += 3) {
        const aid = Math.abs(d[k + 2]);
        if (d[k + 2] < 0) { // a whole-chapter citation counts only when the request covers the whole chapter
          let all = true; for (let v = d[k]; v <= d[k + 1] && all; v++) all = set.has(p.chapter * 1000 + v);
          if (!all) continue;
        }
        for (let v = d[k]; v <= d[k + 1]; v++) { const vid = p.chapter * 1000 + v; if (set.has(vid)) (cites.get(aid) ?? cites.set(aid, new Set()).get(aid)!).add(vid); }
      }
    }
    const ids = [...cites.keys()].sort((x, y) => x - y);
    total = 0;
    const rows = ids.length ? await db.all<DictRow & { lead_text: string }>("SELECT id, dict, head, chars, links, substr(text, 1, 520) AS lead_text FROM dictionary WHERE id IN (SELECT value FROM json_each(?)) AND dict IN (SELECT value FROM json_each(?)) ORDER BY id", [JSON.stringify(ids), dIn]) : [];
    total = rows.length;
    items = rows.slice(offset, offset + limit).map((x) => ({ dictionary: x.dict, headword: x.head, characters: x.chars, ...(r.all.length > 1 ? { cites: [...cites.get(x.id)!].sort((p, q) => p - q).slice(0, 12).map(osisOf) } : {}), opening: leadOf(x.lead_text) }));
    header = { verse: r.ranges.map(rangeLabel).join("; ") };
    notes.push(...r.notes, "verse lists articles that cite the verse (or a range containing it) by book name, as the dictionaries print it, in dictionary order. A citation of a whole chapter (\"Rom. 8\") is listed only when the requested verses cover that whole chapter. Continuation references printed without a book name (\"; 16:7\", \",12\") are not indexed because the source tags them with a guessed book; an article can therefore mention a verse without being listed.");
    if (!total) notes.push("No article cites this verse by name in the Easton or ISBE text. Try search with a key word of the passage.");
  }
  const srcIds = [...new Set(items.map((x) => String(x.dictionary)))];
  return fitResponse(items.length, items.map((o2) => byteLen(JSON.stringify(o2)) + 1), (n) => {
    const next = offset + n < total ? encCursor(offset + n) : undefined;
    return { ...header, total, returned: n, ...(next ? { next_cursor: next } : {}), results: items.slice(0, n),
      notes: n < items.length ? [...notes, "Page shortened to " + n + " results to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : notes,
      attribution: attribution(srcIds.length ? srcIds : dicts, !a.cursor) };
  });
}


// ------------------------------------------------------------------ Commentaries (v0.7.0): JFB, Matthew Henry and Scofield (CrossWire SWORD modules, PD), Barnes (NT) and Clarke (HelloAO, PD)
const WORKS: { id: string; label: string; author: string; year: string; scope: string; aliases: string[] }[] = [
  { id: "jfb", label: "Jamieson-Fausset-Brown (1871)", author: "Robert Jamieson, A. R. Fausset, David Brown", year: "1871", scope: "whole Bible", aliases: ["jfb", "jamieson", "fausset", "brown", "jamiesonfaussetbrown", "jamiesonfaussetandbrown"] },
  { id: "mhc", label: "Matthew Henry, Complete (1706-1721)", author: "Matthew Henry (Romans-Revelation completed by other ministers from his notes)", year: "1706-1721", scope: "whole Bible, Song of Solomon included; comments by sections", aliases: ["mhc", "mh", "henry", "matthewhenry", "matthewhenrycomplete", "matthewhenrys"] },
  { id: "barnes", label: "Barnes, Notes on the New Testament (1832-1851)", author: "Albert Barnes", year: "1832-1851", scope: "New Testament", aliases: ["barnes", "albertbarnes", "barnesnotes", "barnesnt"] },
  { id: "clarke", label: "Adam Clarke (1810-1826)", author: "Adam Clarke", year: "1810-1826", scope: "whole Bible", aliases: ["clarke", "adamclarke", "clark", "adamclark"] },
  { id: "scofield", label: "Scofield Reference Bible notes (1917)", author: "C. I. Scofield", year: "1917", scope: "notes on selected verses, whole Bible", aliases: ["scofield", "srb", "scofieldreferencebible", "scofieldnotes", "ciscofield", "scofieldreferencenotes"] },
];
const WORK_BY_ID = new Map(WORKS.map((w) => [w.id, w]));
const TAG_AXES = Object.keys(AXES) as Axis[];
/** works (alias authors) = allow-list; exclude = ["axis:value", ...] drops works whose work-level tag has that value. Nothing is dropped silently: excluded_works names each one and the tag that removed it. */
function selectWorks(a: Record<string, unknown>) {
  if (a.works != null && a.authors != null) throw new ToolError("INVALID_ARGUMENT", "Pass works or authors (the same thing), not both.");
  const picked = worksArg(a.works ?? a.authors);
  if (!Array.isArray(picked)) throw new ToolError("UNKNOWN_WORK", "No commentary named " + picked.unknown.map((x) => JSON.stringify(x)).join(", ") + ". Available: " + WORKS.map((w) => w.id + " = " + w.label + " (" + w.scope + ")").join("; ") + ". (Matthew Henry here is the Complete commentary; the Concise is not included.)", WORKS.map((w) => w.id));
  const raw = a.exclude == null || a.exclude === "" ? [] : Array.isArray(a.exclude) ? a.exclude.map(String) : String(a.exclude).split(",");
  const ex: [Axis, string][] = [];
  for (const t of raw.map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    const [axis, value] = t.split(":").map((x) => x.trim());
    if (!axis || !value || !(TAG_AXES as string[]).includes(axis)) throw new ToolError("INVALID_ARGUMENT", "exclude entries look like axis:value with axis one of " + TAG_AXES.join(", ") + " (e.g. \"soteriology:arminian\"); got " + JSON.stringify(t) + ".", TAG_AXES.map((x) => x + ":" + AXES[x][0]));
    if (axis !== "tradition" && !(AXES[axis as Axis] as readonly string[]).includes(value)) throw new ToolError("INVALID_ARGUMENT", "Unknown " + axis + " value " + JSON.stringify(value) + ". Values: " + AXES[axis as Axis].join(", ") + ".", AXES[axis as Axis].map((v) => axis + ":" + v));
    ex.push([axis as Axis, value]);
  }
  const works: string[] = [], excluded: { work: string; excluded_by: string[] }[] = [], notes: string[] = [];
  for (const id of picked) {
    const hit = ex.filter(([ax, v]) => tagValues(TAGS[id][ax]).includes(v)).map(([ax, v]) => ax + ":" + v);
    if (hit.length) { excluded.push({ work: id, excluded_by: hit }); continue; }
    works.push(id);
    for (const [ax, v] of ex) { const c = TAGS[id][ax].contributors?.filter((k) => (Array.isArray(k.value) ? k.value : [k.value]).includes(v)); if (c?.length) notes.push(id + " is tagged " + ax + ":" + (TAGS[id][ax].value as string) + " at work level, so exclude " + ax + ":" + v + " did not remove it; contributor(s) tagged " + v + ": " + c.map((k) => k.name).join(", ") + "."); }
  }
  if (ex.length) notes.push("exclude " + JSON.stringify(raw.map((x) => x.trim())) + " removed " + (excluded.length ? excluded.map((e) => e.work).join(", ") : "no work") + " (listed in excluded_works). Tags and their sources: commentary_works.");
  if (!works.length) throw new ToolError("INVALID_ARGUMENT", "The exclude filter removed every requested work (" + excluded.map((e) => e.work + " by " + e.excluded_by.join(", ")).join("; ") + "). Relax exclude or name other works.", WORKS.map((w) => w.id));
  return { works, excluded, notes };
}
const COMMENTARY_NOTE = "Each comment is its author's own view, quoted verbatim under the author's name and date; the server neither endorses it nor adds interpretation.";
async function worksListing(db: Db, extra?: string) {
  const rows = await db.all<{ work: string; entries: number; chars: number; books: string }>("SELECT work, entries, chars, books FROM commentary_work ORDER BY ord");
  return {
    works: rows.map((r) => { const w = WORK_BY_ID.get(r.work)!; return { id: r.work, name: w.label, author: w.author, year: w.year, scope: w.scope, entries: r.entries, characters: r.chars, books: (JSON.parse(r.books) as string[]).length, tags: TAGS[r.work] }; }),
    tag_axes: { soteriology: AXES.soteriology, eschatology: AXES.eschatology, tradition: "the author's own church affiliation(s); e.g. " + AXES.tradition.join(", ") },
    filters: "commentary and commentary_search take works (an allow-list of ids, same as authors) and exclude (e.g. [\"soteriology:arminian\"]); by default every work is returned, and excluded works are named in excluded_works.",
    notes: [...(extra ? [extra] : []), "Tags are factual labels with a source note each (basis: denomination = the author's recorded church membership or ordination; own-text = the author's own words; biographical = a reference work; secondary = a later writer's characterization, lower confidence). They describe the author, not the truth of what he says; \"unstated\" means no clear source was found.", "Pass reference (and optionally authors, e.g. [\"mhc\", \"jfb\"]) to read the comments on a passage, or use commentary_search to find words in them.", COMMENTARY_NOTE],
    attribution: attribution(rows.map((r) => r.work), true),
  };
}
function worksArg(v: unknown): string[] | { unknown: string[] } {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return WORKS.map((w) => w.id);
  const list = Array.isArray(v) ? v.map(String) : String(v).split(/[,;]/);
  const out: string[] = [], bad: string[] = [];
  for (const raw of list) {
    const k = raw.toLowerCase().replace(/[^a-z]/g, "");
    if (!k) continue;
    if (k === "all") { for (const w of WORKS) if (!out.includes(w.id)) out.push(w.id); continue; }
    const w = WORKS.find((x) => x.id === k || x.aliases.includes(k));
    if (!w) bad.push(raw.trim()); else if (!out.includes(w.id)) out.push(w.id);
  }
  return bad.length ? { unknown: bad } : out;
}
async function commentary(db: Db, a: Record<string, unknown>) {
  const sel = selectWorks(a), works = sel.works;
  if (a.reference == null || a.reference === "") return worksListing(db);
  const detail = String(a.detail ?? "full");
  if (detail !== "full" && detail !== "outline") throw new ToolError("INVALID_ARGUMENT", "detail must be \"full\" (the comments' text, paged; default) or \"outline\" (which entries exist: work, range, size and the opening words).");
  const r = await readRefs(db, String(a.reference), a.versification);
  if (!r.all.length) throw new ToolError("INVALID_REFERENCE", "No verses found for \"" + a.reference + "\".", ["Ephesians 6:10-20", "John 3:16"]);
  if (r.all.length > MAX_PASSAGE_VERSES) throw new ToolError("INVALID_ARGUMENT", "\"" + a.reference + "\" spans " + r.all.length + " verses; commentary takes at most " + MAX_PASSAGE_VERSES + " verses per call (a chapter, or a few).", ["Ask for one chapter at a time", "detail: \"outline\" to see which comments exist first"]);
  const set = new Set(r.all);
  const ordOf = new Map(works.map((w, i) => [WORKS.findIndex((x) => x.id === w), i]));
  const chs = [...new Set(r.all.map((v) => Math.floor(v / 1000)))];
  const idx = await db.all<{ chapter: number; data: string }>("SELECT chapter, data FROM commentary_index WHERE chapter IN (SELECT value FROM json_each(?))", [JSON.stringify(chs)]);
  const hits: { id: number; rank: number; ch: number }[] = [];
  for (const row of idx) {
    const d = JSON.parse(row.data) as number[];
    for (let k = 0; k < d.length; k += 4) {
      const rank = ordOf.get(d[k]); if (rank == null) continue;
      let hit = false;
      for (let v = Math.max(1, d[k + 1]); v <= d[k + 2] && !hit; v++) hit = set.has(row.chapter * 1000 + v);
      if (hit) hits.push({ id: d[k + 3], rank, ch: row.chapter });
    }
  }
  type CRow = { id: number; work: string; kind: string; vstart: number; vend: number; chars: number; lead?: string };
  const meta = hits.length ? await db.all<CRow>("SELECT id, work, kind, vstart, vend, chars" + (detail === "outline" ? ", substr(text, 1, 300) AS lead" : "") + " FROM commentary WHERE id IN (SELECT value FROM json_each(?))", [JSON.stringify(hits.map((h) => h.id))]) : [];
  const KIND = { book: 0, chapter: 1, verse: 2 } as Record<string, number>;
  const rankOf = new Map(hits.map((h) => [h.id, h.rank]));
  meta.sort((p, q) => rankOf.get(p.id)! - rankOf.get(q.id)! || Math.floor(p.vstart / 1000) - Math.floor(q.vstart / 1000) || KIND[p.kind] - KIND[q.kind] || p.vstart - q.vstart || p.id - q.id);
  const rangeOf = (m: CRow) => m.kind === "book" ? BOOKS[Math.floor(m.vstart / 1e6) - 1].osis + " (book introduction)" : m.kind === "chapter" ? osisOf(m.vstart).replace(/\.0$/, "") + " (chapter introduction)" : osisRange(m.vstart, m.vend);
  const label = (m: CRow) => ({ work: m.work, source: WORK_BY_ID.get(m.work)!.label, kind: m.kind === "verse" ? (m.work === "mhc" ? "section" : "verse") : m.kind + "_introduction", range: rangeOf(m) });
  const found = new Set(meta.map((m) => m.work));
  const without = works.filter((w) => !found.has(w)).map((w) => ({ work: w, reason: w === "barnes" && Math.floor(r.all[0] / 1e6) < 40 ? "Barnes covers the New Testament only" : "no comment on these verses in this work" }));
  const notes: string[] = [...r.notes, ...sel.notes, COMMENTARY_NOTE, "Entries are matched when the verses they comment on overlap the request. Matthew Henry comments by sections (range = the whole section); a chapter introduction is matched by verse 1 and a book introduction by 1:1."];
  const header = { reference: r.ranges.map(rangeLabel).join("; "), ...(r.scheme !== "english" ? { input_versification: r.scheme } : {}), works, ...(sel.excluded.length ? { excluded_works: sel.excluded } : {}), total_entries: meta.length, ...(without.length ? { works_without_entries: without } : {}) };
  const srcIds = [...found];
  if (detail === "outline") {
    const rows = meta.map((m, i) => ({ n: i + 1, ...label(m), characters: m.chars, opening: (m.lead ?? "").length >= 300 ? (m.lead ?? "").replace(/\s+\S*$/, "") + " ..." : m.lead ?? "" }));
    const offset = decCursor(a.cursor);
    const page = rows.slice(offset, offset + 20); // v0.7.1: outline pages of at most 20 entries (was 100) to keep CPU down
    return fitResponse(page.length, page.map((o) => byteLen(JSON.stringify(o)) + 1), (n) => {
      const next = offset + n < rows.length ? encCursor(offset + n) : undefined;
      return { ...header, detail, returned: n, ...(next ? { next_cursor: next } : {}), entries: page.slice(0, n), notes: [...notes, "detail \"outline\" lists the entries; pass detail \"full\" (the default) for the text."], attribution: attribution(srcIds, !a.cursor) };
    });
  }
  const maxChars = a.max_chars == null ? null : intArg(a.max_chars, "max_chars", 4000, 200, 30000);
  const cur = decCursorAt(a.cursor);
  if (meta.length && cur.i >= meta.length) throw new ToolError("INVALID_CURSOR", "Cursor is past the last entry; start again without a cursor.");
  const pageNote = "The response is limited to " + MAX_BYTES_TEXT + " bytes: next_cursor continues (entries are cut at a paragraph break where possible; text_range gives the character positions of a partial entry).";
  const skeleton = (ents: unknown[], next?: string, nts = notes) => ({ ...header, ...(next ? { next_cursor: next } : {}), entries: ents, notes: nts, attribution: attribution(srcIds, !a.cursor) });
  let budget = COMMENTARY_PAGE_BYTES - byteLen(JSON.stringify(skeleton([], encCursorAt(9999, 99999999)))) - byteLen(JSON.stringify(pageNote)) - 120; // PROF
  const ents: Record<string, unknown>[] = [];
  let i = cur.i, o = cur.o, next: string | undefined;
  while (i < meta.length) {
    const m = meta[i];
    const head = { n: i + 1, ...label(m), characters: m.chars };
    const metaBytes = byteLen(JSON.stringify({ ...head, text: "", text_range: { from: 99999, to: 99999, of: 99999 }, cut_mid_paragraph: true })) + 2;
    if (ents.length && budget - metaBytes < 1500) { next = encCursorAt(i, o); break; }
    // max_chars (v0.7.1): at most max_chars characters of an entry per response; the entry is then marked truncated, with continue_cursor to read on from there
    const cap = maxChars == null ? Infinity : maxChars;
    const want = Math.max(1, Math.min(m.chars - o, budget - metaBytes, cap));
    const [{ t: raw }] = await db.all<{ t: string }>("SELECT substr(text, ?, ?) AS t FROM commentary WHERE id = ?", [o + 1, want, m.id]);
    const fit = fitPiece(raw, o + raw.length >= m.chars, Math.max(200, budget - metaBytes), "\n");
    const done = fit.done || o + fit.used >= m.chars;
    const excerpted = !done && maxChars != null && m.chars - o > cap && cap <= budget - metaBytes; // the cap, not the page budget, ended this entry
    ents.push({ ...head, text: fit.piece, ...(done && o === 0 ? {} : { text_range: { from: o, to: o + fit.piece.length, of: m.chars } }), ...(fit.midParagraph ? { cut_mid_paragraph: true } : {}),
      ...(excerpted ? { truncated: true, continue_cursor: encCursorAt(i, o + fit.used) } : {}) });
    budget -= metaBytes + byteLen(JSON.stringify(fit.piece)) - 2;
    if (excerpted) { i++; o = 0; continue; }
    if (done) { i++; o = 0; } else { o += fit.used; next = encCursorAt(i, o); break; }
  }
  if (!next && i < meta.length) next = encCursorAt(i, 0);
  const ex = ents.filter((e) => e.truncated).length;
  return skeleton(ents, next, [...notes, ...(next ? [pageNote] : []), ...(ex ? ["max_chars " + maxChars + ": " + ex + " entr" + (ex === 1 ? "y is" : "ies are") + " excerpted (truncated: true); pass its continue_cursor as cursor to read the rest of that entry, or next_cursor to go on to the following entries."] : [])]);
}
async function commentarySearch(db: Db, a: Record<string, unknown>) {
  const sel = selectWorks(a), works = sel.works;
  const q = String(a.query ?? "").trim();
  if (!q) throw new ToolError("INVALID_ARGUMENT", "query is required, e.g. \"whole armour\" or \"principalities\".");
  const m = String(a.match ?? "all");
  if (!["all", "any", "phrase"].includes(m)) throw new ToolError("INVALID_ARGUMENT", "match must be \"all\" (every word, default), \"any\" or \"phrase\".");
  const order = String(a.order ?? "relevance");
  if (!["relevance", "canonical"].includes(order)) throw new ToolError("INVALID_ARGUMENT", "order must be \"relevance\" (default) or \"canonical\" (Genesis to Revelation).");
  const detail = String(a.detail ?? "snippet");
  if (!["snippet", "brief"].includes(detail)) throw new ToolError("INVALID_ARGUMENT", "detail must be \"snippet\" (the matching passage, default) or \"brief\" (the entry's opening words).");
  const limit = intArg(a.limit, "limit", 20, 1, 100);
  const offset = decCursor(a.cursor);
  const rs = bookRanges(booksArg(a.books), a.testament as string | undefined);
  const match = buildMatch(q, m);
  const where = "commentary_fts MATCH ? AND c.work IN (SELECT value FROM json_each(?))" + (rs ? " AND (" + rs.map(() => "c.vstart BETWEEN ? AND ?").join(" OR ") + ")" : "");
  // book introductions are keyed to chapter 0 of their book, so a book filter range starts at chapter 0
  const params: unknown[] = [match, JSON.stringify(works), ...(rs ? rs.flatMap((x) => [Math.floor(x.start / 1e6) * 1e6, x.end]) : [])];
  type R = { id: number; work: string; kind: string; vstart: number; vend: number; chars: number; s: string };
  let total = 0, rows: R[] = [];
  try {
    // all five works and no book filter: count from the FTS index alone (no join to the 55k-row table, which D1 would bill as rows read)
    total = (await (works.length === WORKS.length && !rs ? db.all<{ n: number }>("SELECT count(*) AS n FROM commentary_fts WHERE commentary_fts MATCH ?", [match]) : db.all<{ n: number }>("SELECT count(*) AS n FROM commentary_fts f JOIN commentary c ON c.id = f.rowid WHERE " + where, params)))[0].n;
    rows = await db.all<R>("SELECT c.id, c.work, c.kind, c.vstart, c.vend, c.chars, " + (detail === "snippet" ? "snippet(commentary_fts, 0, '\u00ab', '\u00bb', ' ... ', 32)" : "substr(c.text, 1, 300)") + " AS s FROM commentary_fts f JOIN commentary c ON c.id = f.rowid WHERE " + where +
      " ORDER BY " + (order === "relevance" ? "bm25(commentary_fts), c.id" : "c.vstart, c.id") + " LIMIT ? OFFSET ?", [...params, limit, offset]);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/fts5|syntax|MATCH|no such column|unterminated/i.test(msg)) { const g = ftsGuidance(msg, q); throw new ToolError("INVALID_QUERY", g.message, g.suggestions); }
    throw e;
  }
  const items = rows.map((x) => ({ work: x.work, source: WORK_BY_ID.get(x.work)!.label,
    kind: x.kind === "verse" ? (x.work === "mhc" ? "section" : "verse") : x.kind + "_introduction",
    range: x.kind === "book" ? BOOKS[Math.floor(x.vstart / 1e6) - 1].osis + " (book introduction)" : x.kind === "chapter" ? osisOf(x.vstart).replace(/\.0$/, "") + " (chapter introduction)" : osisRange(x.vstart, x.vend),
    characters: x.chars, ...(detail === "snippet" ? { snippet: x.s } : { opening: x.s.length >= 300 ? x.s.replace(/\s+\S*$/, "") + " ..." : x.s }) }));
  const notes = [...sel.notes, COMMENTARY_NOTE, "Whole words without stemming (add * for a prefix: armou*); relevance is SQLite bm25, a text-match score, not a judgment of importance." + (detail === "snippet" ? " «...» marks the matched words inside the source text." : "") + " Read an entry with commentary (reference = its range, authors = its work)."];
  if (!total) notes.push("No comment matched. Try match \"any\", fewer words, or a prefix with *.");
  const srcIds = [...new Set(items.map((x) => x.work))];
  return fitResponse(items.length, items.map((o2) => byteLen(JSON.stringify(o2)) + 1), (n) => {
    const next = offset + n < total ? encCursor(offset + n) : undefined;
    return { query: q, match: m, order, works, ...(sel.excluded.length ? { excluded_works: sel.excluded } : {}), total, returned: n, ...(next ? { next_cursor: next } : {}), results: items.slice(0, n),
      notes: n < items.length ? [...notes, "Page shortened to " + n + " results to keep the whole response within " + MAX_BYTES_TEXT + " bytes; next_cursor continues."] : notes,
      attribution: attribution(srcIds.length ? srcIds : works, !a.cursor) };
  });
}

// ------------------------------------------------------------------ registry
const versificationProp = { type: "string", enum: ["english", "hebrew", "greek"], description: "Numbering the reference is written in: english (KJV numbering, the default), hebrew (Masoretic) or greek (NA critical Greek NT). A verse that does not exist in that numbering is an error that names the English equivalent; results always use English ids." };
const bookFilterProps = {
  books: { type: "array", maxItems: MAX_BOOKS, items: { type: "string" }, description: "Limit to these books or book ranges, e.g. [\"John\", \"Romans-Galatians\"]. At most " + MAX_BOOKS + " entries." },
  testament: { type: "string", enum: ["OT", "NT"], description: "Limit to Old or New Testament." },
};
// Translation names are validated by the server, not by the client's schema, so an unsupported name (ESV, NET, ...) reaches the server and gets its explanation.
const translationDesc = "One of kjv, web, bsb. Other names (ESV, NET, NIV...) are not openly licensed and return an INVALID_TRANSLATION error explaining so.";

export interface ToolDef {
  name: string; title: string; description: string; inputSchema: Record<string, unknown>;
  annotations: typeof READ_ONLY & { title: string };
  run: (db: Db, args: Record<string, unknown>) => Promise<unknown>;
}

export const TOOLS: ToolDef[] = [
  {
    name: "get_passage", title: "Get Bible passage",
    description: "Return verse text for a reference in one or more public-domain translations (kjv, web, bsb). Accepts single verses, ranges, chapters, cross-chapter ranges and ;-separated lists (\"2 Cor 13:14\", \"John 14:16-17,26; 15:26\", \"Psalm 23\"). Verse ids use English (KJV) numbering. With versification \"hebrew\" or \"greek\" the reference is read in that numbering (a verse that does not exist there is an error with the English equivalent) and mapped to English ids. " +
      "KJV italics (translator-supplied words) come back in [square brackets]. Max 200 verses per call, and the whole response (verses, notes, attribution) stays within 32,768 bytes; next_cursor continues. Psalm titles: KJV prints the title unnumbered above verse 1 while the Hebrew numbers it as verse 1 or 1-2, so alt_numbering and a note explain the merged verses. Optional Hebrew/Greek words with Strong's numbers; the Textus Receptus's epistle subscriptions (\"written from ...\") are marked subscription. Quote only from these results, never from memory.",
    inputSchema: { type: "object", properties: {
      reference: { type: "string", description: "Bible reference, e.g. \"2 Corinthians 13:14\" or \"Romans 8:1-11\"." },
      translations: { type: "array", maxItems: 3, items: { type: "string" }, description: "Default [\"kjv\"]. At most 3 (kjv, web, bsb). " + translationDesc },
      versification: versificationProp,
      original: { type: "string", enum: ["none", "text", "words"], description: "Include STEPBible Hebrew/Greek: text, or words with transliteration|Strong's|gloss. Default none." },
      cursor: { type: "string", description: "next_cursor from a previous call." },
    }, required: ["reference"], additionalProperties: false },
    annotations: { title: "Get Bible passage", ...READ_ONLY }, run: getPassage,
  },
  {
    name: "search_text", title: "Search Bible text",
    description: "Full-text word search (SQLite FTS5) in one translation. Whole-word matching without stemming, case-insensitive; add * for prefixes (comfort*). Returns verse ids + text in canonical order with total count and cursor. " +
      "Note: KJV and BSB print the divine name (YHWH) as LORD while WEB prints Yahweh, so counts for Lord/LORD/Yahweh differ by translation; for the Hebrew name itself use strongs_occurrences H3068. match: \"fts5\" accepts raw FTS5 syntax such as NEAR(spirit truth, 3); syntax errors explain the fix.",
    inputSchema: { type: "object", properties: {
      query: { type: "string", description: "Words to find, e.g. \"Comforter\" or \"Holy Ghost\"." },
      translation: { type: "string", description: "Default kjv. " + translationDesc },
      match: { type: "string", enum: ["all", "any", "phrase", "fts5"], description: "all words (default), any word, exact phrase, or raw FTS5 syntax." },
      ...bookFilterProps,
      order: { type: "string", enum: ["canonical", "relevance"], description: "Default canonical (Genesis to Revelation)." },
      limit: { type: "integer", minimum: 1, maximum: 100, description: "Results per page: 1-100, default 20 (a page may end sooner to stay within 32,768 bytes; next_cursor continues)." },
      cursor: { type: "string" },
    }, required: ["query"], additionalProperties: false },
    annotations: { title: "Search Bible text", ...READ_ONLY }, run: searchText,
  },
  {
    name: "strongs_lookup", title: "Strong's lexicon entry",
    description: "Lexicon entry for a Strong's number: lemma, transliteration, gloss (with its source), definition (Greek: Abbott-Smith via STEPBible TBESG, plus, only when thayer: true is passed, a separate thayer entry from Thayer's Greek-English Lexicon, 1889 (otherwise a short thayer_hint says it is available); Hebrew/Aramaic: two separate labelled sources under definitions, the 1890 Strong's dictionary and a condensed Brown-Driver-Briggs outline, both Open Scriptures HebrewLexicon; a lettered id whose number has no BDB split of its own gets the number's BDB entry and says so under match), STEPBible sense distinctions with per-sense counts, the contextual per-word glosses STEPBible uses in tagged text, and occurrence counts. Accepts G4151, g4151, G04151, H7307, or a sense id like G4151H (an unattested sense is an UNKNOWN_SENSE error, never a silent fallback). " +
      "Extended Greek numbers above G5624 (STEPBible's, e.g. G6063 for forms of οἶδα) are looked up like any other and carry a crosswalk: STEPBible's TBESG statement of which standard number it is a form/spelling/part of (G6063 = a Form of G1492H), with each related id's own counts; counts are never merged. Each Greek definition names its basis (Abbott-Smith's remarks in brackets are his own). " + SENSE_DOC,
    inputSchema: { type: "object", properties: {
      id: { type: "string", description: "Strong's number, e.g. G4151, H7307, or sense id G4151H." },
      thayer: { type: "boolean", description: "Greek ids only. Default false. Set true to add the entry from Thayer's Greek-English Lexicon (1889): a long, separately labelled entry with fuller classical-Greek and New Testament usage, the senses of the word, and notes on how it differs in biblical use. Ask for it when the brief Abbott-Smith definition is not enough: a word study, a word with many senses or a disputed sense, or whenever the user wants lexical depth. Leave it off for a quick gloss or when only the meaning of a word in one verse is needed; it can add several KB." },
      full_definition: { type: "boolean", description: "Return the whole definition instead of the first 1500 characters (Greek: the Abbott-Smith definition, and the Thayer entry when thayer is true; for Hebrew, the whole BDB outline instead of about 1500 characters of it)." },
    }, required: ["id"], additionalProperties: false },
    annotations: { title: "Strong's lexicon entry", ...READ_ONLY }, run: strongsLookup,
  },
  {
    name: "strongs_occurrences", title: "Every verse for a Strong's number",
    description: "Every verse containing a Strong's number (from STEPBible TAHOT/TAGNT tagging), with total verse and word counts, optional book/testament filter, Greek edition filter (all/tr/na; Greek ids only, an edition on a Hebrew id is an INVALID_ARGUMENT error) and verse text in one translation. Extended Greek numbers (G6063) are listed on their own, with a crosswalk to the related standard number and its counts, never merged. A base id (G4151) returns all senses with per-sense counts; a sense id (G4151G) returns only that sense. " +
      "Morphology: morph filters to words with a given parsing (e.g. {\"case\": \"genitive\"} for G4151 = the genitive forms; counts then cover only those words) and words: true adds the matching words (surface, transliteration, morph code, plus a morph_legend of STEPBible's expansions). A filter that cannot apply to this id (a tense on a noun, an edition on a Hebrew word) is an INVALID_ARGUMENT error that lists what does apply; a filter that applies but matches nothing returns 0 with a note listing the values the id's words do have. Paginated (default 50, max 200; 25 and max 50 with words). " + SENSE_DOC,
    inputSchema: { type: "object", properties: {
      id: { type: "string", description: "Strong's number, e.g. G3875, or a sense id such as G4151G to filter to one sense." },
      ...bookFilterProps,
      edition: { type: "string", enum: ["all", "tr", "na"], description: "Greek ids only: all editions (default), Textus Receptus, or Nestle-Aland. On a Hebrew/Aramaic id anything but all is an INVALID_ARGUMENT error." },
      morph: { type: "object", description: "Only words whose STEPBible morph code has all of these features (case-insensitive values as STEPBible publishes them). Greek: function (Noun, Verb, Adjective...), tense, voice, mood, person (1st/2nd/3rd, or first/second/third), case, number, gender, extra. Hebrew/Aramaic: function, stem, form, tense, voice, mood, person, gender, number, state, action. Example {\"case\": \"genitive\", \"number\": \"singular\"}. A value no code has returns the valid values; a feature that does not apply to this id's part of speech (tense on a noun) is an INVALID_ARGUMENT error naming the features that do.",
        properties: Object.fromEntries(MORPH_KEYS.map((k) => [k, { type: "string" }])), additionalProperties: false },
      morph_code: { type: "string", maxLength: 40, description: "Only words with this STEPBible morph code; * and ? wildcards allowed, e.g. \"N-GSN\", \"V-PA*\", \"HVqp3ms\" (Hebrew/Aramaic codes start with H or A). Up to 40 characters." },
      words: { type: "boolean", description: "Add, per verse, the words carrying this id (word, translit, morph code, sense id when you passed a base id) and a morph_legend. Default false." },
      translation: { type: "string", description: "Text to include with each verse; none for ids only. Default kjv. " + translationDesc },
      limit: { type: "integer", minimum: 1, maximum: 200, description: "Verses per page: 1-200, default 50 (with words: true, default 25 and at most 50). A page may end sooner to stay within 32,768 bytes; next_cursor continues." },
      cursor: { type: "string" },
    }, required: ["id"], additionalProperties: false },
    annotations: { title: "Every verse for a Strong's number", ...READ_ONLY }, run: strongsOccurrences,
  },
  {
    name: "tagged_text", title: "Word-by-word tagged Hebrew/Greek text",
    description: "The Hebrew/Aramaic (TAHOT) or Greek (TAGNT) text of a verse or short passage, word by word: surface form, transliteration, STEPBible's contextual English gloss, Strong's number with STEPBible sense letter, morphology code and its expansion (e.g. N-GSN = \"Noun Genitive Singular Neuter\"). Merged Greek words and Hebrew words with prefixes list each part under parts. Sense letters on Strong's numbers (G4151G, G4151H) are STEPBible's editorial judgments, relayed unaltered. TR/NA edition marks where a Greek word is in only one text tradition; the TR's epistle subscriptions are marked subscription. Verse ids use English (KJV) numbering (versification reads the reference in hebrew or greek numbering). Each response stays within 32,768 bytes and 100 verses; next_cursor continues. compact: true drops the per-word parse text for a morph_legend (more verses per page, e.g. Romans 8); translation adds a verse's text in kjv/web/bsb beside its words.",
    inputSchema: { type: "object", properties: {
      reference: { type: "string", description: "Bible reference, in English (KJV) numbering unless versification says otherwise, e.g. \"John 3:8\" or \"Genesis 1:1-3\"." },
      versification: versificationProp,
      compact: { type: "boolean", description: "Default false. true: each word keeps its morph code and the expansions move to one morph_legend, so more verses fit per page." },
      translation: { type: "string", description: "Also return each verse's text in this translation (kjv, web or bsb) next to its words. Default none. " + translationDesc },
      cursor: { type: "string", description: "next_cursor from a previous call." },
    }, required: ["reference"], additionalProperties: false },
    annotations: { title: "Word-by-word tagged Hebrew/Greek text", ...READ_ONLY }, run: taggedText,
  },
  {
    name: "cross_references", title: "Cross-references for a verse",
    description: "Cross-references from OpenBible.info (CC BY; mostly the Treasury of Scripture Knowledge; the attribution names the data snapshot date and file hash) for a verse or range (up to 200 verses, English numbering unless versification says otherwise): each target as a verse id or range with its vote count as data. Order by votes (default) or canonical (Genesis to Revelation); min_votes (default 0) filters, and entries with net negative votes are excluded unless you pass a negative min_votes; limit and cursor page; books/testament limit the targets; translation adds the target text. OpenBible's 3 John 1:15 (KJV has 14 verses) is remapped to 3 John 1:14 through STEPBible's versification table and marked remapped_from; any other reference that does not exist in KJV numbering is listed under unmapped, never dropped. For a whole chapter, per_verse (e.g. 3) spreads the results across its verses instead of ranking all of them together.",
    inputSchema: { type: "object", properties: {
      reference: { type: "string", description: "Source verse, range or chapter, in English (KJV) numbering unless versification says otherwise, e.g. \"2 Corinthians 13:14\" or \"Psalm 23\". Up to 200 verses." },
      versification: versificationProp,
      order: { type: "string", enum: ["votes", "canonical"], description: "votes = most votes first (default); canonical = by target position, Genesis to Revelation." },
      min_votes: { type: "integer", minimum: -1000, maximum: 100000, description: "Only references with at least this many net votes (range -1000 to 100000). Default 0, which leaves out net-negative ones; use a negative number to include them." },
      books: { type: "array", maxItems: MAX_BOOKS, items: { type: "string" }, description: "Limit targets to these books or book ranges, e.g. [\"Romans\", \"Matthew-John\"]. At most " + MAX_BOOKS + " entries." },
      testament: { type: "string", enum: ["OT", "NT"], description: "Limit targets to the Old or New Testament." },
      translation: { type: "string", description: "Also return each target's text in this translation (kjv, web or bsb; targets over 8 verses get text null). Default none. " + translationDesc },
      limit: { type: "integer", minimum: 1, maximum: 100, description: "References per page: 1-100, default 25 (a page may end sooner to stay within 32,768 bytes; next_cursor continues)." },
      per_verse: { type: "integer", minimum: 1, maximum: 50, description: "(1-50) Opt-in, for chapters and ranges: keep at most this many references per source verse (each verse's highest-voted), and list them source verse by source verse, so a few heavily voted verses do not fill every slot. Off by default (then all references are ranked together)." },
      cursor: { type: "string" },
    }, required: ["reference"], additionalProperties: false },
    annotations: { title: "Cross-references for a verse", ...READ_ONLY }, run: crossReferences,
  },
  {
    name: "topic_lookup", title: "Nave's Topical Bible",
    description: "Nave's Topical Bible (1896). Pass exactly one of: topic = exact heading (e.g. \"Holy Spirit\") returns its outline (nested sub-entries, refs as arrays, Nave's own See cross-references); search = words to find headings, ranked exact > heading prefix > word in heading > word in a sub-entry label (a Nave's \"See\" heading such as COMFORTER carries its targets); verse = every heading whose references contain a verse, including inside ranges (e.g. \"Acts 2:3\"; English numbering unless versification says otherwise). Search lists heading matches first and label matches separately (default 10 per page); an unknown topic suggests headings that share its words and points at search. Nave's headings and grouping are Nave's own 1896 classification; known defects in the source are flagged (source_flags). Passing more than one of topic/search/verse is an INVALID_ARGUMENT error. limit: 1-100.",
    inputSchema: { type: "object", properties: {
      topic: { type: "string", description: "Exact Nave's heading, case-insensitive." },
      search: { type: "string", description: "Words to find in headings and sub-entry labels." },
      verse: { type: "string", description: "A verse or short passage (up to 200 verses), English (KJV) numbering unless versification says otherwise; returns the headings whose references include it, e.g. \"John 3:16\"." },
      versification: versificationProp,
      limit: { type: "integer", minimum: 1, maximum: 100, description: "Maximum 100. Outline lines (topic) or matches (verse) per page, default 25; headings per page for search, default 10." },
      cursor: { type: "string" },
    }, additionalProperties: false },
    annotations: { title: "Nave's Topical Bible", ...READ_ONLY }, run: topicLookup,
  },
  {
    name: "textual_variants", title: "Greek NT text and textual variants (SBLGNT apparatus)",
    description: "The SBL Greek New Testament (SBLGNT, CC BY 4.0) for a New Testament verse or passage, with its critical apparatus verbatim: for each verse, the places where the SBLGNT and the other editions it compares (Westcott-Hort, Tregelles, Nestle-Aland 28, Robinson-Pierpont Byzantine; NIV's Greek and others occasionally) read differently, each entry naming the editions on each side. A sigla legend comes with the response. Verse ids use English (KJV) numbering (versification \"greek\" reads the reference in the SBLGNT's own NA-style numbering; sblgnt_ref shows it where it differs). Verses the SBLGNT does not print (e.g. Matt 17:21) are listed under not_in_sblgnt. only_variants: true returns only verses that have entries; text: false leaves out the Greek text. Up to 200 verses per call; the whole response stays within 32,768 bytes and next_cursor continues. New Testament only.",
    inputSchema: { type: "object", properties: {
      reference: { type: "string", description: "New Testament reference, e.g. \"Romans 8:1\", \"Mark 16\", \"John 7:53-8:11\"." },
      versification: { type: "string", enum: ["english", "greek"], description: "english (KJV numbering, default) or greek (the SBLGNT's own NA-style numbering)." },
      text: { type: "boolean", description: "Include the SBLGNT Greek text of each verse. Default true." },
      only_variants: { type: "boolean", description: "Only verses that have apparatus entries. Default false." },
      cursor: { type: "string", description: "next_cursor from a previous call." },
    }, required: ["reference"], additionalProperties: false },
    annotations: { title: "Greek NT text and textual variants (SBLGNT apparatus)", ...READ_ONLY }, run: textualVariants,
  },
  {
    name: "confession_lookup", title: "Westminster Standards",
    description: "The Westminster Confession of Faith (wcf), Larger Catechism (wlc) and Shorter Catechism (wsc), public-domain texts served verbatim with their Scripture proof texts. Pass document plus one of: section (wcf \"1\" = chapter 1, \"1.6\" = one section, \"1-3\" = chapters; wlc/wsc \"21\" or \"21-25\" = questions with answers; proof texts included by default), search (words that must all appear; optional document), or verse (every section or question whose proof texts include the verse, e.g. \"Romans 8:28\"; English numbering unless versification says otherwise; optional document). document alone returns its table of contents; no arguments lists the documents. proofs: true adds the proof texts (OSIS ids) and the text with its [n] footnote marks. The texts are historical confessional documents, quoted as published; the server neither endorses nor interprets them.",
    inputSchema: { type: "object", properties: {
      document: { type: "string", description: "wcf, wlc or wsc (names such as \"Westminster Confession\" or \"Shorter Catechism\" also work)." },
      section: { type: "string", description: "wcf: chapter (\"1\"), chapter range (\"1-3\") or section (\"1.6\"); wlc/wsc: question (\"21\") or range (\"21-25\"). Needs document." },
      search: { type: "string", description: "Words to find (all must appear, case-insensitive), e.g. \"effectual calling\"." },
      verse: { type: "string", description: "A verse or passage (up to 200 verses); returns the sections/questions that cite it as a proof text." },
      versification: versificationProp,
      proofs: { type: "boolean", description: "Include proof texts and [n] marks. Default true for section, false for search and verse." },
      limit: { type: "integer", minimum: 1, maximum: 100, description: "Results per page (default 50 for section, 10 for search/verse, 100 questions for a catechism's table of contents). A page may end sooner to stay within 32,768 bytes; next_cursor continues." },
      cursor: { type: "string" },
    }, additionalProperties: false },
    annotations: { title: "Westminster Standards", ...READ_ONLY }, run: confessionLookup,
  },
  {
    name: "dictionary_lookup", title: "Bible dictionaries (Easton 1897, ISBE 1915)",
    description: "Articles from two public-domain Bible reference works, quoted verbatim with a source label on every result: Easton's Bible Dictionary (1897; 3,963 short articles on people, places, customs, objects and terms) and the International Standard Bible Encyclopedia (1915; 9,349 longer articles, some book-length). Use it for background a lesson needs but the text does not give: who or what something was (a person, tribe, city, office, garment, festival, measure), how a custom worked, a historical or archaeological setting, an introduction to a Bible book. Pass exactly one of: term = a headword (case-insensitive; \"Nethinim\", \"Abraham\", \"Amos (2)\"; ISBE splits some headwords into numbered articles and some entries combine several headwords, e.g. \"SWADDLE; SWADDLING-BAND\", and both are found) returns the article text, up to 32,768 bytes per call, with next_cursor continuing a long article at a paragraph break; an unknown headword is an UNKNOWN_TERM error with the nearest headwords. search = words in headwords and article text (whole words, add * for a prefix; match all/any/phrase), most relevant first or alphabetical. verse = the articles that cite a verse or passage by book name (Romans 8:28; English numbering unless versification says otherwise). detail: full (term default: the whole article), brief (search/verse default: headword, size and the first 520 characters), snippet (search only: the matching passages marked «like this»). dictionary: easton, isbe or all (default). These are historical works whose statements are their authors' own; the server does not interpret them or endorse them. Links in an article are the source's own cross-references. With no argument it lists the two dictionaries.",
    inputSchema: { type: "object", properties: {
      term: { type: "string", description: "A headword, e.g. \"Nethinim\", \"Ephod\", \"Amos (2)\". Case-insensitive; hyphens and punctuation are ignored." },
      search: { type: "string", description: "Words to find in headwords and article text, e.g. \"tabernacle curtains\" or \"circumcis*\"." },
      verse: { type: "string", description: "A verse or short passage (up to 200 verses) whose citing articles you want, e.g. \"Romans 8:28\"." },
      versification: versificationProp,
      dictionary: { type: "string", enum: ["easton", "isbe", "all"], description: "Which work to use. Default all." },
      detail: { type: "string", enum: ["full", "brief", "snippet"], description: "full = the whole article (term; default for term). brief = headword, size and opening text (default for search and verse). snippet = matching passages (search only)." },
      match: { type: "string", enum: ["all", "any", "phrase"], description: "Search only: every word (default), any word, or the exact phrase." },
      order: { type: "string", enum: ["relevance", "alphabetical"], description: "Search only. Default relevance (bm25, headword matches weighted 10x)." },
      limit: { type: "integer", minimum: 1, maximum: 100, description: "Results per page for search and verse (default 20, max 100); a page may end sooner to stay within 32,768 bytes; next_cursor continues." },
      cursor: { type: "string", description: "next_cursor from a previous call." },
    }, additionalProperties: false },
    annotations: { title: "Bible dictionaries (Easton 1897, ISBE 1915)", ...READ_ONLY }, run: dictionaryLookup,
  },
  {
    name: "commentary", title: "Bible commentaries (JFB, Matthew Henry, Barnes, Clarke, Scofield)",
    description: "Classic public-domain commentaries on a passage, quoted verbatim, each entry labelled with its work, author and date: Jamieson-Fausset-Brown (jfb, 1871), Matthew Henry's Complete commentary (mhc, 1706-1721, by sections), Barnes' Notes on the New Testament (barnes, 1832-1851), Adam Clarke (clarke, 1810-1826) and C. I. Scofield's own notes from the Scofield Reference Bible (scofield, 1917). Returns every entry whose verses overlap the reference (a verse, range or chapter, up to 200 verses), grouped by work in the order requested: book introduction (at 1:1), chapter introduction (at verse 1), then the verse or section comments with their ranges. detail full (default) gives the text, up to about 5,000 bytes per call (since v0.7.1), with next_cursor continuing at a paragraph break; max_chars (200-30000) excerpts each entry to that many characters, marking it truncated with continue_cursor to read the rest; detail outline lists the entries (range, size, opening words) so you can pick. works_without_entries says which requested works have nothing there (Barnes is NT only). Without a reference it lists the works. Each comment is its author's own view; the server neither endorses it nor adds interpretation. Use commentary_search to find words across the commentaries. Quote only from these results, never from memory.",
    inputSchema: { type: "object", properties: {
      reference: { type: "string", description: "Passage, e.g. \"Ephesians 6:10-20\", \"John 3:16\" or \"Romans 8\". Omit to list the works." },
      authors: { type: "array", items: { type: "string" }, maxItems: 5, description: "Which works, by id or name: jfb (Jamieson-Fausset-Brown, 1871), mhc (Matthew Henry Complete, 1706-1721), barnes (Barnes, NT, 1832-1851), clarke (Adam Clarke, 1810-1826), scofield (Scofield Reference Bible notes, 1917). Default: all five, in that order (your order is kept). An unknown name is an UNKNOWN_WORK error listing the works." },
      works: { type: "array", items: { type: "string" }, maxItems: 5, description: "Allow-list of work ids (same as authors; pass one of the two). Default: all." },
      exclude: { type: "array", items: { type: "string" }, maxItems: 20, description: "Tags to exclude, as axis:value: soteriology (calvinist, arminian, lutheran, other, mixed, unstated), eschatology (dispensational-premillennial, historic-premillennial, amillennial, postmillennial, mixed, unstated) or tradition (presbyterian, anglican, methodist, congregationalist, ...), e.g. [\"soteriology:arminian\"]. Applies to the work-level tag (see commentary_works for each tag and its source). Default: nothing excluded. Every excluded work is named in excluded_works in the response." },
      detail: { type: "string", enum: ["full", "outline"], description: "full (default) = the comments' text, paged by paragraph within about 5,000 bytes per call (since v0.7.1; next_cursor continues); outline = the entries only (work, range, size, opening words), at most 20 per page." },
      max_chars: { type: "integer", minimum: 200, maximum: 30000, description: "Excerpt length (200-30000 characters): return at most this many characters of each entry in one response. A longer entry is cut at a paragraph or word boundary and marked truncated: true, with continue_cursor (pass it as cursor to read the rest of that entry). Default: no excerpting." },
      versification: versificationProp,
      cursor: { type: "string", description: "next_cursor (or an entry's continue_cursor) from a previous call (same reference, authors, detail and max_chars)." },
    }, additionalProperties: false },
    annotations: { title: "Bible commentaries (JFB, Matthew Henry, Barnes, Clarke, Scofield)", ...READ_ONLY }, run: commentary,
  },
  {
    name: "commentary_search", title: "Search the commentaries",
    description: "Full-text search across the five public-domain commentaries (jfb, mhc, barnes, clarke, scofield; see commentary): whole words without stemming, * for a prefix, match all (default), any or phrase; optional books/testament filter (by the passage commented on). Returns each matching entry's work, author label and date, range and the matching passage (snippet, «marked») or its opening words (brief), most relevant first or in canonical order; read the whole entry with commentary. Paginated (default 20, max 100). Comments are each author's own; the server adds no interpretation. Quote only from these results, never from memory.",
    inputSchema: { type: "object", properties: {
      query: { type: "string", description: "Words to find, e.g. \"whole armour\", \"principalities\", \"dispensation*\"." },
      authors: { type: "array", items: { type: "string" }, maxItems: 5, description: "Which works, by id or name: jfb (Jamieson-Fausset-Brown, 1871), mhc (Matthew Henry Complete, 1706-1721), barnes (Barnes, NT, 1832-1851), clarke (Adam Clarke, 1810-1826), scofield (Scofield Reference Bible notes, 1917). Default: all five, in that order (your order is kept). An unknown name is an UNKNOWN_WORK error listing the works." },
      works: { type: "array", items: { type: "string" }, maxItems: 5, description: "Allow-list of work ids (same as authors; pass one of the two). Default: all." },
      exclude: { type: "array", items: { type: "string" }, maxItems: 20, description: "Tags to exclude, as axis:value: soteriology (calvinist, arminian, lutheran, other, mixed, unstated), eschatology (dispensational-premillennial, historic-premillennial, amillennial, postmillennial, mixed, unstated) or tradition (presbyterian, anglican, methodist, congregationalist, ...), e.g. [\"soteriology:arminian\"]. Applies to the work-level tag (see commentary_works for each tag and its source). Default: nothing excluded. Every excluded work is named in excluded_works in the response." },
      match: { type: "string", enum: ["all", "any", "phrase"], description: "all words (default), any word, or the exact phrase." },
      order: { type: "string", enum: ["relevance", "canonical"], description: "relevance (default; bm25) or canonical (Genesis to Revelation by the passage commented on)." },
      detail: { type: "string", enum: ["snippet", "brief"], description: "snippet (default) = the matching passage; brief = the entry's first ~300 characters." },
      ...bookFilterProps,
      limit: { type: "integer", minimum: 1, maximum: 100, description: "Results per page (default 20, max 100); a page may end sooner to stay within 32,768 bytes; next_cursor continues." },
      cursor: { type: "string", description: "next_cursor from a previous call." },
    }, required: ["query"], additionalProperties: false },
    annotations: { title: "Search the commentaries", ...READ_ONLY }, run: commentarySearch,
  },
  {
    name: "commentary_works", title: "List the commentaries with author, dates, tags and sources",
    description: "Lists the five commentary works (jfb, mhc, barnes, clarke, scofield) with author(s), dates, scope, entry counts and attribution, plus factual tags on three axes (soteriology, eschatology, tradition), each with a short source note and its basis (denomination, own-text, biographical or secondary). Tags describe the author, not the truth of his comments; 'unstated' means no clear source. Multi-author works are tagged 'mixed' where contributors differ, with per-contributor entries. Use the tags with the exclude and works parameters of commentary and commentary_search.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List the commentaries with author, dates, tags and sources", ...READ_ONLY }, run: (db) => worksListing(db),
  },
];
