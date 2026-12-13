export {};
// Ad-hoc client: tsx scripts/call.ts <tool> '<json args>' [url]
const [tool, args = "{}", url = process.env.MCP_URL ?? "http://127.0.0.1:8787/mcp"] = process.argv.slice(2);
const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: tool === "list" ? "tools/list" : "tools/call", params: tool === "list" ? {} : { name: tool, arguments: JSON.parse(args) } }) });
const j = await res.json();
const t = j.result?.content?.[0]?.text;
console.log(t ? (j.result.isError ? "ERROR " : "") + t : JSON.stringify(j));
