// Reader for CrossWire SWORD "zCom" commentary modules (compressed, verse-keyed; ModDrv=zCom), written for Scofield (Versification=KJV, BlockType=BOOK).
// Per testament (ot., nt.; .cz* for chapter blocks): .bzs = per block (u32 offset, u32 compressed size, u32 uncompressed size) into .bzz (zlib blocks); .bzv = one 10-byte slot per
// key (u32 block, u32 offset in the uncompressed block, u16 size) in KJV order: slot 0 module heading, slot 1 testament heading, then per book a book
// heading slot, and per chapter a chapter heading slot (verse 0) followed by one slot per verse.
import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";

export type ZcomEntry = { book: number; chapter: number; verse: number; xml: string }; // verse 0 = chapter heading, chapter 0 = book heading
/** chapterVerses[book-1][chapter-1] = number of verses in the KJV versification (books 1-66). */
/** zCom4 modules use 12-byte slots (u32 size) instead of 10. Slots that point at the same bytes as the previous slot (SWORD "links": one comment for a range of verses) are returned once, with lastVerse set. */
export function readZcom(dir: string, chapterVerses: number[][]): (ZcomEntry & { lastVerse: number })[] {
  const out: (ZcomEntry & { lastVerse: number })[] = [];
  for (const [t, first, last] of [["ot", 1, 39], ["nt", 40, 66]] as const) {
    // block type BOOK = .bz*, CHAPTER = .cz*, VERSE = .vz*; a testament the module does not cover has no files (Barnes: NT only)
    const x = ["b", "c", "v"].find((l) => existsSync(dir + "/" + t + "." + l + "zs"));
    if (!x) continue;
    const bzs = readFileSync(dir + "/" + t + "." + x + "zs"), bzv = readFileSync(dir + "/" + t + "." + x + "zv"), bzz = readFileSync(dir + "/" + t + "." + x + "zz");
    const blocks = new Map<number, Buffer>();
    const block = (n: number) => {
      let b = blocks.get(n);
      if (!b) { const off = bzs.readUInt32LE(n * 12), size = bzs.readUInt32LE(n * 12 + 4); b = inflateSync(bzz.subarray(off, off + size)); blocks.set(n, b); }
      return b;
    };
    const keys: { book: number; chapter: number; verse: number }[] = [{ book: 0, chapter: 0, verse: 0 }, { book: 0, chapter: 0, verse: 0 }];
    for (let bk = first; bk <= last; bk++) {
      keys.push({ book: bk, chapter: 0, verse: 0 });
      chapterVerses[bk - 1].forEach((n, ci) => { for (let v = 0; v <= n; v++) keys.push({ book: bk, chapter: ci + 1, verse: v }); });
    }
    const slot = bzv.length / keys.length; // 10 (zCom) or 12 (zCom4)
    if (slot !== 10 && slot !== 12) throw new Error(t + ".bzv has " + bzv.length + " bytes; the KJV versification gives " + keys.length + " slots of 10 or 12 bytes");
    let prev = "";
    keys.forEach((k, i) => {
      if (!k.book) return;
      const bn = bzv.readUInt32LE(i * slot), off = bzv.readUInt32LE(i * slot + 4), size = slot === 10 ? bzv.readUInt16LE(i * slot + 8) : bzv.readUInt32LE(i * slot + 8);
      if (!size) { prev = ""; return; }
      const sig = bn + ":" + off + ":" + size, last = out[out.length - 1];
      if (sig === prev && last && last.book === k.book && last.chapter === k.chapter && k.verse) { last.lastVerse = k.verse; return; }
      prev = sig;
      const xml = block(bn).subarray(off, off + size).toString("utf8").replace(/\0+$/, "");
      if (xml.trim()) out.push({ ...k, xml, lastVerse: k.verse }); else prev = "";
    });
  }
  return out;
}
