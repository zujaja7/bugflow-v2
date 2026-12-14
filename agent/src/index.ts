// BugFlow Agent — part 1.
// You type a rough bug note; it asks up to 3 follow-up questions if needed,
// then writes a proper bug report and saves it to agent/reports/.

import { createInterface } from "node:readline";
import { relative } from "node:path";
import { askClaude, extractJson } from "./claude.ts";
import { questionsPrompt, reportPrompt } from "./prompts.ts";
import { loadPastReports, saveBugJson, saveReport, toMarkdown } from "./reports.ts";
import { reproduce } from "./reproduce.ts";
import { SEVERITIES, type BugReport, type Clarification, type Severity } from "./types.ts";

const MAX_QUESTIONS = 3;
const skipRepro = process.argv.includes("--no-repro");

// Reads your typed answers one line at a time.
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const typedLines = terminal[Symbol.asyncIterator]();

async function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const next = await typedLines.next();
  return next.done ? "" : String(next.value).trim();
}

async function main(): Promise<void> {
  console.log("\n🐞 BugFlow Agent\n");

  // Step 1: get the rough note — either from the command line or by asking for it.
  const note = process.argv.slice(2).filter((a) => a !== "--no-repro").join(" ").trim() ||(await ask("Describe the bug (rough notes are fine):\n> "));
  if (!note) {
    console.log("No bug note given — nothing to do.");
    return;
  }

  // Step 2: ask Claude which key facts are missing, then ask you (max 3 questions).
  console.log("\nChecking whether any key facts are missing…");
  const { questions = [] } = extractJson<{ questions?: string[] }>(await askClaude(questionsPrompt(note)));

  const clarifications: Clarification[] = [];
  const toAsk = questions.filter((q) => typeof q === "string" && q.trim()).slice(0, MAX_QUESTIONS);
  if (toAsk.length > 0) {
    console.log(`\nA few quick questions (press Enter to skip any):\n`);
    for (const [i, question] of toAsk.entries()) {
      const answer = await ask(`${i + 1}. ${question}\n   > `);
      clarifications.push({ question, answer: answer || "(skipped)" });
    }
  } else {
    console.log("Your note has enough detail — no questions needed.");
  }

  // Step 3: ask Claude to write the full report, comparing against earlier reports.
  const pastReports = loadPastReports();
  console.log(`\nWriting the bug report (checking ${pastReports.length} earlier report(s) for duplicates)…`);
  const report = normalise(extractJson<Partial<BugReport>>(await askClaude(reportPrompt(note, clarifications, pastReports))));

  // Step 4: turn it into Markdown, save it, and show it.
  const createdAt = new Date();
  const markdown = toMarkdown(report, note, clarifications, createdAt);
  const path = saveReport(markdown, report.title, createdAt);
  const jsonPath = saveBugJson(path); // same report in the app's format, for its Import button

  console.log("\n" + "─".repeat(60) + "\n");
  console.log(markdown);
  console.log("─".repeat(60));
  console.log(`\n✅ Saved to ${relative(process.cwd(), path) || path}`);
  console.log(`   App import file: ${relative(process.cwd(), jsonPath) || jsonPath}\n`);

  // Step 5 (part 2): try to reproduce the bug in a real browser.
  if (skipRepro) return;
  console.log("🔁 Trying to reproduce it in the local app…");
  try {
    const v = await reproduce(path);
    console.log(`\nVerdict: ${v.verdict.toUpperCase()} — ${v.reason}`);
    console.log(`Added to the report. Screenshots: ${relative(process.cwd(), v.runDir)}/\n`);
  } catch (err) {
    // The report is already saved, so a browser problem shouldn't lose anything.
    console.log(`\n⚠️  Couldn't try to reproduce: ${err instanceof Error ? err.message : String(err)}`);
    console.log(`   Try again later with: npm run reproduce -- ${relative(process.cwd(), path)}\n`);
  }
}

/** Fills in safe defaults in case Claude leaves a field out or uses an unexpected severity. */
function normalise(raw: Partial<BugReport>): BugReport {
  const severity: Severity = SEVERITIES.includes(raw.severity as Severity) ? (raw.severity as Severity) : "Medium";
  return {
    title: raw.title?.trim() || "Untitled bug",
    // Remove any "1." Claude put on a step itself — the Markdown adds the numbers.
    steps: Array.isArray(raw.steps) && raw.steps.length
      ? raw.steps.map((step) => String(step).replace(/^\s*\d+[.)]\s*/, ""))
      : ["Not provided"],
    expected: raw.expected?.trim() || "Not provided",
    actual: raw.actual?.trim() || "Not provided",
    environment: raw.environment?.trim() || "Not provided",
    severity,
    severityReason:
      severity === raw.severity
        ? raw.severityReason?.trim() || ""
        : `Defaulted to Medium (Claude returned "${raw.severity}"). Please review.`,
    duplicates: Array.isArray(raw.duplicates) ? raw.duplicates : [],
    gaps: Array.isArray(raw.gaps) ? raw.gaps : [],
  };
}

main()
  .catch((err: unknown) => {
    console.error(`\n❌ ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  })
  .finally(() => terminal.close());
