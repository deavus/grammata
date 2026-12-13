// Reader for CrossWire SWORD "zLD" dictionary modules (compressed lexicon/dictionary, ModDrv=zLD), written for Easton and ISBE.
// Files: <name>.dat (keys: "KEY\r\n" + block number (u32 LE) + entry number (u32 LE), records back to back), <name>.zdx (per block: u32 offset, u32 size
// into the .zdt), <name>.zdt (zlib blocks; a decompressed block starts with a u32 entry count, then (u32 offset, u32 size) per entry, then the entries).
// Entry text is UTF-8 TEI, NUL-terminated. Nothing else is read (the .idx file is not needed).
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

export interface ZldEntry { key: string; xml: string }

export function readZld(base: string): ZldEntry[] {
  const dat = readFileSync(base + ".dat"), zdx = readFileSync(base + ".zdx"), zdt = readFileSync(base + ".zdt");
  const blocks = new Map<number, Buffer>();
  const block = (b: number) => {
    let x = blocks.get(b);
    if (!x) { const off = zdx.readUInt32LE(b * 8), sz = zdx.readUInt32LE(b * 8 + 4); x = inflateSync(zdt.subarray(off, off + sz)); blocks.set(b, x); }
    return x;
  };
  const out: ZldEntry[] = [];
  let pos = 0;
  while (pos < dat.length) {
    const nl = dat.indexOf(0x0a, pos);
    if (nl < 0 || nl + 9 > dat.length) throw new Error("zLD key record truncated at byte " + pos + " of " + base + ".dat");
    const key = dat.subarray(pos, nl).toString("utf8").replace(/\r$/, "");
    const bn = dat.readUInt32LE(nl + 1), en = dat.readUInt32LE(nl + 5);
    const b = block(bn);
    const count = b.readUInt32LE(0);
    if (en >= count) throw new Error("zLD entry " + en + " out of range in block " + bn + " (" + key + ")");
    const eo = b.readUInt32LE(4 + en * 8), es = b.readUInt32LE(8 + en * 8);
    out.push({ key, xml: b.subarray(eo, eo + es).toString("utf8").replace(/\0+$/, "") });
    pos = nl + 9;
    if (dat[pos] === 0x0d && dat[pos + 1] === 0x0a) pos += 2; else if (dat[pos] === 0x0a) pos += 1;
  }
  return out;
}
