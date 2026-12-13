// Unit tests for the abuse / cost limits (v0.7.2).
import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { checkLimits, resetDailyCapCache, secondsToNextUtcDay, utcDay, dailyCap, type CounterDb } from "../src/limits.ts";
import worker from "../src/worker.ts";

const MIGRATION = readFileSync(new URL("../migrations/0001_request_counts.sql", import.meta.url), "utf8");

/** Fake D1 over better-sqlite3 that counts statements. */
function fakeD1() {
  const db = new Database(":memory:");
  db.exec(MIGRATION);
  const stats = { statements: 0 };
  const d1: CounterDb & { raw: Database.Database } = {
    raw: db,
    prepare(sql: string) {
      return { bind(...v: unknown[]) { return { async first<T>() { stats.statements++; return (db.prepare(sql).get(Object.fromEntries(v.map((x, i) => [String(i + 1), x]))) as T) ?? null; } }; } }; // better-sqlite3 binds ?1/?2 by name
    },
  };
  return { d1, stats, n: (day: string) => (db.prepare("SELECT n FROM request_counts WHERE day = ?").get(day) as { n: number } | undefined)?.n };
}

function fakeLimiter(limit: number) {
  const counts = new Map<string, number>();
  return { calls: 0, keys: [] as string[], async limit({ key }: { key: string }) { this.calls++; this.keys.push(key); const c = (counts.get(key) ?? 0) + 1; counts.set(key, c); return { success: c <= limit }; } };
}

const req = (ip?: string, method = "POST") => new Request("https://grammata.example/mcp", { method, headers: ip ? { "CF-Connecting-IP": ip } : {} });
const T = Date.UTC(2026, 11, 13, 23, 0, 0); // 2026-12-13 23:00 UTC

test("limits: no bindings means no limiting (local Node / stdio / unconfigured Worker)", async () => {
  for (let i = 0; i < 500; i++) assert.equal(await checkLimits(req("1.2.3.4"), {}, T), null);
});

test("limits: per-client limit allows 120 per IP, the 121st gets 429 with Retry-After and a JSON-RPC error", async () => {
  const limiter = fakeLimiter(120);
  const env = { CLIENT_LIMITER: limiter };
  for (let i = 0; i < 120; i++) assert.equal(await checkLimits(req("10.0.0.1"), env, T), null);
  const r = await checkLimits(req("10.0.0.1"), env, T);
  assert.ok(r);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Retry-After"), "60");
  const body = await r.json() as any;
  assert.equal(body.jsonrpc, "2.0");
  assert.equal(body.id, null);
  assert.equal(body.error.data.limit, "per_client");
  assert.match(body.error.message, /120 requests in 60 seconds/);
  assert.equal(body.error.data.resets_at, "2026-12-13T23:01:00Z");
  // another IP has its own allowance; the key is the CF-Connecting-IP
  assert.equal(await checkLimits(req("10.0.0.2"), env, T), null);
  assert.equal(limiter.keys[0], "10.0.0.1");
  await checkLimits(req(), env, T);
  assert.equal(limiter.keys.at(-1), "unknown");
});

test("limits: a per-client rejection does not touch D1", async () => {
  const { d1, stats } = fakeD1();
  const env = { CLIENT_LIMITER: fakeLimiter(1), DB: d1, DAILY_REQUEST_CAP: "100" };
  resetDailyCapCache();
  assert.equal(await checkLimits(req("a"), env, T), null);
  const before = stats.statements;
  const r = await checkLimits(req("a"), env, T);
  assert.equal(r?.status, 429);
  assert.equal(stats.statements, before);
});

test("limits: daily cap counts per UTC day, refuses past the cap without writing, resets the next day", async () => {
  const { d1, n } = fakeD1();
  const env = { DB: d1, DAILY_REQUEST_CAP: "3" };
  resetDailyCapCache();
  for (let i = 1; i <= 3; i++) { assert.equal(await checkLimits(req("a"), env, T), null); assert.equal(n("2026-12-13"), i); }
  const r = await checkLimits(req("a"), env, T);
  assert.ok(r);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Retry-After"), "3600");
  const body = await r.json() as any;
  assert.equal(body.error.data.limit, "daily");
  assert.equal(body.error.data.resets_at, "2026-12-14T00:00:00Z");
  assert.equal(body.error.data.retry_after_seconds, 3600);
  assert.match(body.error.message, /Daily request cap reached/);
  assert.equal(n("2026-12-13"), 3); // refused request did not increment
  // next UTC day: new row, allowed again
  assert.equal(await checkLimits(req("a"), env, T + 3_600_000), null);
  assert.equal(n("2026-12-14"), 1);
});

test("limits: once capped, the isolate stops querying D1 until the next UTC day", async () => {
  const { d1, stats } = fakeD1();
  const env = { DB: d1, DAILY_REQUEST_CAP: "1" };
  resetDailyCapCache();
  assert.equal(await checkLimits(req("a"), env, T), null);
  assert.equal((await checkLimits(req("a"), env, T))?.status, 429);
  const after = stats.statements;
  for (let i = 0; i < 10; i++) assert.equal((await checkLimits(req("a"), env, T))?.status, 429);
  assert.equal(stats.statements, after);
  assert.equal(await checkLimits(req("a"), env, T + 3_600_000), null);
});

test("limits: a failing counter or limiter fails open", async () => {
  resetDailyCapCache();
  const broken: CounterDb = { prepare() { return { bind() { return { async first(): Promise<never> { throw new Error("no such table"); } }; } }; } };
  const orig = console.error; console.error = () => {};
  try {
    assert.equal(await checkLimits(req("a"), { DB: broken }, T), null);
    assert.equal(await checkLimits(req("a"), { CLIENT_LIMITER: { async limit() { throw new Error("x"); } } }, T), null);
  } finally { console.error = orig; }
});

test("limits: helpers", () => {
  assert.equal(utcDay(T), "2026-12-13");
  assert.equal(secondsToNextUtcDay(T), 3600);
  assert.equal(secondsToNextUtcDay(Date.UTC(2026, 11, 13, 23, 59, 59, 500)), 1);
  assert.equal(dailyCap({}), 100_000);
  assert.equal(dailyCap({ DAILY_REQUEST_CAP: "250" }), 250);
  assert.equal(dailyCap({ DAILY_REQUEST_CAP: "abc" }), 100_000);
});

test("limits: Worker entry returns 429 before handling, and lets OPTIONS through uncounted", async () => {
  resetDailyCapCache();
  const { d1, n } = fakeD1();
  const env = { DB: d1 as any, CLIENT_LIMITER: fakeLimiter(120), DAILY_REQUEST_CAP: "1" };
  const post = () => new Request("https://grammata.example/mcp", { method: "POST", headers: { "content-type": "application/json", "CF-Connecting-IP": "9.9.9.9" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) });
  const ok = await worker.fetch(post(), env as any);
  assert.equal(ok.status, 200);
  assert.equal(n(utcDay(Date.now())), 1);
  const limited = await worker.fetch(post(), env as any);
  assert.equal(limited.status, 429);
  const pre = await worker.fetch(new Request("https://grammata.example/mcp", { method: "OPTIONS" }), env as any);
  assert.equal(pre.status, 204);
  assert.equal(n(utcDay(Date.now())), 1);
});
