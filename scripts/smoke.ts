// Smoke test over real HTTP against a running server (local Node, wrangler dev, or deployed Worker).
// Usage: npm run smoke [-- http://127.0.0.1:8787/mcp]
import { httpCaller } from "../test/helpers.ts";
import { CHECKS } from "../test/checks.ts";

const url = process.argv[2] ?? process.env.MCP_URL ?? "http://127.0.0.1:8787/mcp";
const call = httpCaller(url);
let fail = 0;
console.log("Smoke test against " + url + "\n");
for (const c of CHECKS) {
  const t0 = performance.now();
  try {
    const info = await c.run(call);
    console.log("PASS  " + c.name + "\n      " + info + "  (" + Math.round(performance.now() - t0) + " ms)");
  } catch (e) {
    fail++;
    console.log("FAIL  " + c.name + "\n      " + (e as Error).message);
  }
}
console.log("\n" + (CHECKS.length - fail) + "/" + CHECKS.length + " passed");
process.exit(fail ? 1 : 0);
