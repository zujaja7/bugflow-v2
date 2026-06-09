import { describe, it, expect } from "vitest";
import { formatLastUpdated, getBugTimestampLabel } from "./dateUtils";
import type { Severity, Priority, Status, Estimate } from "./types";

describe("formatLastUpdated", () => {
  it('returns "No updates yet" when timestamp is undefined', () => {
    expect(formatLastUpdated(undefined)).toBe("No updates yet");
  });

  it('returns a string starting with "Today" for today\'s timestamp', () => {
    const now = Date.now();
    expect(formatLastUpdated(now)).toContain("Today");
  });

  it('returns a string starting with "Yesterday" for yesterday\'s timestamp', () => {
    const yesterday = Date.now() - 24 * 60 * 60 * 1000;
    expect(formatLastUpdated(yesterday)).toContain("Yesterday");
  });

  it("returns a formatted date for an old timestamp", () => {
    const old = new Date("2024-01-15").getTime();
    expect(formatLastUpdated(old)).toContain("Jan");
  });
});

describe("getBugTimestampLabel", () => {
  it('returns "Created" label when bug has never been updated', () => {
    const bug = {
      id: 1,
      bugTitle: "Test bug",
      bugDescription: "Test",
      bugSeverity: "High" as Severity,
      bugPriority: "P1" as Priority,
      bugStatus: "New" as Status,
      bugEstimate: "1 hr" as Estimate,
      createdAt: 1000000,
      updatedAt: 1000000,
    };
    expect(getBugTimestampLabel(bug)).toContain("Created");
  });

  it('returns "Updated" label when bug has been updated', () => {
    const bug = {
      id: 1,
      bugTitle: "Test bug",
      bugDescription: "Test",
      bugSeverity: "High" as Severity,
      bugPriority: "P1" as Priority,
      bugStatus: "New" as Status,
      bugEstimate: "1 hr" as Estimate,
      createdAt: 1000000,
      updatedAt: 2000000,
    };
    expect(getBugTimestampLabel(bug)).toContain("Updated");
  });
});
