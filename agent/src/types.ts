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
