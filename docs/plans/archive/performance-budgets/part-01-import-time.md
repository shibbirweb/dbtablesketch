# Part 1: Import time

## Goal

`import.milliseconds` (1000) in `performance-budgets.json`, and a performance test named PF-03.1 that times a 1 MB SQL import through the real editor's import dialog and fails over that budget, with the numbers measured on CI.

## Read first

- `README.md` (rules, decisions) and Handoff.
- `docs/plans/acceptance/07-platform.md` lines 59 to 64 (PF-03).
- `performance-budgets.json` (the `import` entry and `$comment`).
- `apps/web/tests/performance/import-speed.spec.ts` (all of it, about 200 lines).

## Known facts

- (2026-12-11, adviser) `import-speed.spec.ts` reads `performance-budgets.json` (`:14` to `:20`, `ImportBudget = { sqlBytes, longestTaskMilliseconds, attempts }`), generates a 1 MiB PostgreSQL file (`generateSql`), and in `importOnce` (`:131` to `:163`) opens the online shop on the real page, presses Ctrl/Cmd+I, chooses the file, waits for `[data-import-counts]` to show the table count, clicks Import, waits for the dialog to close and the status bar's table count. Its one test (`:165`) is CR-02.2 (no main-thread task over 50 ms); it may measure once more on a fresh page.
- (2026-12-11, adviser) The performance suite runs only in CI, in the `performance` job (`.github/workflows/ci.yml`, `bun run test:performance`, `apps/web/playwright.performance.config.ts`), on canvas, core and performance-test changes; its JUnit report is `performance-junit.xml`.
- (2026-12-11, adviser) The `ci/playwright-ubuntu-24-04` pull request (#549) moves that job to `ubuntu-24.04`; if `develop` has it when you start, nothing changes for this part.

## Code

Files: `performance-budgets.json`, `apps/web/tests/performance/import-speed.spec.ts`.

1. `performance-budgets.json`: `"import": { ..., "milliseconds": 1000 }`; extend `$comment`'s import sentence: PF-03.1, the time from choosing the file until the dialog shows the counts, plus the time from clicking Import until the status bar counts the imported tables (the user's own click between them is not counted).

2. `import-speed.spec.ts`: `ImportBudget` gains `milliseconds`. `importOnce` returns `{ longTasks, importMilliseconds }`, timing in the page with `performance.now()` (read through `page.evaluate` right before `setFiles` and right after the counts appear; again right before the Import click and right after the status bar count), so Playwright's own polling delay stays small: poll with `expect(...).toPass` or `waitForFunction` on the status bar text rather than a long `expect` timeout loop if the measured span turns out dominated by polling (check the numbers first).

3. A second test in the same file, titled `PF-03.1 importing a 1 MB SQL file takes under ${budget.milliseconds} ms`, with its own attempts loop as the CR-02.2 test has (a fresh context per attempt, stop at the first attempt within budget), printing and attaching every attempt's milliseconds. Keep the CR-02.2 test as it is (each criterion keeps a test titled with its ID). Record the `performance` job's time in Handoff; past about 4 minutes, say so for the adviser.

4. Push and read the `performance` job log: the printed milliseconds per attempt. If the import misses 1000 ms, do not raise the budget: profile where the time goes (the parse, the counts, the apply, the editor taking in the change; the long task recorder's entries help), write the numbers and the slow step in Handoff and end with `Part 1 blocked: import takes N ms on CI` for the adviser.

Local checks: `bun run check` (the performance suite never runs on the laptop).

## Steps

1. `git pull` on `feat/performance-budgets`.
2. Follow the Code section.
3. Local checks: `bun run check`.
4. Commit (`test:[#258] ...`), push, wait for every check on the commit (the `performance` job above all) and fix what this part broke.
5. Tick this part in Status, rewrite Handoff (with the measured milliseconds), commit and push.

## Done when

- The PF-03.1 import test passes on CI within `import.milliseconds`, or the part is blocked with the numbers.
- CI passes on the head commit.

## Review before ending

- The budget is read from `performance-budgets.json`, not written in the test.
- Tick this part in README Status and rewrite README Handoff.
