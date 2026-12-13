// Local SQLite adapter (better-sqlite3) implementing the same Db interface as D1.
// The database file is re-opened automatically when it is replaced (npm run build-db deletes and recreates it), so a long-running
// stdio/HTTP process serves rebuilt data without a restart. Code changes still need a restart.
import Database from "better-sqlite3";
import { statSync } from "node:fs";
import type { Db } from "./db.ts";

export function sqliteDb(path = process.env.DB_PATH ?? "data/bible.db"): Db {
  let db = new Database(path, { readonly: true, fileMustExist: true });
  let stamp = fileStamp(path);
  let cache = new Map<string, Database.Statement>();
  function fileStamp(p: string) { const s = statSync(p); return s.ino + ":" + s.size + ":" + s.mtimeMs; }
  function refresh() {
    let now: string;
    try { now = fileStamp(path); } catch { return; } // file briefly missing during a rebuild: keep serving the open handle
    if (now === stamp) return;
    try { const next = new Database(path, { readonly: true, fileMustExist: true }); db.close(); db = next; cache = new Map(); stamp = now; } catch { /* partially written: retry on the next call */ }
  }
  return {
    async all<T>(sql: string, params: unknown[] = []) {
      refresh();
      let st = cache.get(sql);
      if (!st) { st = db.prepare(sql); cache.set(sql, st); }
      return st.all(...params) as T[];
    },
  };
}
