// Cloudflare Worker entry point. Bindings: DB (D1), CLIENT_LIMITER (Workers Rate Limiting). Var: DAILY_REQUEST_CAP.
import { d1Db } from "./db.ts";
import { handleHttp } from "./mcp.ts";
import { checkLimits, type LimiterEnv } from "./limits.ts";

export interface Env extends LimiterEnv { DB: Parameters<typeof d1Db>[0] & NonNullable<LimiterEnv["DB"]>; }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    // CORS preflights carry no work and are not counted.
    if (req.method !== "OPTIONS") {
      const limited = await checkLimits(req, env);
      if (limited) return limited;
    }
    return handleHttp(req, d1Db(env.DB));
  },
};
