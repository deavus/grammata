// v0.5.3 acceptance checks (the test user's report of missing TR words). Shared by the in-process tests and the HTTP smoke script.
import { tool, type Caller } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

type W = { word: string; strongs: string; edition?: string; subscription?: boolean };
const show = (ws: W[]) => ws.map((w) => (w.edition ? "[" + w.edition + "]" : "") + w.word).join(" ");

export const CHECKS_V053: Check[] = [
  { name: "Y1 Acts 2:47 has the TR reading tē ekklēsia; Acts 9:31 has the TR plural forms; NA words keep their NA mark", run: async (call) => {
    const { data: a } = await tool(call, "tagged_text", { reference: "Acts 2:47" });
    const wa: W[] = a.verses[0].words;
    const ek = wa.find((w) => w.strongs === "G1577");
    assert(ek && ek.edition === "TR" && /^ἐκκλησ/.test(ek.word.normalize("NFC")), "Acts 2:47 TR ekklesia: " + show(wa));
    const epi = wa.find((w) => w.strongs === "G1909");
    assert(epi && epi.edition === "NA", "NA-only epi keeps NA: " + show(wa));
    const to = wa.find((w) => w.word === "τὸ");
    assert(to && to.edition === "NA", "to (NA reading, TR differs) marked NA: " + show(wa));
    const te = wa.find((w) => w.edition === "TR" && w.strongs === "G3588" && wa.indexOf(w) > wa.indexOf(epi!));
    assert(te, "TR tē: " + show(wa));
    const { data: g } = await tool(call, "get_passage", { reference: "Acts 2:47", original: "text" });
    assert(/\{TR: ἐκκλησ/.test(g.verses[0].original.normalize("NFC")), "get_passage original: " + g.verses[0].original);

    const { data: b } = await tool(call, "tagged_text", { reference: "Acts 9:31" });
    const wb: W[] = b.verses[0].words;
    for (const s of ["ἐκκλησίαι", "εἶχον", "οἰκοδομούμεναι", "πορευόμεναι", "ἐπληθύνοντο"]) {
      const w = wb.find((x) => x.word.normalize("NFC").replace(/[.¶]/g, "") === s);
      assert(w && w.edition === "TR", "Acts 9:31 TR " + s + ": " + show(wb));
    }
    const sing = wb.find((w) => w.word.normalize("NFC") === "ἐκκλησία");
    assert(sing && sing.edition === "NA", "Acts 9:31 NA singular stays NA: " + show(wb));
    return "Acts 2:47 " + show(wa.slice(-5)) + " | Acts 9:31 TR plurals present";
  } },
  { name: "Y2 G1577 TR occurrences in Acts include 2:47 and 9:31", run: async (call) => {
    const ids: string[] = []; let cursor: string | undefined;
    let total = 0;
    do {
      const { data } = await tool(call, "strongs_occurrences", { id: "G1577", books: ["Acts"], edition: "tr", limit: 200, translation: "none", ...(cursor ? { cursor } : {}) });
      ids.push(...data.occurrences.map((o: any) => o.id)); total = data.total_verses; cursor = data.next_cursor;
    } while (cursor);
    assert(ids.includes("Acts.2.47") && ids.includes("Acts.9.31") && ids.length === total, ids.slice(0, 5).join(",") + " of " + total);
    return total + " Acts verses, first " + ids[0];
  } },
];
