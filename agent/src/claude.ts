// Talks to Claude by running the `claude` command-line tool in print mode.
// This uses your existing Claude Code login, so no API key is needed.

import { spawn } from "node:child_process";

const SYSTEM_PROMPT =
  "You are BugFlow Agent, an assistant for a senior QA engineer. " +
  "You turn rough bug notes into clear, reproducible bug reports. " +
  "Never invent facts that the user did not give you. " +
  "Always reply with a single JSON object and nothing else.";

const TIMEOUT_MS = 3 * 60 * 1000; // give up after 3 minutes

/** Sends one prompt to Claude and returns its text reply. */
export function askClaude(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "claude",
      [
        "-p", // print mode: answer once, then exit
        "--output-format", "json", // wrap the reply in JSON so we can read it reliably
        "--tools", "", // Claude only needs to write text, not run tools or edit files
        "--no-session-persistence", // don't clutter your session history
        "--system-prompt", SYSTEM_PROMPT,
      ],
      { stdio: ["pipe", "pipe", "pipe"], timeout: TIMEOUT_MS },
    );

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));

    child.on("error", (err) =>
      reject(new Error(`Could not start the "claude" command. Is Claude Code installed and on your PATH? (${err.message})`)),
    );

    child.on("close", (code, signal) => {
      if (signal) return reject(new Error(`Claude did not answer in time (stopped by ${signal}).`));
      if (code !== 0) return reject(new Error(`The claude command failed (exit code ${code}): ${stderr || stdout}`));
      try {
        const wrapper = JSON.parse(stdout) as { result?: string; is_error?: boolean };
        if (wrapper.is_error || typeof wrapper.result !== "string") {
          return reject(new Error(`Claude returned an error: ${wrapper.result ?? stdout}`));
        }
        resolve(wrapper.result);
      } catch {
        reject(new Error(`Could not read the reply from the claude command:\n${stdout}`));
      }
    });

    // The prompt goes in through standard input, so long notes are no problem.
    child.stdin.end(prompt);
  });
}

/** Pulls the JSON object out of Claude's reply, even if it is wrapped in ```json fences. */
export function extractJson<T>(text: string): T {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error(`Expected JSON from Claude but got:\n${text}`);
  }
  return JSON.parse(text.slice(start, end + 1)) as T;
}
