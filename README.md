# BugFlow

**Track issues, organize fixes, ship cleaner releases.**

[![CI](https://github.com/zujaja7/bugflow-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/zujaja7/bugflow-v2/actions/workflows/ci.yml)

A bug tracker built from scratch in React + TypeScript by a Software QA Engineer, to practise test automation and CI end to end: unit tests, Playwright end-to-end tests, and a GitHub Actions pipeline that runs them on every push.

---

## Live Demo

[bugflow-v2.vercel.app](https://bugflow-v2.vercel.app)

---

## Features

- **Create bugs** — title, description, severity, priority, status, estimate
- **Edit bugs** — modal pre-fills with existing data and updates in place
- **Delete bugs** — removes bugs from the list instantly
- **Search** — real-time filtering by title and description
- **Filter** — filter by severity, priority, and status simultaneously
- **Sort** — most recently updated bug appears first
- **Persist** — bugs are saved to localStorage and survive page refresh
- **Stats** — live bug counts by status in the Overview panel
- **Reset filters** — clears search and filter selections
- **Import** — adds bugs from BugFlow Agent JSON files (status New); skips bugs already in the list and never changes existing ones
- **Responsive UI** — works on mobile and desktop

---

## Tech Stack

| Layer       | Technology                 |
| ----------- | -------------------------- |
| Frontend    | React                      |
| Language    | TypeScript                 |
| Build tool  | Vite                       |
| Styling     | CSS (custom, no framework) |
| Persistence | localStorage               |
| Testing     | Vitest (unit), Playwright (E2E) |
| CI          | GitHub Actions             |
| Deployment  | Vercel                     |

---

## Project Structure

```text
src/
├── App.tsx          # Main component — state, handlers, layout
├── BugCard.tsx      # Reusable bug card component
├── types.ts         # TypeScript interfaces and union types
├── dateUtils.ts     # Timestamp formatting utilities
├── options.ts       # Shared dropdown option values
├── importBugs.ts    # Import rules for agent JSON files
├── App.css          # App styling
└── main.tsx         # Entry point
```

---

## Run Locally

```bash
git clone https://github.com/zujaja7/bugflow-v2
cd bugflow-v2
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

---

## Testing

This project has two layers of tests.

**Unit tests (Vitest):** 16 tests: timestamp formatting in `src/dateUtils.ts`, and the import rules in `src/importBugs.ts`.

```bash
npm test -- --run
```

**End-to-end tests (Playwright):** 9 tests, written with a page object (`tests/Pages/BugPage.ts`), covering:

- Create a bug
- Validate the mandatory fields
- Delete a bug
- Edit a bug
- Search a bug
- Filter bugs
- Reset the filters
- Show empty state in case of no matching bugs
- Import agent bug files (and skip ones already imported)

Tests run automatically via CI on every push.

Run end-to-end tests:

```bash
npx playwright test
```

Run production build:

```bash
npm run build
```

Test reports are available as artifacts in GitHub Actions after each run.

---

## CI/CD

GitHub Actions runs the build, the Vitest unit tests and the Playwright end-to-end tests on every push and pull request. The Playwright HTML report is saved as a build artifact for 30 days.

---

## What This Project Practises

- Testing at two levels (unit and end-to-end), with each end-to-end test starting from a cleared `localStorage`
- Page object pattern for readable, maintainable Playwright tests
- A CI pipeline that blocks a broken build or failing test before it reaches `main`

---

_Built by Zujaja Hanif, Software QA Engineer._
