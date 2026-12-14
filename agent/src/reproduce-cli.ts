// Tries to reproduce an already-saved report.
// Run with: npm run reproduce -- reports/<report name>.md

import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { reproduce } from "./reproduce.ts";
import { REPORTS_DIR } from "./reports.ts";

const arg = process.argv[2];
if (!arg) {
  console.log("Usage: npm run reproduce -- reports/<report name>.md");
  process.exit(1);
}
// Accept "reports/x.md", "x.md" or just "x".
const candidates = [resolve(arg), join(REPORTS_DIR, arg), join(REPORTS_DIR, `${arg}.md`)];
const reportPath = candidates.find((p) => p.endsWith(".md") && existsSync(p));
if (!reportPath) {
  console.log(`Report not found: ${arg}`);
  process.exit(1);
}

console.log(`\n🔁 Reproducing ${relative(process.cwd(), reportPath)}\n`);
try {
  const v = await reproduce(reportPath);
  console.log(`\nVerdict: ${v.verdict.toUpperCase()} — ${v.reason}`);
  console.log(`Screenshots: ${relative(process.cwd(), v.runDir)}/\n`);
} catch (err) {
  console.error(`\n❌ ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
}
