// Makes sure the BugFlow app is running on http://localhost:5173.
// If it's already running (e.g. you ran `npm run dev`), it is reused and left running.
// If not, it is started here and stopped again when the agent is done.

import { spawn } from "node:child_process";
import { join } from "node:path";
import { APP_URL } from "./browser-steps.ts";

const REPO_ROOT = join(import.meta.dirname, "..", "..");
const START_TIMEOUT_MS = 30_000;

export interface AppServer {
  startedByAgent: boolean;
  stop: () => void;
}

export async function ensureAppRunning(): Promise<AppServer> {
  if (await isBugFlowUp()) return { startedByAgent: false, stop: () => {} };

  console.log(`Starting the app at ${APP_URL}…`);
  const vite = spawn(
    process.execPath,
    [join(REPO_ROOT, "node_modules", "vite", "bin", "vite.js"), "--port", "5173", "--strictPort"],
    { cwd: REPO_ROOT, stdio: "ignore" },
  );
  const stop = () => {
    if (vite.exitCode === null) vite.kill();
  };

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (vite.exitCode !== null) {
      throw new Error(`The app could not start (is port 5173 used by another program?).`);
    }
    if (await isBugFlowUp()) return { startedByAgent: true, stop };
    await new Promise((r) => setTimeout(r, 500));
  }
  stop();
  throw new Error(`The app did not start within ${START_TIMEOUT_MS / 1000} seconds.`);
}

/** True if something on localhost:5173 answers with the BugFlow page. */
async function isBugFlowUp(): Promise<boolean> {
  try {
    const res = await fetch(APP_URL, { signal: AbortSignal.timeout(2000) });
    return res.ok && (await res.text()).includes("<title>BugFlow</title>");
  } catch {
    return false;
  }
}
