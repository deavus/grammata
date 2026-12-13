// Canonical 66-book Protestant canon, English (KJV) versification.
// id = 1..66; osis = OSIS book code used in verse IDs (e.g. "2Cor.13.14").
// codes = abbreviations seen in source data (eBible VPL, STEPBible, Nave's CSV).
export interface Book {
  n: number; osis: string; name: string; t: "OT" | "NT";
  codes: string[]; // source-data codes (upper-case)
  aliases: string[]; // extra user-facing names/abbreviations (lower-case, no dots/spaces)
}

const B: [string, string, string, string[]][] = [
  // osis, name, eBible code, other codes/aliases
  ["Gen", "Genesis", "GEN", ["ge", "gn"]],
  ["Exod", "Exodus", "EXO", ["ex", "exod"]],
  ["Lev", "Leviticus", "LEV", ["le", "lv"]],
  ["Num", "Numbers", "NUM", ["nu", "nm", "nb"]],
  ["Deut", "Deuteronomy", "DEU", ["dt", "deut"]],
  ["Josh", "Joshua", "JOS", ["jsh", "josh"]],
  ["Judg", "Judges", "JDG", ["jg", "jdgs", "judg"]],
  ["Ruth", "Ruth", "RUT", ["ru", "rth"]],
  ["1Sam", "1 Samuel", "1SA", ["1sm", "1s", "1sam", "isamuel", "firstsamuel", "1kingdoms"]],
  ["2Sam", "2 Samuel", "2SA", ["2sm", "2s", "2sam", "iisamuel", "secondsamuel"]],
  ["1Kgs", "1 Kings", "1KI", ["1kgs", "1k", "1kin", "ikings", "firstkings"]],
  ["2Kgs", "2 Kings", "2KI", ["2kgs", "2k", "2kin", "iikings", "secondkings"]],
  ["1Chr", "1 Chronicles", "1CH", ["1chr", "1chron", "ichronicles", "firstchronicles"]],
  ["2Chr", "2 Chronicles", "2CH", ["2chr", "2chron", "iichronicles", "secondchronicles"]],
  ["Ezra", "Ezra", "EZR", ["ezr"]],
  ["Neh", "Nehemiah", "NEH", ["ne"]],
  ["Esth", "Esther", "EST", ["es", "esth"]],
  ["Job", "Job", "JOB", ["jb"]],
  ["Ps", "Psalms", "PSA", ["ps", "psalm", "pss", "psm", "pslm"]],
  ["Prov", "Proverbs", "PRO", ["pr", "prv", "prov"]],
  ["Eccl", "Ecclesiastes", "ECC", ["ec", "eccl", "eccles", "qoh", "qoheleth"]],
  ["Song", "Song of Solomon", "SNG", ["sol", "so", "sos", "song", "songofsongs", "canticles", "cant"]],
  ["Isa", "Isaiah", "ISA", ["is"]],
  ["Jer", "Jeremiah", "JER", ["je", "jr"]],
  ["Lam", "Lamentations", "LAM", ["la"]],
  ["Ezek", "Ezekiel", "EZK", ["eze", "ezek", "ezk", "ez"]],
  ["Dan", "Daniel", "DAN", ["da", "dn"]],
  ["Hos", "Hosea", "HOS", ["ho"]],
  ["Joel", "Joel", "JOL", ["joe", "jl", "jol"]],
  ["Amos", "Amos", "AMO", ["am"]],
  ["Obad", "Obadiah", "OBA", ["ob", "obad"]],
  ["Jonah", "Jonah", "JON", ["jnh", "jon"]],
  ["Mic", "Micah", "MIC", ["mc"]],
  ["Nah", "Nahum", "NAM", ["na", "nah", "nam"]],
  ["Hab", "Habakkuk", "HAB", ["hb"]],
  ["Zeph", "Zephaniah", "ZEP", ["zp", "zeph"]],
  ["Hag", "Haggai", "HAG", ["hg"]],
  ["Zech", "Zechariah", "ZEC", ["zc", "zech"]],
  ["Mal", "Malachi", "MAL", ["ml"]],
  ["Matt", "Matthew", "MAT", ["mt", "matt"]],
  ["Mark", "Mark", "MRK", ["mk", "mr", "mar", "mrk"]],
  ["Luke", "Luke", "LUK", ["lk", "lu"]],
  ["John", "John", "JHN", ["jn", "jhn", "joh"]],
  ["Acts", "Acts", "ACT", ["ac", "actsoftheapostles"]],
  ["Rom", "Romans", "ROM", ["ro", "rm"]],
  ["1Cor", "1 Corinthians", "1CO", ["1cor", "icorinthians", "firstcorinthians"]],
  ["2Cor", "2 Corinthians", "2CO", ["2cor", "iicorinthians", "secondcorinthians"]],
  ["Gal", "Galatians", "GAL", ["ga"]],
  ["Eph", "Ephesians", "EPH", ["ephes"]],
  ["Phil", "Philippians", "PHP", ["php", "phil", "phi", "pp"]],
  ["Col", "Colossians", "COL", ["co"]],
  ["1Thess", "1 Thessalonians", "1TH", ["1th", "1thes", "1thess", "ithessalonians", "firstthessalonians"]],
  ["2Thess", "2 Thessalonians", "2TH", ["2th", "2thes", "2thess", "iithessalonians", "secondthessalonians"]],
  ["1Tim", "1 Timothy", "1TI", ["1tm", "1tim", "itimothy", "firsttimothy"]],
  ["2Tim", "2 Timothy", "2TI", ["2tm", "2tim", "iitimothy", "secondtimothy"]],
  ["Titus", "Titus", "TIT", ["ti"]],
  ["Phlm", "Philemon", "PHM", ["phlm", "phm", "philem", "pm"]],
  ["Heb", "Hebrews", "HEB", ["he"]],
  ["Jas", "James", "JAS", ["jas", "jm", "jam"]],
  ["1Pet", "1 Peter", "1PE", ["1pt", "1pet", "1p", "ipeter", "firstpeter"]],
  ["2Pet", "2 Peter", "2PE", ["2pt", "2pet", "2p", "iipeter", "secondpeter"]],
  ["1John", "1 John", "1JN", ["1jn", "1jhn", "1joh", "1jo", "ijohn", "firstjohn"]],
  ["2John", "2 John", "2JN", ["2jn", "2jhn", "2joh", "2jo", "iijohn", "secondjohn"]],
  ["3John", "3 John", "3JN", ["3jn", "3jhn", "3joh", "3jo", "iiijohn", "thirdjohn"]],
  ["Jude", "Jude", "JUD", ["jud", "jd"]],
  ["Rev", "Revelation", "REV", ["re", "rv", "revelations", "apocalypse", "apoc"]],
];

// Extra source codes that differ from the eBible code (eBible uses SOL, EZE, JOE, NAH, MAR, JOH, PHI, JAM, 1JO, 2JO, 3JO).
const EXTRA_CODES: Record<string, string[]> = {
  Song: ["SOL", "SONG", "SO"], Ezek: ["EZE"], Joel: ["JOE"], Nah: ["NAH"], Mark: ["MAR"], John: ["JOH"],
  Phil: ["PHI"], Jas: ["JAM"], "1John": ["1JO", "1JHN"], "2John": ["2JO"], "3John": ["3JO"],
  // STEPBible codes
  Exod: ["EXO"], Josh: ["JOS"], Judg: ["JDG"], "1Kgs": ["1KI"], "2Kgs": ["2KI"], Esth: ["EST"], Prov: ["PRO"],
  Eccl: ["ECC"], Obad: ["OBA"], Zeph: ["ZEP"], Zech: ["ZEC"], Matt: ["MAT"], Phlm: ["PHM"],
};

export const BOOKS: Book[] = B.map(([osis, name, code, aliases], i) => ({
  n: i + 1, osis, name, t: i < 39 ? "OT" : "NT",
  codes: Array.from(new Set([code, osis.toUpperCase(), ...(EXTRA_CODES[osis] ?? [])])),
  aliases,
}));

const norm = (s: string) => s.toLowerCase().replace(/[\s.]/g, "").replace(/^(first|1st)/, "1").replace(/^(second|2nd)/, "2").replace(/^(third|3rd)/, "3");

const LOOKUP = new Map<string, Book>();
for (const b of BOOKS) {
  for (const k of [b.name, b.osis, ...b.codes, ...b.aliases]) LOOKUP.set(norm(k), b);
  // roman numerals for numbered books: "I Corinthians", "II Kings"
  const m = b.name.match(/^([123]) (.+)$/);
  if (m) {
    const roman = ["", "i", "ii", "iii"][Number(m[1])];
    LOOKUP.set(roman + norm(m[2]), b);
  }
}
LOOKUP.set("psalms", BOOKS[18]); LOOKUP.set("songofsolomon", BOOKS[21]);

/** Source-data code (e.g. "2CO", "SOL", "Jude") to book; strict (no prefix matching). */
export function bookByCode(code: string): Book | undefined {
  return LOOKUP.get(norm(code));
}

/** User input to book. Exact alias match first, then unique prefix of a full name. */
export function findBook(input: string): Book | undefined {
  const k = norm(input);
  if (!k) return undefined;
  const exact = LOOKUP.get(k);
  if (exact) return exact;
  const pref = BOOKS.filter((b) => norm(b.name).startsWith(k));
  return pref.length === 1 ? pref[0] : undefined;
}

/** Closest book names for an "unknown book" error. */
export function suggestBooks(input: string, max = 3): string[] {
  const k = norm(input);
  const scored = BOOKS.map((b) => ({ b, d: Math.min(lev(k, norm(b.name)), lev(k, norm(b.osis)), ...b.aliases.map((a) => lev(k, a))) }));
  scored.sort((x, y) => x.d - y.d);
  return scored.slice(0, max).map((s) => s.b.name);
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Integer verse id: book*1_000_000 + chapter*1000 + verse (English/KJV versification). */
export const vidOf = (book: number, ch: number, v: number) => book * 1_000_000 + ch * 1000 + v;
export const splitVid = (vid: number) => ({ book: Math.floor(vid / 1_000_000), ch: Math.floor(vid / 1000) % 1000, v: vid % 1000 });
/** OSIS-style string id, e.g. 47013014 -> "2Cor.13.14". */
export function osisOf(vid: number): string {
  const { book, ch, v } = splitVid(vid);
  return BOOKS[book - 1].osis + "." + ch + "." + v;
}
export function humanOf(vid: number): string {
  const { book, ch, v } = splitVid(vid);
  return BOOKS[book - 1].name + " " + ch + ":" + v;
}
