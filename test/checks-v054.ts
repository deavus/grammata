// v0.5.4 acceptance checks (the test user's report of misparsed Nave's references). Shared by the in-process tests and the HTTP smoke script.
// The whole-dataset round-trip check lives in test/server.test.ts (it reads data/bible.db directly).
import { tool, type Caller } from "./helpers.ts";
import type { Check } from "./checks.ts";
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }

type Entry = { label?: string; refs?: string[]; sub?: Entry[] };
function findLabel(entries: Entry[], label: string): Entry | null {
  for (const e of entries) {
    if (e.label === label) return e;
    const f = e.sub ? findLabel(e.sub, label) : null;
    if (f) return f;
  }
  return null;
}
async function topicEntries(call: Caller, topic: string): Promise<Entry[]> {
  const out: Entry[] = [];
  let cursor: string | undefined;
  do {
    const { data } = await tool(call, "topic_lookup", { topic, limit: 100, ...(cursor ? { cursor } : {}) });
    out.push(...data.entries); cursor = data.next_cursor;
  } while (cursor);
  return out;
}
async function verseTopics(call: Caller, verse: string): Promise<string[]> {
  const out: string[] = []; let cursor: string | undefined;
  do {
    const { data } = await tool(call, "topic_lookup", { verse, limit: 100, ...(cursor ? { cursor } : {}) });
    out.push(...data.topics.map((t: any) => t.topic)); cursor = data.next_cursor;
  } while (cursor);
  return out;
}

export const CHECKS_V054: Check[] = [
  { name: "Z1 Nave's AFFLICTIONS AND ADVERSITIES: 'Comparatively light' has Acts 20:24 (not Acts 24) and 'Impenitence is a cause of' has Rev 2:22 (not Rev 22)", run: async (call) => {
    const entries = await topicEntries(call, "AFFLICTIONS AND ADVERSITIES");
    const a = findLabel(entries, "Comparatively light");
    assert(a, "Comparatively light not found");
    assert(JSON.stringify(a.refs) === JSON.stringify(["Acts.20.23", "Acts.20.24", "Rom.8.18", "2Cor.4.17"]), "Comparatively light: " + JSON.stringify(a.refs));
    const b = findLabel(entries, "Impenitence is a cause of");
    assert(b, "Impenitence is a cause of not found");
    assert(b.refs!.includes("Rev.2.22") && !b.refs!.includes("Rev.22"), "Impenitence: " + JSON.stringify(b.refs));
    return "Comparatively light " + a.refs!.join(" ") + " | Impenitence " + b.refs!.slice(-2).join(" ");
  } },
  { name: "Z2 topic_lookup {verse: Acts 24:5} does not return AFFLICTIONS AND ADVERSITIES; Acts 20:24 and Rev 2:22 do", run: async (call) => {
    const a = await verseTopics(call, "Acts 24:5");
    assert(a.length > 0 && !a.includes("AFFLICTIONS AND ADVERSITIES"), "Acts 24:5 topics: " + a.join(", "));
    const b = await verseTopics(call, "Acts 20:24");
    assert(b.includes("AFFLICTIONS AND ADVERSITIES"), "Acts 20:24 topics: " + b.join(", "));
    const c = await verseTopics(call, "Rev 2:22");
    assert(c.includes("AFFLICTIONS AND ADVERSITIES"), "Rev 2:22 topics: " + c.join(", "));
    return "Acts 24:5 -> " + a.length + " topics, none AFFLICTIONS AND ADVERSITIES";
  } },
  { name: "Z3 PAUL 'His examination before Herod Agrippa II': untagged 'Ac 25:13-27; 26' is Acts 25:13-27 and Acts 26", run: async (call) => {
    const a = findLabel(await topicEntries(call, "PAUL"), "His examination before Herod Agrippa II");
    assert(a, "PAUL line not found");
    assert(JSON.stringify(a.refs) === JSON.stringify(["Acts.25.13-27", "Acts.26"]), "PAUL: " + JSON.stringify(a.refs));
    return a.refs!.join(" ");
  } },
];
