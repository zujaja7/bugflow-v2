// Reading earlier reports, turning a report into Markdown, and saving it to agent/reports/.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { BugReport, Clarification, PastReport } from "./types.ts";

export const REPORTS_DIR = join(import.meta.dirname, "..", "reports");

const MAX_PAST_REPORTS = 50; // only compare against the 50 newest reports
const EXCERPT_LENGTH = 700; // characters of each report shown to Claude

/** Loads the start of each earlier report so Claude can look for duplicates. */
export function loadPastReports(): PastReport[] {
  if (!existsSync(REPORTS_DIR)) return [];
  return readdirSync(REPORTS_DIR)
    .filter((name) => name.endsWith(".md"))
    .sort() // file names start with the date, so this is oldest → newest
    .slice(-MAX_PAST_REPORTS)
    .map((file) => ({
      file,
      excerpt: readFileSync(join(REPORTS_DIR, file), "utf8").slice(0, EXCERPT_LENGTH),
    }));
}

/** Builds the Markdown text of the report. */
export function toMarkdown(report: BugReport, note: string, clarifications: Clarification[], createdAt: Date): string {
  const lines: string[] = [];
  lines.push(`# ${report.title}`, "");
  lines.push(`**Severity:** ${report.severity}  `);
  lines.push(`**Created:** ${formatDate(createdAt)} by BugFlow Agent`, "");

  lines.push("## Steps to reproduce", "");
  report.steps.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
  lines.push("");

  lines.push("## Expected result", "", report.expected, "");
  lines.push("## Actual result", "", report.actual, "");
  lines.push("## Environment", "", report.environment || "Not provided", "");

  lines.push("## Severity", "", `**${report.severity}** — ${report.severityReason}`, "");

  lines.push("## Possible duplicates", "");
  if (report.duplicates.length === 0) {
    lines.push("None found among earlier reports in `agent/reports/`.");
  } else {
    for (const d of report.duplicates) lines.push(`- [${d.title}](./${d.file}) — ${d.reason}`);
  }
  lines.push("");

  if (report.gaps.length > 0) {
    lines.push("## Still unknown", "");
    for (const gap of report.gaps) lines.push(`- ${gap}`);
    lines.push("");
  }

  lines.push("---", "", "## Original note", "");
  lines.push(...note.split("\n").map((l) => `> ${l}`), "");
  if (clarifications.length > 0) {
    lines.push("**Follow-up answers**", "");
    for (const c of clarifications) lines.push(`- *${c.question}* — ${c.answer}`);
    lines.push("");
  }

  return lines.join("\n");
}

/** Saves the Markdown as agent/reports/YYYY-MM-DD-HHMM-short-title.md and returns the path. */
export function saveReport(markdown: string, title: string, createdAt: Date): string {
  mkdirSync(REPORTS_DIR, { recursive: true });
  const stamp = formatDate(createdAt).replace(" ", "-").replace(":", ""); // e.g. 2026-12-14-1855
  const base = `${stamp}-${slugify(title)}`;

  // If a file with that name already exists, add -2, -3, ... so nothing is overwritten.
  let path = join(REPORTS_DIR, `${base}.md`);
  for (let n = 2; existsSync(path); n++) path = join(REPORTS_DIR, `${base}-${n}.md`);

  writeFileSync(path, markdown, "utf8");
  return path;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "bug-report"
  );
}

function formatDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
