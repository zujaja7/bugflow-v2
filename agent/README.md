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
│   └── types.ts     # The shape of a bug report
├── reports/         # Saved reports
├── package.json     # `npm start`, `npm run export-json`, `npm run typecheck`
└── tsconfig.json    # TypeScript settings (only used for type checking)
```

## Troubleshooting

| Problem | Fix |
| ------- | --- |
| `Could not start the "claude" command` | Install Claude Code, or open a new terminal so it's on your PATH |
| `claude command failed … login` | Run `claude` once and log in, then retry |
| `SyntaxError` / `Unknown file extension ".ts"` | Your Node is too old. Upgrade to 22.18+ |
| `Claude did not answer in time` | Network was slow. Just run it again |

To check the code for type errors after editing it: `npm run typecheck`
(uses the TypeScript already installed in the repo root).
