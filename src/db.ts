// Minimal async DB interface. Same SQL runs on Cloudflare D1 and on local SQLite (better-sqlite3).
export interface Db {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

// Structural subset of the D1 binding, so this file has no Workers type dependency.
interface D1Like {
  prepare(sql: string): { bind(...v: unknown[]): { all<T>(): Promise<{ results: T[] }> } };
}

export function d1Db(d1: D1Like): Db {
  return {
    async all<T>(sql: string, params: unknown[] = []) {
      const r = await d1.prepare(sql).bind(...params).all<T>();
      return r.results;
    },
  };
}
