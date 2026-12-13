
// Independent round-trip check of Nave's references (v0.5.4).
// Reads the raw CCEL ThML (data/raw/nave_bible.xml) and parses every reference from its visible text and the
// punctuation between references (comma = same chapter, semicolon = new chapter or new chapter:verse), without
// using the osisRef attributes or the builder's code. The result is compared, per topic, with the references
// stored in the database. The only deviations from the CCEL punctuation are the documented exceptions below.

export type RefCounts = Map<string, Map<string, number>>;

const ABBR: Record<string, string> = { Ge: "Gen", Ex: "Exod", Le: "Lev", Nu: "Num", De: "Deut", Jos: "Josh", Jud: "Judg", Ru: "Ruth", "1Sa": "1Sam", "2Sa": "2Sam", "1Ki": "1Kgs", "2Ki": "2Kgs", "1Ch": "1Chr", "2Ch": "2Chr", Ezr: "Ezra", Ne: "Neh", Es: "Esth", Job: "Job", Ps: "Ps", Pr: "Prov", Ec: "Eccl", So: "Song", Isa: "Isa", Jer: "Jer", La: "Lam", Eze: "Ezek", Da: "Dan", Ho: "Hos", Joe: "Joel", Am: "Amos", Ob: "Obad", Jon: "Jonah", Mic: "Mic", Na: "Nah", Hab: "Hab", Zep: "Zeph", Hag: "Hag", Zec: "Zech", Mal: "Mal", Mt: "Matt", Mr: "Mark", Lu: "Luke", Joh: "John", Ac: "Acts", Ro: "Rom", "1Co": "1Cor", "2Co": "2Cor", Ga: "Gal", Eph: "Eph", Php: "Phil", Col: "Col", "1Th": "1Thess", "2Th": "2Thess", "1Ti": "1Tim", "2Ti": "2Tim", Ti: "Titus", Tit: "Titus", Phm: "Phlm", Heb: "Heb", Jas: "Jas", "1Pe": "1Pet", "2Pe": "2Pet", "1Jo": "1John", "2Jo": "2John", "3Jo": "3John", Jude: "Jude", Re: "Rev",
  Hos: "Hos", Neh: "Neh", Joel: "Joel", Obadiah: "Obad", Isaiah: "Isa", Jonah: "Jonah", Amos: "Amos", Dan: "Dan", Num: "Num", Jeremiah: "Jer", Joshua: "Josh", "1Joh": "1John", Ezra: "Ezra" };
const ONE = new Set(["Obad", "Phlm", "2John", "3John", "Jude"]);
const SPLIT: Record<string, string> = { Ch: "Chr", Ki: "Kgs", Sa: "Sam", Ti: "Tim", Co: "Cor", Th: "Thess", Pe: "Pet", Jo: "John" };

/** Documented exception 1: CCEL punctuation defects. CCEL prints ";" before a bare number that the 1903 printing
 * (archive.org navestopicalbibl00nave) joins with a comma or hyphen, and tags it as a whole chapter. Keyed by CCEL scripRef id. */
export const CCEL_SEMICOLON_EXCEPTIONS: Record<string, "verse" | "range"> = {
  "a-p484.2": "verse", "a-p500.8": "verse", "a-p1160.2": "verse", "h-p121.2": "verse", "h-p641.7": "verse", "j-p760.3": "verse",
  "j-p760.5": "verse", "j-p1068.8": "verse", "m-p1580.2": "verse", "p-p101.7": "verse", "s-p1446.3": "verse", "s-p2284.2": "verse",
  "u-p4.2": "verse", "w-p674.2": "verse", "d-p558.3": "verse", "d-p1219.3": "verse",
  "c-p139.2": "range", "c-p185.3": "range", "o-p199.2": "range", "s-p1176.2": "range", "s-p1497.3": "range", "v-p269.2": "range",
};
/** Documented exception 2: the CCEL heading FEAR OF GOD is missing; its block follows FEAR and is labeled REVERENCE. */
const FEAR_OF_GOD_BLOCK = "f-p411.2";

const ABBR_ALT = Object.keys(ABBR).sort((a, b) => b.length - a.length).join("|");
const ITEM = "(?:\\d+:)?\\d+(?:-(?:\\d+:)?\\d+)?";

type St = [string, number, number | null] | null;

function fmt(b: string, c0: number, v0?: number | null, c20?: number | null, v20?: number | null): string {
  let c = c0, v = v0 ?? null, c2 = c20 ?? null, v2 = v20 ?? null;
  if (ONE.has(b) && v == null) { v = c; c = 1; if (c2 != null && v2 == null) { v2 = c2; c2 = 1; } }
  if (v == null) return b + "." + c + (c2 != null && c2 !== c ? "-" + c2 : "");
  let r = b + "." + c + "." + v;
  if (v2 != null) r += c2 != null && c2 !== c ? "-" + c2 + "." + v2 : "-" + v2;
  return r;
}

function readItem(b: string, it0: string, c: number | null, v: number | null, comma: boolean): [string, number, number | null] {
  const it = it0.trim();
  let m = /^(\d+)\s*:\s*(\d+)(?:\s*-\s*(\d+)(?:\s*:\s*(\d+))?)?$/.exec(it);
  if (m) {
    c = +m[1]; v = +m[2];
    if (m[3] && m[4]) return [fmt(b, c, v, +m[3], +m[4]), +m[3], +m[4]];
    if (m[3]) return [fmt(b, c, v, null, +m[3]), c, +m[3]];
    return [fmt(b, c, v), c, v];
  }
  m = /^:\s*(\d+)(?:\s*-\s*(\d+))?$/.exec(it);
  if (m) { v = +m[1]; const v2 = m[2] ? +m[2] : null; return [fmt(b, c!, v, null, v2), c!, v2 ?? v]; }
  m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(it);
  if (m) {
    const n = +m[1], n2 = m[2] ? +m[2] : null;
    if (comma && v != null) return [fmt(b, c!, n, null, n2), c!, n2 ?? n];
    if (comma && v == null) return [fmt(b, n, null, n2, null), n2 ?? n, null];
    if (ONE.has(b)) return [fmt(b, n, null, n2, null), 1, n2 ?? n];
    return [b + "." + n + (n2 ? "-" + n2 : ""), n2 ?? n, null];
  }
  throw new Error("unreadable item " + it);
}

function readList(b: string, s: string, c: number | null, v: number | null, firstComma: boolean): [string[], number | null, number | null] {
  const out: string[] = [];
  const parts = s.trim().split(/(\s*[;,]\s*)/);
  let comma = firstComma;
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) { comma = parts[i].includes(","); continue; }
    if (!parts[i].trim()) continue;
    const [ref, nc, nv] = readItem(b, parts[i], c, v, comma);
    out.push(ref); c = nc; v = nv;
  }
  return [out, c, v];
}

const clean = (t: string) => t.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const stripLinks = (t: string) => t.replace(/<a [^>]*>[\s\S]*?<\/a>/g, " ").replace(/<[^>]+>/g, "");
function labelOf(p: string): string {
  const lab = clean(p.replace(/<scripRef[^>]*>([\s\S]*?)<\/scripRef>/g, (_m, g) => " " + g + " "));
  return lab.replace(/^[\u2013.]\s*/, "");
}
function untagged(t: string): string[] {
  const out: string[] = [];
  let b: string | null = null, c: number | null = null, v: number | null = null;
  for (let seg of t.split(";")) {
    seg = seg.trim();
    const bm = new RegExp("^(" + ABBR_ALT + ")\\s+(.*)$").exec(seg);
    if (bm) { b = ABBR[bm[1]]; seg = bm[2]; c = null; v = null; }
    if (!b) return [];
    const [refs, nc, nv] = readList(b, seg, c, v, false);
    out.push(...refs); c = nc; v = nv;
  }
  return out;
}

const OUT_RE = /^(\s*[;,.]?\s*)(with\s+)?((?::\s*\d+)|(?:\d+\s*:\s*\d+)|(?:\d+))(?:\s*-\s*(\d+)(?:\s*:\s*(\d+))?)?((?:\s*,\s*\d+(?:\s*-\s*\d+)?)*)/;
function outside(text: string, st: St, out: string[]): St {
  if (st == null) return st;
  let t = text;
  for (;;) {
    const m = OUT_RE.exec(t);
    if (!m) break;
    const sep = m[1], withw = m[2];
    if (!/[;,.:]/.test(sep) && !withw && !m[3].startsWith(":")) break;
    const b: string = st[0];
    const head = m[3].replace(/ /g, "");
    const tail = m[6] ?? "";
    const whole = head + (m[4] ? "-" + m[4] + (m[5] ? ":" + m[5] : "") : "");
    let ref: string, c: number, v: number | null;
    if (head.startsWith(":")) [ref, c, v] = readItem(b, head + (m[4] ? "-" + m[4] : ""), st[1], st[2], true);
    else if (head.includes(":")) [ref, c, v] = readItem(b, whole, st[1], st[2], false);
    else [ref, c, v] = readItem(b, whole, st[1], st[2], sep.trim().endsWith(",") && st[2] != null);
    out.push(ref); st = [b, c, v];
    for (const extra of tail.split(",").filter((e) => e.trim())) {
      [ref, c, v] = readItem(b, extra, st[1], st[2], true);
      out.push(ref); st = [b, c, v];
    }
    t = t.slice(m[0].length);
  }
  return st;
}

const SUFFIX_TAG = '<scripRef[^>]*passage="(?:Co|Th|Pe|Jo) [^"]*"[^>]*>[^<]*<\\/scripRef>';
const SUFFIX_RUN = new RegExp('(<scripRef[^>]*>[A-Za-z]+ [1-3]<\\/scripRef>)(' + SUFFIX_TAG + '(?:' + SUFFIX_TAG + '|[,;] ?)*)', "g");
const fixSuffix = (p: string) => p.replace(SUFFIX_RUN, (_m, a: string, b: string) => a + b.replace(/<[^>]+>/g, ""));

export function parseSourceRefs(xml: string): { refs: RefCounts; unhandled: string[]; exceptionsUsed: Set<string> } {
  const refs: RefCounts = new Map();
  const unhandled: string[] = [];
  const exceptionsUsed = new Set<string>();
  const add = (topic: string, list: string[]) => {
    let m = refs.get(topic); if (!m) refs.set(topic, (m = new Map()));
    for (const r of list) m.set(r, (m.get(r) ?? 0) + 1);
  };
  const leadRe = new RegExp("(?:^|\\s)(" + ABBR_ALT + ")\\s+(" + ITEM + "(?:\\s*[;,]\\s*(?:(?:" + ABBR_ALT + ")\\s+)?" + ITEM + ")*)\\s*;?\\s*$");
  const tailRe = new RegExp("^(.*?)\\s((" + ABBR_ALT + ")\\s+" + ITEM + "(?:\\s*[;,]\\s*(?:(?:" + ABBR_ALT + ")\\s+)?" + ITEM + ")*)$");

  function paragraph(p: string, topic: string): string[] {
    const out: string[] = [];
    const pieces: ({ t: string } | { attrs: string; inner: string })[] = [];
    let pos = 0;
    for (const m of p.matchAll(/<scripRef([^>]*)>([\s\S]*?)<\/scripRef>/g)) {
      pieces.push({ t: stripLinks(p.slice(pos, m.index)) });
      pieces.push({ attrs: m[1], inner: stripLinks(m[2]).replace(/\s+/g, " ").trim() });
      pos = m.index! + m[0].length;
    }
    pieces.push({ t: stripLinks(p.slice(pos)) });
    let st: St = null;
    let lead = (pieces[0] as { t: string }).t;
    if (lead.trimStart().startsWith("REVERENCE") && topic === "FEAR OF GOD") { const s = lead.trimStart(); lead = s.slice("REVERENCE".length); }
    const ml = leadRe.exec(lead);
    if (ml && pieces.length > 1 && "attrs" in pieces[1]) out.push(...untagged(ml[1] + " " + ml[2]));
    let lastSep = (pieces[0] as { t: string }).t;
    for (let idx = 1; idx < pieces.length; idx += 2) {
      const { attrs, inner } = pieces[idx] as { attrs: string; inner: string };
      const after = idx + 1 < pieces.length ? (pieces[idx + 1] as { t: string }).t : "";
      const sep = lastSep;
      const sid = /\bid="([^"]*)"/.exec(attrs)?.[1] ?? "";
      const osis = (/osisRef="([^"]*)"/.exec(attrs)?.[1] ?? "").replace(/^Bible:/, "");
      const ob = osis.split("-")[0].split(".")[0];
      try {
        const msplit = /^\s*(Ch|Ki|Sa|Ti|Co|Th|Pe|Jo)\b/.exec(after);
        if (msplit && (/^[A-Za-z]+ [1-3]$/.test(inner) || (inner === "Titus 2" && msplit[1] === "Ti"))) {
          const b = inner === "Titus 2" && msplit[1] === "Ti" ? "2Tim" : inner.slice(-1) + SPLIT[msplit[1]];
          const rest = after.trim().slice(msplit[1].length);
          const mm = /^\s*([\d\s:,\-;]*\d)/.exec(rest);
          if (!mm) throw new Error("split " + inner);
          const [rs, c, v] = readList(b, mm[1], null, null, false);
          out.push(...rs); st = [b, c ?? 1, v ?? null];
          st = outside(rest.slice(mm[0].length), st, out);
          lastSep = ";";
          continue; // the loop's own += 2 moves past the consumed tail piece
        }
        if (ob === "PrAzar" || ob === "Wis") { st = null; lastSep = after; continue; }
        const mname = /^((?:[1-3]\s?)?[A-Za-z]+)\.?\s+(.*)$/.exec(inner);
        if (mname && ABBR[mname[1].replace(/ /g, "")]) {
          const b = ABBR[mname[1].replace(/ /g, "")];
          const [rs, c, v] = readList(b, mname[2], null, null, false);
          out.push(...rs); st = [b, c ?? 1, v];
        } else if (/^[\d\s:,\-]+$/.test(inner) && st != null) {
          const b: string = st[0];
          const comma = sep.trim().endsWith(",");
          const d = CCEL_SEMICOLON_EXCEPTIONS[sid];
          if (d && !comma && st[2] != null && /^\d+$/.test(inner)) {
            exceptionsUsed.add(sid);
            const n = +inner;
            if (d === "verse") out.push(fmt(b, st[1], n)); else out.push(fmt(b, st[1], st[2], null, n));
            st = [b, st[1], n];
          } else {
            const [rs, c, v] = readList(b, inner, st[1], st[2], comma);
            out.push(...rs); st = [b, c ?? 1, v];
          }
        } else if (/^\d+$/.test(inner) && st == null) {
          unhandled.push(topic + ": bare " + inner);
        } else {
          unhandled.push(topic + ": " + inner);
          st = null;
        }
      } catch (e) {
        unhandled.push(topic + ": " + inner + " (" + (e as Error).message + ")");
        st = null;
      }
      if (st != null) st = outside(after, st, out);
      lastSep = after;
    }
    return out;
  }

  for (const bm of xml.matchAll(/<term id="([^"]*)"[^>]*>(.*?)<\/term>(.*?)<\/def>/gs)) {
    let topic = clean(bm[2]);
    if (bm[1] === FEAR_OF_GOD_BLOCK) topic = "FEAR OF GOD";
    for (const pm of bm[3].matchAll(/<p class="index(\d)"[^>]*>([\s\S]*?)<\/p>/g)) {
      const p2 = fixSuffix(pm[2]);
      const rs = paragraph(p2, topic);
      const lab = labelOf(p2);
      const lc = p2.lastIndexOf("</scripRef>");
      const tailplain = lc >= 0 ? clean(stripLinks(p2.slice(lc + "</scripRef>".length))) : clean(stripLinks(p2));
      let um = /\d/.test(tailplain) && /\d\s*$/.test(tailplain) ? tailRe.exec(lab) : null;
      if (um && !tailplain.replace(/[ ;,.]+$/, "").endsWith(um[2].replace(/[ ;,.]+$/, ""))) um = null;
      if (um && /<\/scripRef>\s*(?:Ch|Ki|Sa|Ti|Co|Th|Pe|Jo)\b/.test(p2)) um = null;
      if (um) rs.push(...untagged(um[2]));
      add(topic, rs);
    }
  }
  return { refs, unhandled, exceptionsUsed };
}
