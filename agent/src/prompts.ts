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

export interface FailedAttempt {
  attempt: number;
  stepsJson: string;
  failedStep: number;
  error: string;
  pageAfter: string;
}

export function reproPrompt(report: string, startPage: string, failed: FailedAttempt[], maxSteps: number): string {
  const history = failed.length
    ? failed
        .map(
          (f) => `ATTEMPT ${f.attempt} FAILED at step ${f.failedStep}: ${f.error}
Steps it used:
${f.stepsJson}
The page right after the failure:
${f.pageAfter}`,
        )
        .join("\n\n")
    : "";

  return `Plan browser steps that try to reproduce this bug in the BugFlow web app
at http://localhost:5173. The browser starts fresh and EMPTY: no bugs exist
until your steps create them through the app's own form.

BUG REPORT:
"""
${report}
"""

THE APP'S START PAGE (already open):
${startPage}
${history ? `\nEARLIER ATTEMPTS (fix what went wrong; the page details show the real elements):\n${history}\n` : ""}
STEPS
Use at most ${maxSteps} steps in total, including checks. Fewer is better.
Each step is one of:
  {"action":"click",  "target":T, "description":"..."}
  {"action":"fill",   "target":T, "value":"text", "description":"..."}
  {"action":"select", "target":T, "value":"option", "description":"..."}
  {"action":"press",  "key":"Enter", "target":T (optional), "description":"..."}
  {"action":"viewport","width":375, "height":800, "description":"..."}
  {"action":"goto",   "path":"/", "description":"..."}
  {"action":"check",  "purpose":"symptom" | "control", "target":T,
                      "expect":"visible" | "hidden" | "count" | "containsText",
                      "count":0 (for count), "text":"..." (for containsText), "description":"..."}
A target T is one of:
  {"role":"button","name":"Save Bug"}  {"placeholder":"..."}  {"label":"..."}
  {"text":"...", "exact":true}  {"css":".some-class", "hasText":"..."}
Only use targets that really exist in the page details above.

CHECKS (there are two kinds)
- "symptom": must PASS WHEN THE BUG IS HAPPENING (it detects the "Actual
  result") and FAIL when the app behaves as expected. 1 or 2 per plan.
  Example: bug "search finds nothing" → symptom: "No results found" is visible.
- "control": must PASS when your setup worked and your selector really
  matches, whether or not the bug exists. Required before any symptom that
  checks something is ABSENT ("hidden", or "count": 0), because a wrong
  selector also finds nothing.
  Example: bug "no Verified row in stats" → control: ".stat-row" with
  hasText "Fixed" has count 1; symptom: ".stat-row" with hasText "Verified"
  has count 0.
- Make each check precise so it can't pass by accident. Its description says
  what it looks for, in a few words.

RULES
- Stay inside this app; "goto" only takes a path starting with "/".
- Only edit or delete bugs that your own steps created in this run.
- If the bug can't be tried in this app, don't plan steps; set "cannotRun":
    verdict "not reproduced" if the app clearly has no such feature or page,
      so this bug cannot happen here (say what is missing);
    verdict "unsure" if it can't be checked with browser automation
      (e.g. needs a screen reader, real server failure, or exact timing).

Reply with JSON only, in this exact shape:
{"cannotRun": null, "steps": [ ... ]}
or
{"cannotRun": {"verdict": "not reproduced" | "unsure", "reason": "one sentence"}, "steps": []}`;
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
