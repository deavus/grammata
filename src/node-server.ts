// Local Node server: same handler as the Worker, backed by data/bible.db.
// Usage: npm start  (PORT=8787 by default; HOST=127.0.0.1)
import { createServer } from "node:http";
import { sqliteDb } from "./local-db.ts";
import { handleHttp } from "./mcp.ts";

const db = sqliteDb();
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";

createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request("http://" + (req.headers.host ?? host) + req.url, {
      method: req.method, headers: req.headers as Record<string, string>,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    const response = await handleHttp(request, db);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Internal server error: " + String((e as Error)?.message ?? e) }));
  }
}).listen(port, host, () => console.log("grammata listening on http://" + host + ":" + port + "/mcp"));
