// Independent check of the HelloAO commentary text against the upstream CrossWire SWORD modules it should match (JFB, MHC, Barnes, Clarke).
// Every HelloAO entry (book/chapter introduction, verse comment) is compared with the CrossWire entry at the same key (a CrossWire comment linked
// over a verse range is keyed at its first verse), after removing markup and normalizing to lower-case word tokens (letters and digits only).
// Classes: exact (same words), subset (HelloAO only omits words, e.g. "Verse 11" labels or Henry's printed KJV text), changed (HelloAO has words
// CrossWire lacks at that key), misplaced (no keyed match, but the text matches another CrossWire entry of the same book), missing (no counterpart).
// Usage: HELLOAO_DIR=<dir with <id>/<BOOK>/<ch>.json> npx tsx scripts/verify-commentary.ts   -> summary on stdout, details in data/commentary-verification.json
import Database from "better-sqlite3";
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { readZcom } from "./sword-zcom.ts";
import { bookByCode } from "../src/books.ts";

const HELLO = process.env.HELLOAO_DIR ?? "data/raw/helloao";
const WORKS = [
  { work: "jfb", hello: "jamieson-fausset-brown", sword: "JFB/modules/comments/zcom/jfb" },
  { work: "mhc", hello: "matthew-henry", sword: "MHC/modules/comments/zcom4/mhc" },
  { work: "barnes", hello: "barnes", sword: "Barnes/modules/comments/zcom/barnes" },
  { work: "clarke", hello: "adam-clarke", sword: "Clarke/modules/comments/zcom/clarke" },
];
const db = new Database("data/bible.db", { readonly: true });
const cv: number[][] = Array.from({ length: 66 }, () => []);
for (const r of db.prepare("SELECT vid FROM text_kjv").all() as { vid: number }[]) { const b = Math.floor(r.vid / 1e6), c = Math.floor(r.vid / 1000) % 1000, v = r.vid % 1000; cv[b - 1][c - 1] = Math.max(cv[b - 1][c - 1] ?? 0, v); }
const dec = (x: string) => x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const CP1252: Record<string, number> = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };
const byte = (ch: string) => { const c = ch.charCodeAt(0); return c < 0x100 ? c : CP1252[ch] ?? -1; };
let moji = 0;
const unMojibake = (t: string) => t.replace(/[\u00c2-\u00df][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/g, (m) => { const b1 = byte(m[0]), b2 = byte(m[1]); if (b1 < 0xc2 || b2 < 0x80 || b2 > 0xbf) return m; moji++; return Buffer.from([b1, b2]).toString("utf8"); });
const toks = (s: string): string[] => dec(s.replace(/<[^>]+>/g, " ")).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Myers diff on token arrays: counts of tokens only in a (HelloAO) and only in b (CrossWire), plus the first inserted runs; null when the edit distance exceeds cap. */
function diff(a: string[], b: string[], cap = 3000): { ins: number; del: number; runs: string[] } | null {
  const n = a.length, m = b.length, max = Math.min(n + m, cap), off = max + 1;
  const v = new Int32Array(2 * max + 3); const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) {
        // backtrack to collect inserted runs (tokens of a not in b)
        let ins = 0, del = 0; const insAt: number[] = []; let cx = n, cy = m;
        for (let dd = d; dd > 0; dd--) {
          const vv = trace[dd], kk = cx - cy;
          const down = kk === -dd || (kk !== dd && vv[off + kk - 1] < vv[off + kk + 1]);
          const pk = down ? kk + 1 : kk - 1, px = vv[off + pk], py = px - pk;
          while (cx > px && cy > py && cx > (down ? px : px + 1)) { cx--; cy--; }
          if (down) { del++; cy = py; cx = px; } else { ins++; insAt.push(px); cx = px; cy = py; }
        }
        const runs: string[] = []; insAt.sort((p, q) => p - q);
        for (const i of insAt) { if (runs.length >= 3) break; runs.push(a.slice(Math.max(0, i - 4), i).join(" ") + " [+" + a[i] + "] " + a.slice(i + 1, i + 5).join(" ")); }
        return { ins, del, runs };
      }
    }
  }
  return null;
}
const summary: Record<string, unknown> = {};
const details: Record<string, unknown> = {};
for (const w of WORKS) {
  const dir = HELLO + "/" + w.hello;
  if (!existsSync(dir)) { console.log(w.work + ": no HelloAO files in " + dir); continue; }
  moji = 0;
  const cw = new Map<string, string[]>();
  const byBook = new Map<number, { key: string; head: string }[]>();
  for (const e of readZcom("data/raw/sword/" + w.sword, cv)) {
    const key = e.book + ":" + e.chapter + ":" + e.verse;
    const t = toks(e.xml.replace(/<br\s*\/?>/g, " "));
    cw.set(key, (cw.get(key) ?? []).concat(t));
  }
  for (const [key, t] of cw) { const b = +key.split(":")[0]; (byBook.get(b) ?? byBook.set(b, []).get(b)!).push({ key, head: t.slice(0, 12).join(" ") }); }
  const cnt: Record<string, number> = { exact: 0, subset: 0, changed: 0, misplaced: 0, missing: 0 };
  let tokensHello = 0, tokensInserted = 0; const examples: string[] = []; const changedKeys: string[] = [];
  const used = new Set<string>(); const moved = new Map<string, number>(); let subsetOmitted = 0; const omitHist = new Map<string, number>();
  const books = JSON.parse(readFileSync(existsSync(dir + "/books.json") ? dir + "/books.json" : dir + ".books.json", "utf8")).books as { id: string }[];
  for (const bm of books) {
    const bk = bookByCode(bm.id)!;
    for (const f of readdirSync(dir + "/" + bm.id)) {
      const ch = +f.replace(".json", ""); const j = JSON.parse(readFileSync(dir + "/" + bm.id + "/" + f, "utf8"));
      const items: [string, string][] = [];
      if (j.chapter.introduction) items.push([bk.n + ":" + ch + ":0", j.chapter.introduction]);
      for (const x of j.chapter.content) if (x.type === "verse") items.push([bk.n + ":" + ch + ":" + x.number, String(x.content[0] ?? "")]);
      for (const [key, raw] of items) {
        const a = toks(w.work === "jfb" ? unMojibake(raw) : raw); if (!a.length) continue;
        tokensHello += a.length;
        const b = cw.get(key);
        const d = b ? diff(a, b) : null;
        if (b) used.add(key);
        let cls: string;
        if (d && d.ins === 0 && d.del === 0) cls = "exact";
        else if (d && d.ins === 0) { cls = "subset"; subsetOmitted += d.del; const om = b!.filter((t) => !a.includes(t)).slice(0, 6).join(" "); if (om) omitHist.set(om.split(" ").slice(0, 2).join(" "), (omitHist.get(om.split(" ").slice(0, 2).join(" ")) ?? 0) + 1); }
        else {
          const head = a.slice(0, 12).join(" ");
          const other = (byBook.get(bk.n) ?? []).find((o) => o.key !== key && o.head === head);
          cls = other ? "misplaced" : b ? "changed" : "missing";
          if (other) { const [, c1, v1] = key.split(":").map(Number), [, c2, v2] = other.key.split(":").map(Number); const t = (c2 === c1 ? "same chapter" : (c2 - c1 > 0 ? "+" : "") + (c2 - c1) + " chapter") + ", " + (v1 === 0 ? "intro" : "verse") + " -> " + (v2 === 0 ? "intro" : v2 === 1 ? "verse 1" : "verse"); moved.set(t, (moved.get(t) ?? 0) + 1); }
          if (cls === "changed") { tokensInserted += d ? d.ins : a.length; changedKeys.push(key); }
          if (examples.length < 5 && cls !== "misplaced") examples.push(cls + " " + bm.id + " " + key.split(":").slice(1).join(":") + (d ? ": +" + d.ins + "/-" + d.del + " words; " + d.runs.join(" | ") : b ? ": edit distance > 3000 words" : ": no CrossWire entry at this key"));
        }
        cnt[cls]++;
      }
    }
  }
  const total = Object.values(cnt).reduce((s, x) => s + x, 0);
  summary[w.work] = { entries: total, ...cnt, match_rate_pct: +(100 * (cnt.exact + cnt.subset) / total).toFixed(2), words_inserted_vs_crosswire: tokensInserted, of_words: tokensHello, crosswire_entries_without_helloao: [...cw.keys()].filter((k) => !used.has(k)).length, misplaced_to: Object.fromEntries(moved), subset_words_only_in_crosswire: subsetOmitted, subset_top_omitted: [...omitHist].sort((x, y) => y[1] - x[1]).slice(0, 5), ...(w.work === "jfb" ? { mojibake_repaired_before_compare: moji } : {}) };
  details[w.work] = { examples, changed_keys: changedKeys };
  console.log(w.work.padEnd(7) + JSON.stringify(summary[w.work]));
  for (const e of examples) console.log("   " + e.slice(0, 300));
}
writeFileSync("data/commentary-verification.json", JSON.stringify({ generated: new Date().toISOString(), helloao_dir: HELLO, summary, details }, null, 1));
