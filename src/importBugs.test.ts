import { describe, it, expect } from "vitest";
import { formatImportMessage, importBugs } from "./importBugs";
import type { Bug } from "./types";

const NOW = new Date("2026-12-14T10:00:00").getTime();

const existingBug: Bug = {
  id: 1765700000000,
  bugTitle: "Login button does nothing",
  bugDescription: "Clicking Login has no effect",
  bugSeverity: "High",
  bugPriority: "P1",
  bugStatus: "Assigned",
  bugEstimate: "2 hrs",
  createdAt: 1765700000000,
  updatedAt: 1765700500000,
};

const agentFile = (overrides: Record<string, unknown> = {}, name = "report.json") => ({
  name,
  text: JSON.stringify({
    id: 123456789,
    bugTitle: "Search: lowercase text ignored",
    bugDescription: "Steps to reproduce:\n1. Type 'bug' in search",
    bugSeverity: "Medium",
    bugPriority: "",
    bugStatus: "New",
    bugEstimate: "",
    createdAt: 1765690000000,
    updatedAt: 1765690000000,
    ...overrides,
  }),
});

describe("importBugs", () => {
  it("adds a valid file as a new bug with status New and the import time", () => {
    const result = importBugs([existingBug], [agentFile({ bugStatus: "Open" })], NOW);

    expect(result.newBugs).toEqual([
      {
        id: 123456789,
        bugTitle: "Search: lowercase text ignored",
        bugDescription: "Steps to reproduce:\n1. Type 'bug' in search",
        bugSeverity: "Medium",
        bugPriority: "",
        bugStatus: "New",
        bugEstimate: "",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]);
    expect(result.skippedExisting).toBe(0);
    expect(result.skippedInvalid).toBe(0);
  });

  it("never returns or changes existing bugs", () => {
    const existing = [existingBug];
    const before = structuredClone(existing);

    const result = importBugs(existing, [agentFile()], NOW);

    expect(existing).toEqual(before);
    expect(result.newBugs.map((b) => b.id)).not.toContain(existingBug.id);
  });

  it("skips a file whose id is already in the list, even if that bug was edited", () => {
    const imported = importBugs([], [agentFile()], NOW).newBugs[0];
    const editedLater = { ...imported, bugTitle: "Renamed", bugStatus: "Fixed" as const };

    const result = importBugs([editedLater], [agentFile()], NOW + 1000);

    expect(result.newBugs).toHaveLength(0);
    expect(result.skippedExisting).toBe(1);
  });

  it("skips a file with the same title and description as an existing bug", () => {
    const file = agentFile({
      id: 999,
      bugTitle: existingBug.bugTitle,
      bugDescription: existingBug.bugDescription,
    });

    const result = importBugs([existingBug], [file], NOW);

    expect(result.newBugs).toHaveLength(0);
    expect(result.skippedExisting).toBe(1);
  });

  it("adds a bug only once when the same file is picked twice", () => {
    const result = importBugs([], [agentFile(), agentFile({}, "copy.json")], NOW);

    expect(result.newBugs).toHaveLength(1);
    expect(result.skippedExisting).toBe(1);
  });

  it("skips files that are not valid bug files", () => {
    const files = [
      { name: "broken.json", text: "{ not json" },
      { name: "list.json", text: "[]" },
      agentFile({ bugTitle: "" }, "no-title.json"),
      agentFile({ bugDescription: undefined }, "no-description.json"),
      agentFile({ bugSeverity: "Critical" }, "bad-severity.json"),
    ];

    const result = importBugs([existingBug], files, NOW);

    expect(result.newBugs).toHaveLength(0);
    expect(result.skippedInvalid).toBe(5);
  });

  it("keeps valid priority and estimate, and blanks unknown ones", () => {
    const [good] = importBugs([], [agentFile({ bugPriority: "P2", bugEstimate: "1 hr" })], NOW).newBugs;
    const [bad] = importBugs([], [agentFile({ bugPriority: "urgent", bugEstimate: "a week" })], NOW).newBugs;

    expect([good.bugPriority, good.bugEstimate]).toEqual(["P2", "1 hr"]);
    expect([bad.bugPriority, bad.bugEstimate]).toEqual(["", ""]);
  });

  it("gives a unique id when the file has none", () => {
    const takenId = { ...existingBug, id: NOW };

    const result = importBugs(
      [takenId],
      [agentFile({ id: undefined }, "a.json"), agentFile({ id: undefined, bugTitle: "Other" }, "b.json")],
      NOW,
    );

    const ids = result.newBugs.map((b) => b.id);
    expect(ids).toHaveLength(2);
    expect(new Set([...ids, takenId.id]).size).toBe(3);
  });
});

describe("formatImportMessage", () => {
  const bug = importBugs([], [agentFile()], NOW).newBugs[0];

  it("says how many were added", () => {
    expect(formatImportMessage({ newBugs: [bug], skippedExisting: 0, skippedInvalid: 0 })).toBe("Added 1 bug.");
  });

  it("says how many were skipped and why", () => {
    expect(formatImportMessage({ newBugs: [], skippedExisting: 2, skippedInvalid: 1 })).toBe(
      "Added 0 bugs, skipped 3 (2 already in the list, 1 not a valid bug file).",
    );
  });
});
