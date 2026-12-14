import type { Bug, Estimate, Priority, Severity } from "./types";
import { estimateOptions, priorityOptions, severityOptions } from "./options";

/** One file picked in the Import dialog. */
export interface ImportFile {
  name: string;
  text: string;
}

export interface ImportResult {
  /** Bugs to add to the list. Existing bugs are never included or changed. */
  newBugs: Bug[];
  skippedExisting: number;
  skippedInvalid: number;
}

/**
 * Turns picked JSON files into new bugs.
 * A file is skipped if its bug is already in the list (same id, or same
 * title and description), or if it isn't a valid bug file.
 * Every imported bug gets status "New" and the import time as its timestamps.
 */
export function importBugs(
  existingBugs: Bug[],
  files: ImportFile[],
  now: number,
): ImportResult {
  const known: Bug[] = [...existingBugs];
  const newBugs: Bug[] = [];
  let skippedExisting = 0;
  let skippedInvalid = 0;

  for (const file of files) {
    const parsed = parseBugFile(file.text);
    if (!parsed) {
      skippedInvalid++;
      continue;
    }

    const alreadyInList = known.some(
      (bug) =>
        (parsed.id !== undefined && bug.id === parsed.id) ||
        (sameText(bug.bugTitle, parsed.bugTitle) &&
          sameText(bug.bugDescription, parsed.bugDescription)),
    );
    if (alreadyInList) {
      skippedExisting++;
      continue;
    }

    let id = parsed.id ?? now;
    while (known.some((bug) => bug.id === id)) id++;

    const bug: Bug = {
      id,
      bugTitle: parsed.bugTitle,
      bugDescription: parsed.bugDescription,
      bugSeverity: parsed.bugSeverity,
      bugPriority: parsed.bugPriority,
      bugStatus: "New",
      bugEstimate: parsed.bugEstimate,
      createdAt: now,
      updatedAt: now,
    };
    newBugs.push(bug);
    known.push(bug);
  }

  return { newBugs, skippedExisting, skippedInvalid };
}

/** The short message shown after an import. */
export function formatImportMessage(result: ImportResult): string {
  const added = result.newBugs.length;
  const skipped = result.skippedExisting + result.skippedInvalid;
  const addedText = `Added ${added} ${added === 1 ? "bug" : "bugs"}`;
  if (skipped === 0) return `${addedText}.`;

  const reasons: string[] = [];
  if (result.skippedExisting > 0)
    reasons.push(`${result.skippedExisting} already in the list`);
  if (result.skippedInvalid > 0)
    reasons.push(
      `${result.skippedInvalid} not a valid bug ${result.skippedInvalid === 1 ? "file" : "files"}`,
    );
  return `${addedText}, skipped ${skipped} (${reasons.join(", ")}).`;
}

interface ParsedBug {
  id?: number;
  bugTitle: string;
  bugDescription: string;
  bugSeverity: Severity;
  bugPriority: Priority | "";
  bugEstimate: Estimate | "";
}

function parseBugFile(text: string): ParsedBug | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return null;
  const raw = data as Record<string, unknown>;

  const title = typeof raw.bugTitle === "string" ? raw.bugTitle.trim() : "";
  const description =
    typeof raw.bugDescription === "string" ? raw.bugDescription.trim() : "";
  const severity = severityOptions.find((s) => s === raw.bugSeverity);
  if (!title || !description || !severity) return null;

  return {
    id: Number.isSafeInteger(raw.id) ? (raw.id as number) : undefined,
    bugTitle: title,
    bugDescription: description,
    bugSeverity: severity,
    bugPriority: priorityOptions.find((p) => p === raw.bugPriority) ?? "",
    bugEstimate: estimateOptions.find((e) => e === raw.bugEstimate) ?? "",
  };
}

function sameText(a: unknown, b: string): boolean {
  return typeof a === "string" && a.trim() === b;
}
