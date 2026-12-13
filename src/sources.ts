// Every dataset this server ships, with license + attribution. Every tool response
// includes the subset of these it drew on. Keep in sync with LICENSES/ATTRIBUTION.md.
export interface Source { id: string; name: string; license: string; url: string; attribution: string; /** short credit emitted on every response */ credit: string; /** data caveat shown with the first page of a response */ note?: string; /** snapshot or pinned version of the data, emitted on every response */ version?: string; /** SHA-256 of the exact data file served from, emitted with the first page (kept equal to scripts/sources.lock by a test) */ sha256?: string; }

export const SOURCES: Record<string, Source> = {
  kjv: {
    id: "kjv", name: "King James Version (1769 standard text)", license: "Public Domain (outside the UK)",
    url: "https://ebible.org/Scriptures/eng-kjv_vpl.zip",
    attribution: "KJV text from eBible.org (eng-kjv). Public domain in the US; Crown letters patent apply in the UK only.",
    credit: "eBible.org (eng-kjv)",
  },
  web: {
    id: "web", name: "World English Bible", license: "Public Domain",
    url: "https://ebible.org/Scriptures/eng-web_vpl.zip",
    attribution: "World English Bible (WEB) from eBible.org, public domain. \"World English Bible\" is a trademark of eBible.org; text is unaltered.",
    credit: "eBible.org; WEB is a trademark of eBible.org, text unaltered",
  },
  bsb: {
    id: "bsb", name: "Berean Standard Bible", license: "Public Domain (dedicated 2023-04-30)",
    url: "https://ebible.org/Scriptures/engbsb_vpl.zip",
    attribution: "Berean Standard Bible (BSB), public domain. berean.bible; text via eBible.org (engbsb).",
    credit: "BSB Publishing via eBible.org (engbsb)",
  },
  tagnt: {
    id: "tagnt", name: "STEPBible TAGNT (Translators Amalgamated Greek NT)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Greek NT tagging: TAGNT by Tyndale House Cambridge / STEPBible.org, CC BY 4.0 (STEPBible.github.io/STEPBible-Data). Reformatted; verse refs mapped to KJV versification.",
    credit: "Tyndale House Cambridge / STEPBible.org; reformatted, refs mapped to KJV numbering",
  },
  tahot: {
    id: "tahot", name: "STEPBible TAHOT (Translators Amalgamated Hebrew OT)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Hebrew OT tagging, lemmas and glosses: TAHOT by Tyndale House Cambridge / STEPBible.org, CC BY 4.0 (STEPBible.github.io/STEPBible-Data). Reformatted; verse refs mapped to KJV versification.",
    credit: "Tyndale House Cambridge / STEPBible.org; reformatted, refs mapped to KJV numbering",
  },
  tbesg: {
    id: "tbesg", name: "STEPBible TBESG (Brief lexicon of Extended Strong's, Greek)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Greek lexicon: TBESG by Tyndale House Cambridge / STEPBible.org, CC BY 4.0; definitions for G1-G5624 based on Abbott-Smith (1922, public domain); for STEPBible's extended numbers (G6000 and up) the TBESG header says the definition is Abbott-Smith's where he has one, otherwise Middle Liddell (public domain) or written by STEPBible scholars. HTML markup stripped; the crosswalk (a Form of, a Spelling of, ...) is TBESG's own relation column.",
    credit: "Tyndale House Cambridge / STEPBible.org; Abbott-Smith definitions (PD), extended numbers: Abbott-Smith, Middle Liddell (PD) or STEPBible scholars; HTML stripped",
  },
  tvtms: {
    id: "tvtms", name: "STEPBible TVTMS (versification traditions)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Versification mapping derived from STEPBible TVTMS and the TAHOT/TAGNT reference columns, Tyndale House Cambridge / STEPBible.org, CC BY 4.0.",
    credit: "Tyndale House Cambridge / STEPBible.org; derived mapping table",
  },
  tegmc: {
    id: "tegmc", name: "STEPBible TEGMC (Greek morphology code expansions)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Greek morphology code expansions: TEGMC by Tyndale House Cambridge / STEPBible.org, CC BY 4.0 (STEPBible.github.io/STEPBible-Data). Reformatted; only the parsing phrase and features are kept.",
    credit: "Tyndale House Cambridge / STEPBible.org (TEGMC); reformatted",
  },
  tehmc: {
    id: "tehmc", name: "STEPBible TEHMC (Hebrew/Aramaic morphology code expansions)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Hebrew/Aramaic morphology code expansions: TEHMC by Tyndale House Cambridge / STEPBible.org, CC BY 4.0 (STEPBible.github.io/STEPBible-Data), based on OpenScriptures codes. Reformatted; only the parsing phrase and features are kept.",
    credit: "Tyndale House Cambridge / STEPBible.org (TEHMC); reformatted",
  },
  openbible: {
    id: "openbible", name: "OpenBible.info Bible Cross References", license: "CC BY 4.0",
    url: "https://www.openbible.info/labs/cross-references/",
    attribution: "Cross references from OpenBible.info (Creative Commons Attribution License, creativecommons.org/licenses/by/4.0/), compiled mainly from the public-domain Treasury of Scripture Knowledge with votes seeded from OpenBible's Topical Bible and Twitter Bible Search; votes are OpenBible.info users' votes. Repacked by this project; references checked against KJV numbering.",
    credit: "OpenBible.info (CC BY 4.0); repacked, KJV-numbered",
    version: "snapshot 2026-12-07 (the date in the data file's own header, \"#www.openbible.info CC-BY 2026-12-07\"; OpenBible does not version the download)",
    sha256: "c197915cdf9bed531d84ea602fce46ff7c1ac7cb01155b0ec701d26fb15636dc",
  },
  oshb_strongs: {
    id: "oshb_strongs", name: "Strong's Hebrew Dictionary (1890), Open Scriptures HebrewLexicon edition", license: "CC BY 4.0 (edition); Strong's text public domain",
    url: "https://github.com/openscriptures/HebrewLexicon",
    attribution: "Strong's Hebrew Dictionary (James Strong, 1890; public domain) as digitized and corrected by the Open Scriptures Hebrew Bible Project (HebrewLexicon, HebrewStrong.xml @ 21c9add), released under CC BY 4.0. XML markup converted to text; cross-reference numbers shown as H-ids.",
    credit: "Open Scriptures Hebrew Bible Project (HebrewLexicon), CC BY 4.0; Strong's 1890 text public domain; markup converted to text",
  },
  oshb_bdb: {
    id: "oshb_bdb", name: "Brown-Driver-Briggs Hebrew and English Lexicon (condensed outline), Open Scriptures HebrewLexicon edition", license: "CC BY 4.0 (edition); BDB text public domain",
    url: "https://github.com/openscriptures/HebrewLexicon",
    attribution: "Brown-Driver-Briggs Hebrew and English Lexicon (1906; public domain), condensed outline as transcribed by the Open Scriptures Hebrew Bible Project (HebrewLexicon: BrownDriverBriggs.xml, LexicalIndex.xml, AugIndex.xml @ 21c9add), released under CC BY 4.0. Markup converted to text; scripture citations given as OSIS ids. TWOT numbers in the index are not used.",
    credit: "Open Scriptures Hebrew Bible Project (HebrewLexicon), CC BY 4.0; BDB text public domain; markup converted to text",
  },
  tbesh_keys: {
    id: "tbesh_keys", name: "STEPBible TBESH (eStrong/dStrong key table only)", license: "CC BY 4.0",
    url: "https://github.com/STEPBible/STEPBible-Data",
    attribution: "Matching of STEPBible's disambiguated Strong's ids to the Open Scriptures BDB entries uses the eStrong-to-dStrong key columns of TBESH, Tyndale House Cambridge / STEPBible.org, CC BY 4.0. TBESH's definitions (Online Bible's Abridged BDB) are not used.",
    credit: "Tyndale House Cambridge / STEPBible.org (TBESH key columns only)",
  },
  naves: {
    id: "naves", name: "Nave's Topical Bible (Orville J. Nave, 1896)", license: "Public Domain (text); CC BY 4.0 (digitization)",
    url: "https://github.com/neuu-org/bible-topics-dataset",
    attribution: "Nave's Topical Bible (1896, public domain). CCEL ThML digitization, mirrored in the Bible Topics Dataset by NEUU (CC BY 4.0). Parsed by this project; references normalized to OSIS ids; CCEL tagging defects repaired.",
    credit: "Orville J. Nave (1896, PD); CCEL ThML digitization via NEUU bible-topics-dataset (CC BY 4.0)",
    version: "neuu-org/bible-topics-dataset @ eeb9b74",
  },
  sblgnt: {
    id: "sblgnt", name: "SBL Greek New Testament and its apparatus (SBLGNT)", license: "CC BY 4.0",
    url: "https://github.com/Faithlife/SBLGNT",
    attribution: "The SBL Greek New Testament (SBLGNT) and its apparatus, edited by Michael W. Holmes. Copyright 2010 Society of Biblical Literature and Logos Bible Software; licensed under CC BY 4.0 (Faithlife/SBLGNT @ 1c804c4). Apparatus lines verbatim (leading verse label and bullet dropped, no-break spaces as spaces); verses keyed to KJV numbering.",
    credit: "SBLGNT, (c) 2010 Society of Biblical Literature and Logos Bible Software, CC BY 4.0",
    version: "Faithlife/SBLGNT @ 1c804c4 (v1.2)",
  },
  westminster: {
    id: "westminster", name: "Westminster Standards: Confession of Faith (original 1647 text, not the 1788 American revision), Larger and Shorter Catechisms", license: "Public Domain (texts); Unlicense (transcription)",
    url: "https://github.com/NonlinearFruit/Creeds.json",
    attribution: "Westminster Confession of Faith and Larger and Shorter Catechisms (Westminster Assembly, 1646-1648; public domain), with proof texts, as transcribed in Creeds.json by NonlinearFruit (repository dedicated under the Unlicense; these three files are not among its copyrighted exceptions) @ 2ae21a4. The confession is the original 1647 text, not the 1788 American revision (e.g. 20.4 ends \"by the power of the Civil Magistrate\", 23.3 gives the magistrate \"power to call synods\", 31.2 begins \"As magistrates may lawfully call a synod\"); the transcription does not state which printing its proof texts follow. Served verbatim; proof references checked against KJV numbering.",
    credit: "Westminster Assembly (PD); transcription and proof references: NonlinearFruit/Creeds.json (Unlicense)",
    version: "NonlinearFruit/Creeds.json @ 2ae21a4",
  },
  thayer: {
    id: "thayer", name: "Thayer's Greek-English Lexicon of the New Testament (1889)", license: "Public Domain (text); CC0 1.0 (edition)",
    url: "https://github.com/EveryPromiseBible/Every-Promise-Thayers",
    attribution: "Joseph Henry Thayer, A Greek-English Lexicon of the New Testament (corrected edition, 1889; public domain), keyed to Strong's numbers, from the Every Promise edition (EveryPromiseBible/Every-Promise-Thayers @ a31ff38), dedicated to the public domain under CC0 1.0. The edition says it was decoded from a community digitization and may contain transcription artifacts. Served verbatim.",
    credit: "J. H. Thayer (1889, PD); Every Promise edition (CC0 1.0)",
    version: "EveryPromiseBible/Every-Promise-Thayers @ a31ff38",
  },
  easton: {
    id: "easton", name: "Easton's Bible Dictionary (M. G. Easton, 1897)", license: "Public Domain",
    url: "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Easton",
    attribution: "Easton's Bible Dictionary: M. G. Easton, Illustrated Bible Dictionary, Third Edition (Thomas Nelson, 1897; public domain; the illustrations are not included). Text from the CrossWire SWORD module Easton v2.0.1 (text source CCEL; the module declares \"Distribution License: Public Domain\"), TEI markup converted to plain text. The scripture index uses only the module's citations whose printed reference names the book and chapter its tag gives.",
    credit: "M. G. Easton (1897, PD); text via the CrossWire SWORD module Easton (Public Domain); markup converted to text",
    version: "CrossWire Easton 2.0.1",
    note: "A 1897 reference work: its statements are Easton's own and reflect the scholarship of his time; the server relays them verbatim and does not endorse them.",
  },
  isbe: {
    id: "isbe", name: "The International Standard Bible Encyclopedia (James Orr, ed., 1915)", license: "Public Domain",
    url: "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=ISBE",
    attribution: "The International Standard Bible Encyclopedia, James Orr, general editor (1915; public domain). Text from the CrossWire SWORD module ISBE v2.2 (2009-09-07; the module declares \"Distribution License: Public Domain\"), TEI markup converted to plain text; emphasis markup dropped. The scripture index uses only the module's citations whose printed reference names the book and chapter its tag gives.",
    credit: "J. Orr, ed. (1915, PD); text via the CrossWire SWORD module ISBE (Public Domain); markup converted to text",
    version: "CrossWire ISBE 2.2",
    note: "A 1915 encyclopedia by many contributors: each article's statements are its author's and reflect the scholarship of the time; the server relays them verbatim and does not endorse them.",
  },
  jfb: {
    id: "jfb", name: "Jamieson-Fausset-Brown, Commentary Critical and Explanatory on the Whole Bible (1871)", license: "Public Domain",
    url: "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=JFB",
    attribution: "Robert Jamieson, A. R. Fausset and David Brown, Commentary Critical and Explanatory on the Whole Bible (1871; public domain). Text from the CrossWire SWORD module JFB v3.0 (2021-02-15; text source CCEL; the module declares \"DistributionLicense=Public Domain\"), OSIS markup converted to plain text.",
    credit: "Jamieson, Fausset & Brown (1871, PD); text via the CrossWire SWORD module JFB (Public Domain); markup converted to text",
    version: "CrossWire JFB 3.0",
    note: "Commentary: each comment is its author's own view, quoted verbatim; the server neither endorses it nor adds interpretation.",
  },
  mhc: {
    id: "mhc", name: "Matthew Henry, Commentary on the Whole Bible (Complete, 1706-1721)", license: "Public Domain",
    url: "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHC",
    attribution: "Matthew Henry, An Exposition of the Old and New Testaments (Complete, not the Concise; 1706-1721; Romans to Revelation completed after Henry's death in 1714 by other ministers from his notes; public domain). Text from the CrossWire SWORD module MHC v2.2 (2022-08-29; text source CCEL; the module declares \"DistributionLicense=Public Domain\"), OSIS markup converted to plain text, footnotes kept in brackets. Henry comments by sections; each section is keyed to its first verse and runs to the verse before the next section. The module covers all 66 books, Song of Solomon included.",
    credit: "Matthew Henry (1706-1721, PD); text via the CrossWire SWORD module MHC (Public Domain); markup converted to text",
    version: "CrossWire MHC 2.2",
    note: "Commentary: each comment is its author's own view, quoted verbatim; the server neither endorses it nor adds interpretation.",
  },
  barnes: {
    id: "barnes", name: "Albert Barnes, Notes on the New Testament (1832-1851)", license: "Public Domain",
    url: "https://bible.helloao.org/",
    attribution: "Albert Barnes, Notes, Explanatory and Practical, on the New Testament (1832-1851; public domain). Text from the HelloAO Free Use Bible API (bible.helloao.org), which marks it public domain (Public Domain Mark 1.0); downloaded at build time (one pinned SHA-256 per chapter file in scripts/sources.lock), never fetched at run time. HelloAO's source for this work is the CrossWire SWORD module Barnes (public domain).",
    credit: "Albert Barnes (1832-1851, PD); text via HelloAO Free Use Bible API (from the CrossWire Barnes module)",
    version: "HelloAO barnes, data sha256 9a09ecdd1eef",
    note: "Commentary: each comment is its author's own view, quoted verbatim; the server neither endorses it nor adds interpretation.",
  },
  clarke: {
    id: "clarke", name: "Adam Clarke, Commentary on the Holy Bible (1810-1826)", license: "Public Domain",
    url: "https://bible.helloao.org/",
    attribution: "Adam Clarke, The Holy Bible ... with a Commentary and Critical Notes (1810-1826; public domain). Text from the HelloAO Free Use Bible API (bible.helloao.org), which marks it public domain (Public Domain Mark 1.0); downloaded at build time (one pinned SHA-256 per chapter file in scripts/sources.lock), never fetched at run time. HelloAO's source for this work is the CrossWire SWORD module Clarke (public domain); Clarke's book introductions are not in it.",
    credit: "Adam Clarke (1810-1826, PD); text via HelloAO Free Use Bible API (from the CrossWire Clarke module)",
    version: "HelloAO adam-clarke, data sha256 0280fb4d1280",
    note: "Commentary: each comment is its author's own view, quoted verbatim; the server neither endorses it nor adds interpretation.",
  },
  scofield: {
    id: "scofield", name: "Scofield Reference Bible notes, C. I. Scofield (1917 edition)", license: "Public Domain",
    url: "https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Scofield",
    attribution: "C. I. Scofield's own notes from The Scofield Reference Bible, 1917 edition (Oxford University Press; public domain). Text from the CrossWire SWORD module Scofield v2.1 (2023-01-18; text source Wikisource; the module declares \"DistributionLicense=Public Domain\"), OSIS markup converted to plain text. Only Scofield's notes are included; the KJV text they annotate is served by get_passage.",
    credit: "C. I. Scofield (1917, PD); text via the CrossWire SWORD module Scofield (Public Domain); markup converted to text",
    version: "CrossWire Scofield 2.1",
    note: "Commentary: each comment is its author's own view, quoted verbatim; the server neither endorses it nor adds interpretation.",
  },
};

export const TRANSLATIONS = ["kjv", "web", "bsb"] as const;
export type Translation = (typeof TRANSLATIONS)[number];

/**
 * One entry per source used, listed once per response. Continuation pages (a request with a cursor) omit url and note
 * to keep responses small; id, source, license and credit are always present.
 */
export function attribution(ids: Iterable<string>, full = true) {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const id of ids) if (!seen.has(id) && SOURCES[id]) { seen.add(id); out.push(SOURCES[id]); }
  return out.map((s) => ({ id: s.id, source: s.name, license: s.license, credit: s.credit, ...(s.version ? { version: s.version } : {}), ...(full ? { url: s.url, ...(s.sha256 ? { sha256: s.sha256 } : {}), ...(s.note ? { note: s.note } : {}) } : {}) }));
}

/** Well-known translations this server does not serve, so a request for one gets an explanation instead of a bare "unknown". */
export const UNAVAILABLE_TRANSLATIONS: Record<string, string> = {
  esv: "ESV", net: "NET", niv: "NIV", nasb: "NASB", nkjv: "NKJV", nlt: "NLT", csb: "CSB", hcsb: "HCSB", nrsv: "NRSV", rsv: "RSV", amp: "AMP", msg: "The Message", lsb: "LSB",
};
