// Reference parsing and validation (English/KJV versification).
import { BOOKS, findBook, suggestBooks, vidOf, type Book } from "./books.ts";
import { VERSE_COUNTS } from "./generated/verse-counts.ts";
import { ToolError } from "./errors.ts";

export interface Range { start: number; end: number; }

export const chapterCount = (b: Book) => VERSE_COUNTS[b.n - 1].length;
export const verseCount = (b: Book, ch: number) => VERSE_COUNTS[b.n - 1][ch - 1] ?? 0;

function checkChapter(b: Book, ch: number, raw: string) {
  const n = chapterCount(b);
  if (ch < 1 || ch > n) throw new ToolError("CHAPTER_OUT_OF_RANGE",
    b.name + " has " + n + " chapter" + (n === 1 ? "" : "s") + "; chapter " + ch + " does not exist (in \"" + raw + "\").",
    [b.name + " 1" + (n > 1 ? "-" + n : "")]);
}
function checkVerse(b: Book, ch: number, v: number, raw: string) {
  checkChapter(b, ch, raw);
  const n = verseCount(b, ch);
  if (v < 1 || v > n) throw new ToolError("VERSE_OUT_OF_RANGE",
    b.name + " " + ch + " has " + n + " verses (English/KJV numbering); " + ch + ":" + v + " does not exist (in \"" + raw + "\").",
    [b.name + " " + ch + ":" + n, "If this is Hebrew or Greek verse numbering, pass versification: \"hebrew\" or \"greek\"."]);
}

/**
 * Parse references like "2 Cor 13:14", "John 3:16-18", "Ps 23", "Ps 23-24", "John 3:16-4:2",
 * "Gen 1:1; Exod 20:1-17", "John 14:16,26; 15:26", "Jude 5", "2Cor.13.14".
 * validate=false skips range checks (used before versification mapping).
 */
export function parseReference(input: string, validate = true): Range[] {
  const OPEN = 999; // validate=false: chapter/book ends are left open (verse 999, chapter 999) for the caller to clamp to its own numbering
  const raw = String(input ?? "").trim();
  if (!raw) throw new ToolError("INVALID_REFERENCE", "Reference is empty.", ["John 3:16", "Psalm 23", "Romans 8:1-11"]);
  const out: Range[] = [];
  let book: Book | null = null;
  for (let part of raw.replace(/[\u2013\u2014]/g, "-").split(";")) {
    part = part.trim();
    if (!part) continue;
    // OSIS style "2Cor.13.14" or "John.3.16-John.3.18"
    part = part.replace(/^([1-3]?[A-Za-z]+)\.(\d+)(?:\.(\d+))?(?:-(?:[1-3]?[A-Za-z]+\.)?(\d+)(?:\.(\d+))?)?$/, (_m, b, c, v, c2, v2) =>
      b + " " + c + (v ? ":" + v : "") + (c2 ? "-" + (v2 ? c2 + ":" + v2 : c2) : ""));
    const m = part.match(/^((?:[1-3]|i{1,3}|first|second|third)?\s*[a-z][a-z.\s]*?)\s*(\d[\d:.,\s-]*)?$/i);
    let spec = part;
    if (m && /[a-z]/i.test(m[1])) {
      const b = findBook(m[1]);
      if (!b) throw new ToolError("UNKNOWN_BOOK", "Unknown book \"" + m[1].trim() + "\" in reference \"" + raw + "\".",
        suggestBooks(m[1]).map((s) => "Did you mean " + s + "?"));
      book = b; spec = (m[2] ?? "").trim();
    } else if (!book) {
      throw new ToolError("INVALID_REFERENCE", "Could not find a book name in \"" + part + "\".", ["John 3:16", "2 Corinthians 13:14"]);
    }
    const b = book!;
    if (!spec) { // whole book
      out.push({ start: vidOf(b.n, 1, 1), end: validate ? vidOf(b.n, chapterCount(b), verseCount(b, chapterCount(b))) : vidOf(b.n, OPEN, OPEN) });
      continue;
    }
    spec = spec.replace(/(\d+)\.(\d+)/g, "$1:$2").replace(/\s+/g, "");
    let curCh: number | null = null;
    const single = chapterCount(b) === 1;
    for (const item of spec.split(",").filter(Boolean)) {
      let mm: RegExpMatchArray | null;
      if ((mm = item.match(/^(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/))) {
        const c1 = +mm[1], v1 = +mm[2];
        const c2 = mm[3] ? +mm[3] : c1;
        const v2 = mm[4] ? +mm[4] : v1;
        if (validate) { checkVerse(b, c1, v1, raw); checkVerse(b, c2, v2, raw); }
        if (vidOf(b.n, c2, v2) < vidOf(b.n, c1, v1)) throw new ToolError("INVALID_REFERENCE", "Range end comes before its start in \"" + item + "\".");
        out.push({ start: vidOf(b.n, c1, v1), end: vidOf(b.n, c2, v2) });
        curCh = c2;
      } else if ((mm = item.match(/^(\d+)(?:-(\d+))?$/))) {
        const a = +mm[1], z = mm[2] ? +mm[2] : a;
        if (z < a) throw new ToolError("INVALID_REFERENCE", "Range end comes before its start in \"" + item + "\".");
        if (curCh != null || single) { // verse(s) in the current chapter, or in a one-chapter book (Jude 5)
          const ch: number = curCh ?? 1;
          if (validate) { checkVerse(b, ch, a, raw); checkVerse(b, ch, z, raw); }
          out.push({ start: vidOf(b.n, ch, a), end: vidOf(b.n, ch, z) });
          curCh = ch;
        } else { // chapter(s)
          if (validate) { checkChapter(b, a, raw); checkChapter(b, z, raw); }
          out.push({ start: vidOf(b.n, a, 1), end: vidOf(b.n, z, validate ? Math.max(1, verseCount(b, z)) : OPEN) });
        }
      } else {
        throw new ToolError("INVALID_REFERENCE", "Could not parse \"" + item + "\" in \"" + raw + "\".",
          ["Use forms like 3:16, 3:16-18, 3:16-4:2, 3, or 3-4"]);
      }
    }
  }
  if (!out.length) throw new ToolError("INVALID_REFERENCE", "No passage found in \"" + raw + "\".", ["John 3:16"]);
  return out;
}

export function validateRange(r: Range, raw: string) {
  for (const vid of [r.start, r.end]) {
    const b = BOOKS[Math.floor(vid / 1e6) - 1];
    checkVerse(b, Math.floor(vid / 1000) % 1000, vid % 1000, raw);
  }
}

/** Expand a range to every verse id in English versification order. */
export function expandRange(r: Range): number[] {
  const out: number[] = [];
  const b0 = Math.floor(r.start / 1e6), b1 = Math.floor(r.end / 1e6);
  for (let b = b0; b <= b1; b++) {
    const counts = VERSE_COUNTS[b - 1];
    for (let c = 1; c <= counts.length; c++) for (let v = 1; v <= counts[c - 1]; v++) {
      const id = vidOf(b, c, v);
      if (id >= r.start && id <= r.end) out.push(id);
    }
  }
  return out;
}

/** Book filter (names or "OT"/"NT") to vid ranges. */
export function bookRanges(books: string[] | undefined, testament?: string): Range[] | null {
  const out: Range[] = [];
  if (testament) {
    const t = testament.toUpperCase();
    if (t !== "OT" && t !== "NT") throw new ToolError("INVALID_ARGUMENT", "testament must be \"OT\" or \"NT\", got \"" + testament + "\".");
    out.push(t === "OT" ? { start: vidOf(1, 0, 0), end: vidOf(39, 999, 999) } : { start: vidOf(40, 0, 0), end: vidOf(66, 999, 999) });
  }
  for (const name of books ?? []) {
    const m = String(name).match(/^\s*(.+?)\s*(?:-\s*(.+?))?\s*$/)!;
    const b = findBook(m[1]);
    if (!b) throw new ToolError("UNKNOWN_BOOK", "Unknown book \"" + name + "\" in book filter.", suggestBooks(m[1]).map((s) => "Did you mean " + s + "?"));
    const e = m[2] ? findBook(m[2]) : b;
    if (!e) throw new ToolError("UNKNOWN_BOOK", "Unknown book \"" + m[2] + "\" in book filter.", suggestBooks(m[2]!).map((s) => "Did you mean " + s + "?"));
    out.push({ start: vidOf(b.n, 0, 0), end: vidOf(e.n, 999, 999) });
  }
  return out.length ? out : null;
}
