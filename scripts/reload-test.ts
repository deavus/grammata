
// Verifies a running process picks up a rebuilt database: copy the DB, open it, replace the file, query again.
import { copyFileSync, renameSync, rmSync } from "node:fs";
import Database from "better-sqlite3";
import { sqliteDb } from "../src/local-db.ts";
const tmp = "/tmp/reload-test.db", other = "/tmp/reload-test-new.db";
copyFileSync("data/bible.db", tmp);
const db = sqliteDb(tmp);
const before = (await db.all<{ n: number }>("SELECT count(*) AS n FROM topics"))[0].n;
copyFileSync("data/bible.db", other);
const w = new Database(other); w.exec("DELETE FROM topics WHERE id > 100"); w.close();
renameSync(other, tmp); // replaced file (new inode), like a rebuild
const after = (await db.all<{ n: number }>("SELECT count(*) AS n FROM topics"))[0].n;
rmSync(tmp);
console.log(before === 5321 && after === 100 ? "PASS reload: " + before + " -> " + after : "FAIL reload: " + before + " -> " + after);
process.exit(before === 5321 && after === 100 ? 0 : 1);
