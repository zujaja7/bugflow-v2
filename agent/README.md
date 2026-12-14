# BugFlow Agent (part 1)

Type a rough bug note → get a proper bug report, saved as a Markdown file.

```text
"edit bug doesnt save severity sometimes"
        │
        ▼
 1. Claude checks what key facts are missing
 2. You answer up to 3 short questions (Enter skips one)
 3. Claude writes the report and checks earlier reports for duplicates
 4. Report is printed and saved to agent/reports/
```

Every report has: **title, steps to reproduce, expected result, actual result,
environment, severity, possible duplicates**, plus a short "Still unknown" list
and your original note at the bottom.

## What you need

- **Node.js 22.18 or newer.** Check with `node --version`. Node runs the
  TypeScript files directly, so there is **nothing to install** (no `npm install`).
- **Claude Code**, logged in. Check with `claude --version`. The agent runs
  `claude -p` (print mode) behind the scenes, so it uses your Claude login,
  not an API key.

## How to run it

From the repo root:

```bash
cd agent
npm start
```

It asks you to describe the bug. Or put the note straight on the command line:

```bash
npm start -- "search box ignores lowercase text"
```

(The `--` tells npm that the rest is for the agent, not for npm.)

Each run takes about 20–60 seconds, because Claude is called twice.

## Where reports go

`agent/reports/`, one file per report, named by date, time and title, e.g.
`2026-12-14-1855-bug-edit-severity-change-sometimes-not-saved.md`.
Existing files are never overwritten.

Each report is saved twice, with the same name:

- `.md`: the readable report.
- `.json`: the same bug in the BugFlow app's own format, for the app's **Import** button.

Reports are ignored by git (see `agent/.gitignore`), so they stay on your
machine and won't be committed.

## Getting reports into the BugFlow app

1. Run the app (`npm run dev` in the repo root) and click **Import**, next to **+ New Bug**.
2. Pick one or more `.json` files from `agent/reports/`.
3. Each one is added as a new bug with status **New**. A message says how many
   were added and skipped. A file is skipped if that bug is already in the list
   (even if you've since edited it), or if it isn't a valid bug file.
   Existing bugs are never changed or deleted.

Priority and estimate are left empty for you to fill in.

### Reports saved before JSON files existed

```bash
npm run export-json            # makes a .json for every report that doesn't have one
npm run export-json -- --force # remakes all of them
```

## Part 2: trying to reproduce the bug

After a report is saved, the agent tries the bug in a real (hidden) Chrome
browser and adds a **Reproduction** section to the report with one verdict:
**reproduced**, **not reproduced** or **unsure**, plus a one-line reason.

How it works:

1. **The app is started if needed.** If `http://localhost:5173` already shows
   BugFlow (e.g. you ran `npm run dev`), it's reused and left running.
   Otherwise the agent starts it and stops it again afterwards.
2. **A fresh, empty browser is opened.** It has none of your real bugs (those
   live in your own browser), and the agent refuses to run if it finds any.
   It can only reach `localhost`; every other address is blocked.
3. **Claude plans the steps.** It's shown the report and the real page, and
   replies with a short list of steps, such as "click", "type", "choose" and
   "check". Claude never writes code that runs on your computer. The agent
   carries out each step with Playwright and takes a screenshot after it.
4. **Checks decide the verdict.**
   - *Symptom* checks look for the bug's "Actual result". All seen →
     reproduced. None seen → not reproduced. Some → unsure.
   - *Control* checks prove the setup worked and the selectors find real
     things, so a "nothing found" symptom can't pass by accident.
   - If the app clearly doesn't have the feature the report describes (e.g. a
     login), the verdict is **not reproduced** without running steps. If it
     can't be checked by a browser (e.g. needs a screen reader), it's **unsure**.
5. **Retries.** If a step can't be done or a control check fails, Claude sees
   the error and the page, and tries again. It stops after **3 attempts or 20
   browser steps**, whichever comes first. Then the verdict is **unsure**.

Its own test bugs are the only ones it creates, edits or deletes, and they
disappear with the test browser. No app code is changed.

### Commands

```bash
npm start -- "rough note"              # write the report, then try to reproduce it
npm start -- --no-repro "rough note"   # write the report only
npm run reproduce -- reports/<name>.md # (re)try an already-saved report
```

### What gets saved

`agent/runs/<report name>/` (ignored by git):

- `summary.md`: the verdict and every step with ✓/❌ and a screenshot link
- `attempt-N/plan.json`: the steps Claude planned
- `attempt-N/script.spec.ts`: the same steps as ordinary Playwright code, to read or reuse
- `attempt-N/step-NN-*.png`: a screenshot after each step

Running `reproduce` again on the same report replaces its old run folder and
its Reproduction section.

## How "possible duplicates" works

The BugFlow app keeps its bugs in the browser's localStorage, which this
terminal tool cannot read. So the agent compares each new bug with the
**reports it saved before** in `agent/reports/` (the 50 newest). Matches are
listed as links to those files.

## Severity scale

Same four levels as the BugFlow app:

| Severity | Meaning |
| -------- | ------- |
| Highest  | Crash, data loss, security problem, or a core feature fully blocked with no workaround |
| High     | A major feature is broken or shows wrong data; workaround is hard |
| Medium   | A feature is partly broken; an easy workaround exists |
| Low      | Cosmetic issue, typo, or minor UI problem |

Claude suggests the severity and gives a one-line reason. Review it before filing.

## Files

```text
agent/
├── src/
│   ├── index.ts     # The main flow: get note → ask questions → write report → save
│   ├── claude.ts    # Runs `claude -p` and reads its reply
│   ├── prompts.ts   # The instructions sent to Claude (edit these to change its behaviour)
│   ├── reports.ts   # Loads earlier reports, builds the Markdown, saves .md and .json
│   ├── export-json.ts # `npm run export-json`: JSON for older reports
│   ├── reproduce.ts   # Part 2: attempts, retries and the verdict
│   ├── reproduce-cli.ts # `npm run reproduce`
│   ├── browser-steps.ts # The allowed browser steps, run with Playwright
│   ├── app-server.ts  # Starts the app on localhost:5173 if it isn't running
│   └── types.ts     # The shape of a bug report
├── reports/         # Saved reports
├── runs/            # Reproduction screenshots and steps
├── known-defects.md # Bugs in the v0-buggy tag (don't fix)
├── package.json     # `npm start`, `npm run reproduce`, `npm run export-json`, `npm run typecheck`
└── tsconfig.json    # TypeScript settings (only used for type checking)
```

## Troubleshooting

| Problem | Fix |
| ------- | --- |
| `Could not start the "claude" command` | Install Claude Code, or open a new terminal so it's on your PATH |
| `claude command failed … login` | Run `claude` once and log in, then retry |
| `SyntaxError` / `Unknown file extension ".ts"` | Your Node is too old. Upgrade to 22.18+ |
| `Claude did not answer in time` | Network was slow. Just run it again |
| `The app could not start` | Something else is using port 5173. Close it, or run `npm run dev` yourself |
| `Executable doesn't exist` (browser) | Run `npx playwright install chromium` in the repo root |

To check the code for type errors after editing it: `npm run typecheck`
(uses the TypeScript already installed in the repo root).
