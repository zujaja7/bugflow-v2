// Reading earlier reports, turning a report into Markdown, and saving it to agent/reports/.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { SEVERITIES, type AppBug, type BugReport, type Clarification, type PastReport, type Severity } from "./types.ts";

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

/**
 * Adds (or replaces) the "## Reproduction" section, placed just above the original note.
 */
export function addReproductionToReport(
  markdownPath: string,
  v: { verdict: string; reason: string; attempts: number; stepsUsed: number },
  summaryLink: string,
): void {
  const section = [
    "## Reproduction",
    "",
    `**Verdict:** ${v.verdict[0].toUpperCase()}${v.verdict.slice(1)} — ${v.reason}  `,
    `**Checked:** ${formatDate(new Date())} in the local app · ${v.attempts} attempt(s), ${v.stepsUsed} browser step(s) · [screenshots and steps](${summaryLink})`,
    "",
  ].join("\n");

  let md = readFileSync(markdownPath, "utf8").replace(/## Reproduction\n[\s\S]*?(?=\n## |\n---\n|$)/, "").replace(/\n{3,}/g, "\n\n");
  const divider = md.indexOf("\n---\n");
  md = divider === -1 ? `${md.trimEnd()}\n\n${section}` : `${md.slice(0, divider + 1)}${section}\n${md.slice(divider + 1)}`;
  writeFileSync(markdownPath, md, "utf8");
}

/**
 * Writes the app-format JSON next to a saved .md report (same name, .json ending).
 * Returns the JSON file's path.
 */
export function saveBugJson(markdownPath: string): string {
  const bug = bugFromMarkdown(readFileSync(markdownPath, "utf8"), basename(markdownPath));
  const jsonPath = markdownPath.replace(/\.md$/, ".json");
  writeFileSync(jsonPath, JSON.stringify(bug, null, 2) + "\n", "utf8");
  return jsonPath;
}

/**
 * Turns a saved Markdown report into a bug in the app's format.
 * Throws if the file doesn't look like an agent report.
 */
export function bugFromMarkdown(markdown: string, fileName: string): AppBug {
  const title = markdown.match(/^# (.+)$/m)?.[1]?.trim();
  const severity = markdown.match(/^\*\*Severity:\*\* (\w+)/m)?.[1] as Severity | undefined;
  const created = markdown.match(/^\*\*Created:\*\* (\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/m);
  if (!title || !severity || !SEVERITIES.includes(severity) || !created) {
    throw new Error(`${fileName} doesn't look like a BugFlow Agent report (missing title, severity or created date).`);
  }

  const [, y, mo, d, h, mi] = created.map(Number);
  const createdAt = new Date(y, mo - 1, d, h, mi).getTime();
  const s = readSections(markdown);

  const description = [
    `Steps to reproduce:\n${s.get("Steps to reproduce") || "Not provided"}`,
    `Expected result: ${s.get("Expected result") || "Not provided"}`,
    `Actual result: ${s.get("Actual result") || "Not provided"}`,
    `Environment: ${s.get("Environment") || "Not provided"}`,
    `Source: BugFlow Agent report ${fileName}`,
  ].join("\n\n");

  return {
    // The same file name always gives the same id, so the app can tell
    // when you import a report it already has.
    id: idFromFileName(fileName.replace(/\.(md|json)$/, "")),
    bugTitle: title,
    bugDescription: description,
    bugSeverity: severity,
    bugPriority: "",
    bugStatus: "New",
    bugEstimate: "",
    createdAt,
    updatedAt: createdAt,
  };
}

/** Splits a report into its "## Heading" sections (heading → text). */
function readSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  let heading: string | null = null;
  let body: string[] = [];
  const flush = () => {
    if (heading) sections.set(heading, body.join("\n").trim());
  };
  for (const line of markdown.split("\n")) {
    if (line.startsWith("## ")) {
      flush();
      heading = line.slice(3).trim();
      body = [];
    } else if (line.trim() === "---") {
      flush();
      heading = null;
    } else if (heading) {
      body.push(line);
    }
  }
  flush();
  return sections;
}

/** A stable whole number from a file name (FNV-1a hash). */
function idFromFileName(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 1;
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
