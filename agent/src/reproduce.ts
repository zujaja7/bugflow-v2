// Part 2: try to reproduce a saved report's bug in a real browser.
//
// 1. Make sure the app is running on http://localhost:5173.
// 2. Open a fresh, empty browser (none of your real bugs are in it).
// 3. Ask Claude to turn the report into browser steps, run them, screenshot each one.
// 4. If a step can't be done, show Claude what went wrong and try again.
//    Stop after 3 attempts or 20 browser steps, whichever comes first.
// 5. Decide one verdict and add it to the report.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium, type Browser, type BrowserContext } from "@playwright/test";
import { ensureAppRunning } from "./app-server.ts";
import { APP_URL, describePage, runSteps, toPlaywrightCode, type Step, type StepResult } from "./browser-steps.ts";
import { askClaude, extractJson } from "./claude.ts";
import { reproPrompt, type FailedAttempt } from "./prompts.ts";
import { addReproductionToReport } from "./reports.ts";

export const RUNS_DIR = join(import.meta.dirname, "..", "runs");
const MAX_ATTEMPTS = 3;
const MAX_STEPS = 20;

export type VerdictKind = "reproduced" | "not reproduced" | "unsure";

export interface Verdict {
  verdict: VerdictKind;
  reason: string;
  attempts: number;
  stepsUsed: number;
  runDir: string;
}

interface Plan {
  cannotRun?: { verdict?: string; reason?: string } | null;
  steps?: Step[];
}

export async function reproduce(reportPath: string): Promise<Verdict> {
  const report = readFileSync(reportPath, "utf8");
  const name = basename(reportPath, ".md");
  const runDir = join(RUNS_DIR, name);
  rmSync(runDir, { recursive: true, force: true }); // replace screenshots from an earlier run of this report
  mkdirSync(runDir, { recursive: true });

  const server = await ensureAppRunning();
  const browser = await chromium.launch();
  const log: string[] = [];
  const failed: FailedAttempt[] = [];
  let stepsUsed = 0;
  let attempt = 0;
  let outcome: { verdict: VerdictKind; reason: string } | undefined;

  try {
    while (attempt < MAX_ATTEMPTS && stepsUsed < MAX_STEPS && !outcome) {
      attempt++;
      const dir = join(runDir, `attempt-${attempt}`);
      mkdirSync(dir, { recursive: true });
      const { context, page } = await freshPage(browser);

      try {
        await page.screenshot({ path: join(dir, "step-00-start.png") });
        const startPage = await describePage(page);

        console.log(`  Attempt ${attempt}: asking Claude for browser steps…`);
        const plan = extractJson<Plan>(await askClaude(reproPrompt(report, startPage, failed, MAX_STEPS - stepsUsed)));
        writeFileSync(join(dir, "plan.json"), JSON.stringify(plan, null, 2) + "\n");

        if (plan.cannotRun) {
          const v = plan.cannotRun.verdict === "not reproduced" ? "not reproduced" : "unsure";
          outcome = { verdict: v, reason: plan.cannotRun.reason?.trim() || "Claude could not plan browser steps for this report." };
          log.push(`## Attempt ${attempt}`, "", `No steps run: ${outcome.reason}`, "");
          break;
        }

        const steps = (plan.steps ?? []).slice(0, MAX_STEPS - stepsUsed);
        writeFileSync(join(dir, "script.spec.ts"), toPlaywrightCode(steps));
        console.log(`  Attempt ${attempt}: running ${steps.length} step(s)…`);
        const run = await runSteps(page, steps, dir);
        stepsUsed += run.results.length;
        log.push(`## Attempt ${attempt}`, "", ...run.results.map((r) => logLine(attempt, r)), "");

        // A failed control check means the setup or a selector is wrong: retry, like a failed action.
        const badControl = run.results.find((r) => r.step.action === "check" && r.step.purpose === "control" && !r.checkPassed);
        if (run.failure || badControl) {
          const index = run.failure?.index ?? badControl!.index;
          const error = run.failure?.error ?? `Control check failed: "${badControl!.step.description}" (${badControl!.detail}), so the setup or selector is wrong.`;
          console.log(`  Attempt ${attempt}: step ${index} failed — ${error}`);
          failed.push({
            attempt,
            stepsJson: JSON.stringify(steps),
            failedStep: index,
            error,
            pageAfter: run.failure?.pageAfter ?? (await describePage(page)),
          });
        } else {
          outcome = judge(run.results);
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.stop();
  }

  outcome ??= {
    verdict: "unsure",
    reason: `Couldn't complete the steps within ${MAX_ATTEMPTS} attempts / ${MAX_STEPS} browser steps (last error: ${failed.at(-1)?.error ?? "none"}).`,
  };
  const verdict: Verdict = { ...outcome, attempts: attempt, stepsUsed, runDir };

  writeFileSync(join(runDir, "summary.md"), summary(name, verdict, log));
  addReproductionToReport(reportPath, verdict, `../runs/${name}/summary.md`);
  return verdict;
}

/** A new, empty browser that can only reach localhost. */
async function freshPage(browser: Browser): Promise<{ context: BrowserContext; page: import("@playwright/test").Page }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.route("**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    return ["localhost", "127.0.0.1", "[::1]"].includes(host) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  await page.goto(APP_URL + "/");
  // The app saves an empty list ("[]") as soon as it loads, so check for bugs, not for an empty storage.
  const bugCount = await page.evaluate(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("bugs-v2") ?? "[]");
      return Array.isArray(saved) ? saved.length : -1;
    } catch {
      return -1;
    }
  });
  if (bugCount !== 0) throw new Error("The test browser already had bugs in it, so nothing was run (to protect existing bugs).");
  return { context, page };
}

/** All steps ran and all control checks passed: the symptom checks decide the verdict. */
function judge(results: StepResult[]): { verdict: VerdictKind; reason: string } {
  const symptoms = results.filter((r) => r.step.action === "check" && r.step.purpose !== "control");
  const seen = symptoms.filter((r) => r.checkPassed);
  const notSeen = symptoms.filter((r) => !r.checkPassed);
  const more = (n: number) => (n > 1 ? ` (+${n - 1} more check${n > 2 ? "s" : ""})` : "");
  if (symptoms.length === 0) return { verdict: "unsure", reason: "The steps ran, but no check looked for the bug's symptom." };
  if (notSeen.length === 0) return { verdict: "reproduced", reason: `Seen: ${seen[0].step.description}${more(seen.length)}.` };
  if (seen.length === 0) return { verdict: "not reproduced", reason: `Not seen: ${notSeen[0].step.description}${more(notSeen.length)}.` };
  return {
    verdict: "unsure",
    reason: `Mixed: seen "${seen[0].step.description}", but not "${notSeen[0].step.description}".`,
  };
}

function logLine(attempt: number, r: StepResult): string {
  const control = r.step.purpose === "control";
  const mark = !r.ok
    ? "❌"
    : r.checkPassed === undefined
      ? "✓"
      : control
        ? (r.checkPassed ? "✓ control OK" : "❌ control failed")
        : (r.checkPassed ? "🐞 symptom seen" : "— symptom not seen");
  return `${r.index}. ${r.step.description} — ${mark} (${r.detail}) [screenshot](attempt-${attempt}/${r.screenshot})`;
}

function summary(name: string, v: Verdict, log: string[]): string {
  return [
    `# Reproduction: ${name}`,
    "",
    `**Verdict:** ${v.verdict} — ${v.reason}`,
    "",
    `${v.attempts} attempt(s), ${v.stepsUsed} browser step(s). Each attempt folder has the steps Claude planned`,
    "(`plan.json`), the same steps as Playwright code (`script.spec.ts`) and a screenshot per step.",
    "",
    ...log,
  ].join("\n");
}
