// Makes the app-format .json file for every saved report in agent/reports/
// that doesn't have one yet (for example, reports saved before this feature).
// Run with: npm run export-json   (add -- --force to remake all of them)

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { REPORTS_DIR, saveBugJson } from "./reports.ts";

const force = process.argv.includes("--force");
const reports = existsSync(REPORTS_DIR) ? readdirSync(REPORTS_DIR).filter((f) => f.endsWith(".md")).sort() : [];

let made = 0;
let alreadyHad = 0;
let failed = 0;

for (const file of reports) {
  const mdPath = join(REPORTS_DIR, file);
  if (!force && existsSync(mdPath.replace(/\.md$/, ".json"))) {
    alreadyHad++;
    continue;
  }
  try {
    saveBugJson(mdPath);
    console.log(`✅ ${file.replace(/\.md$/, ".json")}`);
    made++;
  } catch (err) {
    console.log(`⚠️  Skipped ${file}: ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

console.log(`\nMade ${made} JSON file(s). ${alreadyHad} already had one. ${failed} could not be read.`);
console.log(`Files are in ${REPORTS_DIR}`);
if (failed > 0) process.exitCode = 1;
