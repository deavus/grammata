// Minimal XML reader for the Open Scriptures lexicon files (well-formed, no DTD, no CDATA, default namespace only).
// Build-time only; keeps the project at zero extra dependencies.
export interface XNode { tag: string; attrs: Record<string, string>; kids: (XNode | string)[]; }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s: string) => s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));

export function parseXml(src: string): XNode {
  const root: XNode = { tag: "#root", attrs: {}, kids: [] };
  const stack: XNode[] = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { stack[stack.length - 1].kids.push(unescape(m[5])); continue; }
    if (!m[2]) continue; // comment / processing instruction
    if (m[1]) {
      const n = stack.pop()!;
      if (n.tag !== m[2]) throw new Error("XML: </" + m[2] + "> closes <" + n.tag + ">");
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unescape(a[2] ?? a[3] ?? "");
    const node: XNode = { tag: m[2], attrs, kids: [] };
    stack[stack.length - 1].kids.push(node);
    if (!m[4]) stack.push(node);
  }
  if (stack.length !== 1) throw new Error("XML: unclosed <" + stack[stack.length - 1].tag + ">");
  return root;
}
export const elems = (n: XNode, tag?: string): XNode[] => n.kids.filter((k): k is XNode => typeof k !== "string" && (!tag || k.tag === tag));
export const find = (n: XNode, tag: string): XNode | undefined => elems(n, tag)[0];
export function* walk(n: XNode): Generator<XNode> { for (const k of n.kids) if (typeof k !== "string") { yield k; yield* walk(k); } }
/** Concatenated text of a node; `inline` may replace an element's rendering (return undefined to recurse normally). */
export function textOf(n: XNode | string, inline?: (e: XNode) => string | undefined): string {
  if (typeof n === "string") return n;
  const o = inline?.(n);
  if (o !== undefined) return o;
  return n.kids.map((k) => textOf(k, inline)).join("");
}
export const squash = (s: string) => s.replace(/\s+/g, " ").replace(/ ([,.;:)\]])/g, "$1").replace(/([(\[]) /g, "$1").trim();
