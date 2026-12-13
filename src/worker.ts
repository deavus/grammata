// Cloudflare Worker entry point. Binding: DB (D1).
import { d1Db } from "./db.ts";
import { handleHttp } from "./mcp.ts";

export interface Env { DB: Parameters<typeof d1Db>[0]; }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return handleHttp(req, d1Db(env.DB));
  },
};
