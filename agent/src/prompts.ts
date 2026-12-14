// The instructions we send to Claude. Kept in one place so they are easy to tweak.

import type { Clarification, PastReport } from "./types.ts";

export function questionsPrompt(note: string): string {
  return `A QA engineer wrote this rough bug note:

"""
${note}
"""

A good bug report needs: where in the app it happened, the steps taken,
what was expected, what actually happened, and (only if it matters) the
browser/device/environment.

Decide which of these key facts are genuinely missing and cannot be
reasonably inferred from the note. Ask at most 3 questions about them,
most important first. Each question must ask for ONE fact and be under
15 words. If the note is already good enough, ask nothing.

Reply with JSON only, in this exact shape:
{"questions": ["question 1", "question 2"]}`;
}

export function reportPrompt(note: string, clarifications: Clarification[], pastReports: PastReport[]): string {
  const answers = clarifications.length
    ? clarifications.map((c) => `Q: ${c.question}\nA: ${c.answer}`).join("\n\n")
    : "(no follow-up questions were asked)";

  const past = pastReports.length
    ? pastReports.map((r) => `--- file: ${r.file}\n${r.excerpt}`).join("\n\n")
    : "(there are no earlier reports)";

  return `Turn this rough bug note into a clear bug report.

ROUGH NOTE:
"""
${note}
"""

FOLLOW-UP ANSWERS FROM THE QA ENGINEER:
${answers}

EARLIER REPORTS (check these for possible duplicates):
${past}

RULES
- Use only facts from the note and answers. Do not invent details.
- If something is still unknown, say "Not provided". In "gaps", list at most
  5 missing facts a developer would most need, one short line each.
- Steps: short, numbered actions a developer can follow. Only include steps
  that were stated or are clearly implied.
- Title: short and specific, in the form "<Area>: <what goes wrong>".
- Severity must be exactly one of: Highest, High, Medium, Low.
    Highest = crash, data loss, security problem, or a core feature fully blocked with no workaround
    High    = a major feature is broken or shows wrong data; workaround is hard
    Medium  = a feature is partly broken; an easy workaround exists
    Low     = cosmetic issue, typo, or minor UI problem
- Possible duplicates: only pick from the EARLIER REPORTS above, and only if
  they plausibly describe the same problem. Use the exact file name. If none
  match, return an empty list.

Reply with JSON only, in this exact shape:
{
  "title": "...",
  "steps": ["...", "..."],
  "expected": "...",
  "actual": "...",
  "environment": "...",
  "severity": "Highest | High | Medium | Low",
  "severityReason": "one sentence",
  "duplicates": [{"file": "...", "title": "...", "reason": "..."}],
  "gaps": ["..."]
}`;
}
