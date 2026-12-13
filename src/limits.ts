// Abuse and cost protection for the deployed Cloudflare Worker (v0.7.2).
// Two layers, both only active when the Worker's bindings are present:
//   1. Per-client limit: 120 requests / 60 s per client IP, via the Workers Rate Limiting binding (CLIENT_LIMITER).
//   2. Global daily cap: DAILY_REQUEST_CAP requests per UTC day (default 100,000), counted in one D1 row per day.
// The local Node and stdio servers never call this, and a Worker without the bindings lets every request through.

// Structural subset of the D1 binding (no Workers type dependency, like db.ts).
export interface CounterDb {
  prepare(sql: string): { bind(...v: unknown[]): { first<T>(): Promise<T | null> } };
}

export interface LimiterEnv {
  DB?: CounterDb;
  CLIENT_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
  DAILY_REQUEST_CAP?: string;
}

export const DEFAULT_DAILY_CAP = 100_000;
export const CLIENT_LIMIT = 120; // must match [[ratelimits]] simple.limit in wrangler.toml
export const CLIENT_PERIOD_S = 60; // must match [[ratelimits]] simple.period in wrangler.toml

// Once the daily cap is reached, this isolate remembers the UTC day and refuses further requests without touching D1.
let cappedDay: string | null = null;
/** Test hook. */
export function resetDailyCapCache() { cappedDay = null; }

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);
export function secondsToNextUtcDay(now: number): number {
  const next = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now) / 1000));
}

export function dailyCap(env: LimiterEnv): number {
  const n = Number(env.DAILY_REQUEST_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_CAP;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Retry-After",
};

function tooMany(limit: "per_client" | "daily", message: string, retryAfter: number, resetsAt: string, extra: Record<string, unknown>) {
  const body = { jsonrpc: "2.0", id: null, error: { code: -32029, message, data: { limit, retry_after_seconds: retryAfter, resets_at: resetsAt, ...extra } } };
  return new Response(JSON.stringify(body), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": String(retryAfter), "Cache-Control": "no-store", ...CORS } });
}

/**
 * Count one request for the UTC day and return the new count, or null if the day is already at the cap.
 * One statement: an upsert on the primary key that does not write once n has reached the cap (RETURNING is then empty).
 */
export async function countDaily(db: CounterDb, day: string, cap: number): Promise<number | null> {
  const row = await db.prepare(
    "INSERT INTO request_counts (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n",
  ).bind(day, cap).first<{ n: number }>();
  return row ? row.n : null;
}

/** Returns a 429 Response if a limit is hit, otherwise null. Bindings that are absent are skipped. */
export async function checkLimits(req: Request, env: LimiterEnv, now = Date.now()): Promise<Response | null> {
  if (env.CLIENT_LIMITER) {
    const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
    try {
      const { success } = await env.CLIENT_LIMITER.limit({ key: ip });
      if (!success) {
        const reset = new Date(now + CLIENT_PERIOD_S * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
        return tooMany("per_client",
          "Rate limit exceeded: more than " + CLIENT_LIMIT + " requests in " + CLIENT_PERIOD_S + " seconds from this client address. Retry after " + CLIENT_PERIOD_S + " seconds.",
          CLIENT_PERIOD_S, reset, { max_requests: CLIENT_LIMIT, period_seconds: CLIENT_PERIOD_S });
      }
    } catch (e) { console.error("rate limiter error (allowing request):", e); } // fail open: a limiter fault must not take the server down
  }

  if (env.DB) {
    const day = utcDay(now);
    const cap = dailyCap(env);
    const retry = secondsToNextUtcDay(now);
    const resetsAt = new Date(Date.parse(day + "T00:00:00Z") + 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const over = () => tooMany("daily",
      "Daily request cap reached: this server allows " + cap.toLocaleString("en-US") + " requests per UTC day. It resets at " + resetsAt + " (in " + retry + " seconds).",
      retry, resetsAt, { max_requests_per_day: cap });
    if (cappedDay === day) return over();
    try {
      const n = await countDaily(env.DB, day, cap);
      if (n === null) { cappedDay = day; return over(); }
    } catch (e) { console.error("daily counter error (allowing request):", e); } // fail open
  }
  return null;
}
