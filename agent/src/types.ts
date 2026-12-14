// The shapes of data passed around inside the agent.

// Same severity scale as the BugFlow app (src/types.ts), copied so agent/ stays self-contained.
export const SEVERITIES = ["Highest", "High", "Medium", "Low"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** One follow-up question and the answer you typed. */
export interface Clarification {
  question: string;
  answer: string;
}

/** A short piece of an earlier saved report, used to spot duplicates. */
export interface PastReport {
  file: string;
  excerpt: string;
}

export interface Duplicate {
  file: string;
  title: string;
  reason: string;
}

/**
 * A bug in the BugFlow app's own format (matches `Bug` in src/types.ts),
 * so the app's Import button can read it.
 */
export interface AppBug {
  id: number;
  bugTitle: string;
  bugDescription: string;
  bugSeverity: Severity;
  bugPriority: "";
  bugStatus: "New";
  bugEstimate: "";
  createdAt: number;
  updatedAt: number;
}

/** The finished bug report, as Claude returns it. */
export interface BugReport {
  title: string;
  steps: string[];
  expected: string;
  actual: string;
  environment: string;
  severity: Severity;
  severityReason: string;
  duplicates: Duplicate[];
  gaps: string[];
}
