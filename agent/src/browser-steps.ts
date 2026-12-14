// The browser steps Claude is allowed to ask for, and the code that runs them with Playwright.
// Claude never writes code that runs on your computer: it writes a list of these
// steps, and this file carries them out, one at a time, with a screenshot after each.

import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";

export const APP_URL = "http://localhost:5173";

/** How a step finds something on the page. */
export interface Target {
  role?: string; // e.g. "button", "textbox", "combobox"
  name?: string; // accessible name, used with role
  label?: string; // text of a linked <label>
  placeholder?: string;
  text?: string; // visible text
  css?: string; // CSS selector
  hasText?: string; // with css: only elements containing this text
  exact?: boolean;
}

export interface Step {
  action: "goto" | "click" | "fill" | "select" | "press" | "viewport" | "check";
  description: string;
  target?: Target;
  path?: string; // goto
  value?: string; // fill, select
  key?: string; // press
  width?: number; // viewport
  height?: number;
  expect?: "visible" | "hidden" | "count" | "containsText"; // check
  count?: number;
  text?: string;
  // check: "symptom" (default) passes when the bug is seen;
  // "control" passes when setup worked and the selector really matches.
  purpose?: "symptom" | "control";
}

export interface StepResult {
  index: number; // 1-based
  step: Step;
  ok: boolean; // false = the action itself couldn't be done
  checkPassed?: boolean; // only for "check" steps: true = what the check looks for was seen
  detail: string;
  screenshot: string; // file name
}

export interface RunResult {
  results: StepResult[];
  failure?: { index: number; error: string; pageAfter: string };
}

const ACTION_TIMEOUT = 5_000;
const CHECK_TIMEOUT = 3_000;

/** Runs the steps in order. Stops at the first action that can't be done. */
export async function runSteps(page: Page, steps: Step[], dir: string): Promise<RunResult> {
  const results: StepResult[] = [];

  for (const [i, step] of steps.entries()) {
    const index = i + 1;
    const shot = `step-${String(index).padStart(2, "0")}-${step.action}.png`;
    try {
      const outcome = await runStep(page, step);
      await page.screenshot({ path: join(dir, shot) });
      results.push({ index, step, ok: true, ...outcome, screenshot: shot });
    } catch (err) {
      const error = firstLine(err);
      const failedShot = shot.replace(".png", "-failed.png");
      await page.screenshot({ path: join(dir, failedShot) }).catch(() => {});
      results.push({ index, step, ok: false, detail: error, screenshot: failedShot });
      return { results, failure: { index, error, pageAfter: await describePage(page) } };
    }
  }
  return { results };
}

async function runStep(page: Page, step: Step): Promise<{ checkPassed?: boolean; detail: string }> {
  switch (step.action) {
    case "goto": {
      const path = step.path ?? "/";
      // Only paths on the local app are allowed, never a full web address.
      if (!path.startsWith("/") || path.startsWith("//")) throw new Error(`Only local paths like "/" are allowed, got "${path}"`);
      await page.goto(APP_URL + path);
      return { detail: `Opened ${APP_URL}${path}` };
    }
    case "click":
      await locate(page, step).first().click({ timeout: ACTION_TIMEOUT });
      return { detail: "Clicked" };
    case "fill":
      await locate(page, step).first().fill(step.value ?? "", { timeout: ACTION_TIMEOUT });
      return { detail: `Typed "${step.value ?? ""}"` };
    case "select":
      await locate(page, step).first().selectOption(step.value ?? "", { timeout: ACTION_TIMEOUT });
      return { detail: `Chose "${step.value ?? ""}"` };
    case "press":
      if (!step.key) throw new Error("press needs a key");
      if (step.target) await locate(page, step).first().press(step.key, { timeout: ACTION_TIMEOUT });
      else await page.keyboard.press(step.key);
      return { detail: `Pressed ${step.key}` };
    case "viewport":
      if (!step.width || !step.height) throw new Error("viewport needs width and height");
      await page.setViewportSize({ width: step.width, height: step.height });
      return { detail: `Window set to ${step.width}×${step.height}` };
    case "check":
      return runCheck(page, step);
    default:
      throw new Error(`Unknown action "${(step as Step).action}"`);
  }
}

/** Looks for what the check describes. Never throws: the result is recorded instead. */
async function runCheck(page: Page, step: Step): Promise<{ checkPassed: boolean; detail: string }> {
  const loc = locate(page, step);
  switch (step.expect) {
    case "visible":
    case "hidden":
      try {
        await loc.first().waitFor({ state: step.expect, timeout: CHECK_TIMEOUT });
        return { checkPassed: true, detail: `Is ${step.expect}` };
      } catch {
        return { checkPassed: false, detail: `Was not ${step.expect}` };
      }
    case "count": {
      const want = step.count ?? 0;
      const n = await poll(async () => {
        const c = await loc.count();
        return c === want ? c : undefined;
      }, () => loc.count());
      return { checkPassed: n === want, detail: `Found ${n}, looking for ${want}` };
    }
    case "containsText": {
      const want = step.text ?? "";
      const found = await poll(async () => {
        const t = await loc.first().innerText({ timeout: 500 }).catch(() => "");
        return t.includes(want) ? t : undefined;
      }, () => loc.first().innerText({ timeout: 500 }).catch(() => "(not found)"));
      return { checkPassed: found.includes(want), detail: `Text was "${clip(found, 80)}"` };
    }
    default:
      throw new Error(`check needs expect: visible, hidden, count or containsText`);
  }
}

function locate(page: Page, step: Step): Locator {
  const t = step.target;
  if (!t) throw new Error(`${step.action} needs a target`);
  if (t.role) return page.getByRole(t.role as Parameters<Page["getByRole"]>[0], { name: t.name, exact: t.exact });
  if (t.label) return page.getByLabel(t.label, { exact: t.exact });
  if (t.placeholder) return page.getByPlaceholder(t.placeholder, { exact: t.exact });
  if (t.text) return page.getByText(t.text, { exact: t.exact });
  if (t.css) return page.locator(t.css, t.hasText ? { hasText: t.hasText } : undefined);
  throw new Error("target needs one of: role, label, placeholder, text, css");
}

/** Retries `get` until it returns a value or the check time runs out; then returns `last()`. */
async function poll<T>(get: () => Promise<T | undefined>, last: () => Promise<T>): Promise<T> {
  const end = Date.now() + CHECK_TIMEOUT;
  while (Date.now() < end) {
    const v = await get();
    if (v !== undefined) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  return last();
}

/** What Claude is shown about the page: its accessibility tree and its HTML (no scripts). */
export async function describePage(page: Page): Promise<string> {
  const aria = await page.locator("body").ariaSnapshot().catch(() => "(unavailable)");
  const html = (await page.content().catch(() => ""))
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>");
  return `Accessibility snapshot:\n${clip(aria, 6000)}\n\nHTML:\n${clip(html, 14000)}`;
}

/** The same steps written as ordinary Playwright code, for you to read or reuse. */
export function toPlaywrightCode(steps: Step[]): string {
  const lines = [
    `import { test, expect } from "@playwright/test";`,
    ``,
    `// Written by BugFlow Agent from the report's steps.`,
    `// "control" checks prove the setup worked; a passing "symptom" check means the bug was seen.`,
    `test("reproduce", async ({ page }) => {`,
    `  await page.goto("${APP_URL}/");`,
  ];
  for (const s of steps) {
    lines.push(`  // ${s.action === "check" ? `[${s.purpose ?? "symptom"}] ` : ""}${s.description}`);
    const loc = s.target ? locatorCode(s.target) : "";
    switch (s.action) {
      case "goto": lines.push(`  await page.goto("${APP_URL}${s.path ?? "/"}");`); break;
      case "click": lines.push(`  await ${loc}.first().click();`); break;
      case "fill": lines.push(`  await ${loc}.first().fill(${JSON.stringify(s.value ?? "")});`); break;
      case "select": lines.push(`  await ${loc}.first().selectOption(${JSON.stringify(s.value ?? "")});`); break;
      case "press": lines.push(s.target ? `  await ${loc}.first().press("${s.key}");` : `  await page.keyboard.press("${s.key}");`); break;
      case "viewport": lines.push(`  await page.setViewportSize({ width: ${s.width}, height: ${s.height} });`); break;
      case "check":
        if (s.expect === "visible") lines.push(`  await expect(${loc}.first()).toBeVisible();`);
        else if (s.expect === "hidden") lines.push(`  await expect(${loc}.first()).toBeHidden();`);
        else if (s.expect === "count") lines.push(`  await expect(${loc}).toHaveCount(${s.count ?? 0});`);
        else lines.push(`  await expect(${loc}.first()).toContainText(${JSON.stringify(s.text ?? "")});`);
        break;
    }
  }
  lines.push(`});`, ``);
  return lines.join("\n");
}

function locatorCode(t: Target): string {
  const exact = t.exact ? `, exact: true` : "";
  if (t.role) return `page.getByRole(${JSON.stringify(t.role)}${t.name !== undefined ? `, { name: ${JSON.stringify(t.name)}${exact} }` : ""})`;
  if (t.label) return `page.getByLabel(${JSON.stringify(t.label)})`;
  if (t.placeholder) return `page.getByPlaceholder(${JSON.stringify(t.placeholder)})`;
  if (t.text) return `page.getByText(${JSON.stringify(t.text)}${t.exact ? ", { exact: true }" : ""})`;
  return `page.locator(${JSON.stringify(t.css ?? "")}${t.hasText ? `, { hasText: ${JSON.stringify(t.hasText)} }` : ""})`;
}

function firstLine(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  // eslint-disable-next-line no-control-regex
  return clip(msg.replace(/\u001b\[[0-9;]*m/g, "").split("\n").filter(Boolean).slice(0, 3).join(" "), 400);
}

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + "…" : text;
}
