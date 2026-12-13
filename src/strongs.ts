// Strong's number normalization. Canonical form: "G4151", "H7307" (no zero padding).
// Extended (STEPBible disambiguated) form keeps a trailing letter: "H7307G", "G2424H".
export interface StrongsId { base: string; ext?: string; lang: "G" | "H"; num: number; }

export function parseStrongs(input: string): StrongsId | null {
  const m = String(input ?? "").trim().match(/^([GgHh])\s*0*(\d{1,5})([A-Za-z])?$/);
  if (!m) return null;
  const lang = m[1].toUpperCase() as "G" | "H";
  const num = Number(m[2]);
  if (!num) return null;
  const base = lang + num;
  return { base, ext: m[3] ? base + m[3].toUpperCase() : undefined, lang, num };
}

/** Normalize a raw tag from source data (e.g. "G0976", "{H7225G}", "H1254A") to {base, ext}. */
export function normTag(tag: string): { base: string; ext: string } | null {
  const m = tag.match(/([GH])0*(\d{1,5})([A-Za-z])?/);
  if (!m) return null;
  const base = m[1] + Number(m[2]);
  return { base, ext: base + (m[3] ? m[3].toUpperCase() : "") };
}
