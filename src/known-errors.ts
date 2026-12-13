// Known source errors: defects in an upstream source that this server serves exactly as printed and flags wherever the affected data
// appears in a response. The single human-readable list is KNOWN-SOURCE-ERRORS.md; test/server.test.ts fails if an id below is missing
// from it, so the two cannot drift apart. To add one: append an entry here, add its row to the doc, and rebuild nothing (no data changes).
//
// A response that contains an affected item carries  source_flags: [{ id, kind, where, ref?, note, see }]  and the affected item
// (an outline line, a topic match, a tagged verse) carries  flags: [id]  pointing at it.
export interface KnownError {
  id: string;
  /** "probable_source_error": the source is probably wrong and we say what it probably meant; "reference_outside_scripture": the cited verse does not exist; "source_data_defect": a structural defect in the tagging */
  kind: "probable_source_error" | "reference_outside_scripture" | "source_data_defect";
  source: "naves" | "tahot" | "tagnt" | "tbesg";
  /** Nave's: heading name and the OSIS reference exactly as stored. Tagged text: the English-numbering verse id. */
  topic?: string;
  ref?: string;
  verse?: string;
  /** TBESG definitions: the base Strong's id whose definition text carries the error. */
  strongs?: string;
  where: string;
  note: string;
}

export const KNOWN_ERRORS: KnownError[] = [
  {
    id: "naves-holy-spirit-sin-against-luke-2-10", kind: "probable_source_error", source: "naves",
    topic: "HOLY SPIRIT", ref: "Luke.2.10", where: "HOLY SPIRIT > SIN AGAINST",
    note: "Nave's prints \"Lu 2:10; 12:10\" here (confirmed in the CCEL source; an independent digitization agrees). Probable source error for Luke 12:10 alone; not verified against a page scan. Served as printed, not changed.",
  },
  {
    id: "naves-miracles-design-of-exod-3-29", kind: "reference_outside_scripture", source: "naves",
    topic: "MIRACLES", ref: "Exod.3.29", where: "MIRACLES > DESIGN OF",
    note: "Nave's prints \"Ex 3:19,29\"; Exodus 3 has 22 verses. The reference is stored as printed and matches no verse.",
  },
  {
    id: "naves-miracles-mark-18-42", kind: "reference_outside_scripture", source: "naves",
    topic: "MIRACLES", ref: "Mark.18.42", where: "MIRACLES",
    note: "Nave's prints \"Mr 18:42, 43\"; Mark has 16 chapters. Stored as printed; matches no verse.",
  },
  {
    id: "naves-miracles-mark-18-43", kind: "reference_outside_scripture", source: "naves",
    topic: "MIRACLES", ref: "Mark.18.43", where: "MIRACLES",
    note: "Nave's prints \"Mr 18:42, 43\"; Mark has 16 chapters. Stored as printed; matches no verse.",
  },
  {
    id: "naves-music-1-chr-22-27", kind: "reference_outside_scripture", source: "naves",
    topic: "MUSIC", ref: "1Chr.22.27", where: "MUSIC",
    note: "Nave's prints \"1Ch 22:27, 30\"; 1 Chronicles 22 has 19 verses. Stored as printed; matches no verse.",
  },
  {
    id: "naves-music-1-chr-22-30", kind: "reference_outside_scripture", source: "naves",
    topic: "MUSIC", ref: "1Chr.22.30", where: "MUSIC",
    note: "Nave's prints \"1Ch 22:27, 30\"; 1 Chronicles 22 has 19 verses. Stored as printed; matches no verse.",
  },
  {
    id: "tahot-1-chr-27-12-misaligned-morph", kind: "source_data_defect", source: "tahot", verse: "1Chr.27.12",
    where: "1 Chronicles 27:12 (merged Ketiv/Qere word)",
    note: "STEPBible's Strong's segments and morphology segments for one merged Ketiv/Qere word do not pair one-to-one; the word is served with the raw morph string and no per-part pairing.",
  },
  {
    id: "tahot-neh-2-13-misaligned-morph", kind: "source_data_defect", source: "tahot", verse: "Neh.2.13",
    where: "Nehemiah 2:13 (merged Ketiv/Qere word)",
    note: "STEPBible's Strong's segments and morphology segments for one merged Ketiv/Qere word do not pair one-to-one; the word is served with the raw morph string and no per-part pairing.",
  },
  {
    id: "tagnt-titus-3-15-kreton-mistagged", kind: "probable_source_error", source: "tagnt", verse: "Titus.3.15",
    where: "Titus 3:15, TR subscription (colophon), last word Krētōn",
    note: "In STEPBible's TAGNT the last word of the Titus subscription, Krētōn (word 31), is tagged G3109 (Macedonia, N-GSF-L, gloss \"of Macedonia.\"), while the same word earlier in the subscription (word 22) is tagged G2912 (Krēs, Cretan). Served exactly as tagged, so this word is also counted under G3109 in strongs_occurrences. The tagging is STEPBible's and is not changed.",
  },
  {
    id: "tbesg-g4309-rom-8-26", kind: "probable_source_error", source: "tbesg", strongs: "G4309",
    where: "strongs_lookup G4309 (προορίζω), definition: \"with dupl. accusative, Rom.8:26\"",
    note: "The Abbott-Smith definition (as edited in STEPBible's TBESG) cites Rom 8:26 for the double-accusative construction, but προορίζω does not occur in Rom 8:26; its Romans occurrences are 8:29 and 8:30 (TAGNT), and Thayer cites Rom 8:29 for the same construction (\"τινα, with a predicate acc\"). Probably Rom 8:29. Not verified against a page scan of Abbott-Smith (1922). Served as printed, not changed.",
  },
];

export const KNOWN_ERRORS_DOC = "KNOWN-SOURCE-ERRORS.md";

/** The flag object a response carries for one known error. */
export function flagOf(k: KnownError) {
  return { id: k.id, kind: k.kind, source: k.source, where: k.where, ...(k.ref ? { ref: k.ref } : {}), ...(k.verse ? { verse: k.verse } : {}), ...(k.strongs ? { strongs: k.strongs } : {}), note: k.note, see: KNOWN_ERRORS_DOC + "#" + k.id };
}

/** Known errors that attach to a Nave's reference list (heading name as served, OSIS refs as stored). */
export function navesFlags(topic: string, refs: string[] | undefined): KnownError[] {
  if (!refs?.length) return [];
  return KNOWN_ERRORS.filter((k) => k.source === "naves" && k.topic === topic && refs.includes(k.ref!));
}

/** Known errors that attach to tagged-text verses (English-numbering OSIS ids). */
export function verseFlags(source: "tahot" | "tagnt", osisIds: string[]): KnownError[] {
  const s = new Set(osisIds);
  return KNOWN_ERRORS.filter((k) => k.source === source && k.verse && s.has(k.verse));
}

/** Known errors in a Strong's definition (TBESG), by base id. */
export function strongsFlags(baseId: string): KnownError[] {
  return KNOWN_ERRORS.filter((k) => k.source === "tbesg" && k.strongs === baseId);
}
