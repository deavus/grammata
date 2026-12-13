// Is the stdio connector process serving the current src/? (read-only; never kills or starts anything)
// Usage: npm run connector-check   -> one line per running src/stdio.ts process, and the verdict.
// A process started before the newest src/ edit is STALE: the client must restart the connector (a restart runs the launcher again, and a new process always loads current src).
import { execSync } from "node:child_process";
import { readdirSync, statSync, readFileSync, readlinkSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "src");
const newest = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((m, e) => Math.max(m, e.isDirectory() ? newest(resolve(d, e.name)) : statSync(resolve(d, e.name)).mtimeMs), 0);
const srcAt = newest(src);
const version = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;
const fmt = (ms: number) => new Date(ms).toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour12: false }) + " PT";
console.log("repo " + root + "  package.json version " + version + "; src/ last changed " + fmt(srcAt));

const rows = execSync("ps -eo pid=,ppid=,lstart=,args=", { encoding: "utf8" }).split("\n").filter((l) => /src\/stdio\.ts/.test(l) && !/connector-check/.test(l));
let stale = 0, fresh = 0;
for (const l of rows) {
  const m = l.trim().match(/^(\d+)\s+(\d+)\s+(\w{3} \w{3}\s+\d+ [\d:]+ \d{4})\s+(.*)$/);
  if (!m) continue;
  const pid = Number(m[1]);
  let cwd = ""; try { cwd = readlinkSync("/proc/" + pid + "/cwd"); } catch { /* not ours to read */ }
  if (cwd && cwd !== root) continue; // another checkout
  const started = Date.parse(m[3]);
  const isStale = started < srcAt;
  isStale ? stale++ : fresh++;
  console.log((isStale ? "STALE " : "OK    ") + "pid " + pid + " (parent " + m[2] + ") started " + fmt(started) + (isStale ? "  <- older than the last src edit; it serves the previous code" : ""));
}
if (!stale && !fresh) console.log("no stdio connector process is running (the client starts one on first use).");
else if (stale && !fresh) console.log("VERDICT: every running connector process is stale. Restart the connector now; the new process will run version " + version + ".");
else if (stale) console.log("VERDICT: " + fresh + " current and " + stale + " stale process(es). Stale ones belong to a client that has not restarted its connector yet.");
else console.log("VERDICT: all running connector processes loaded the current src.");
process.exit(stale && !fresh ? 1 : 0);
