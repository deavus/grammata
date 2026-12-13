export {};
// In-process client (no server needed): tsx scripts/local-call.ts <tool> '<json args>'
import { sqliteDb } from "../src/local-db.ts";
import { handleRpc } from "../src/mcp.ts";
const [tool, args = "{}"] = process.argv.slice(2);
const j: any = await handleRpc(sqliteDb(), { jsonrpc: "2.0", id: 1, method: tool === "list" ? "tools/list" : "tools/call", params: tool === "list" ? {} : { name: tool, arguments: JSON.parse(args) } } as any);
const t = j.result?.content?.[0]?.text;
console.log(t ? (j.result.isError ? "ERROR " : "") + t : JSON.stringify(j));
