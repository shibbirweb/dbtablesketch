# Part 1: measure and set the 2,000-table 15% budgets

## Goal

The 2,000-table pans at 15% zoom get their own long-task and dropped-frame budgets, set by D1 from the worst numbers CI measured for them, so the `performance` job stops failing first attempts on slow runners; every other scenario keeps 50 ms and its dropped-frame share (PF-01.4, PF-01.5 as reworded).

## Read first

1. This plan's README (Rules, D1).
2. `docs/plans/acceptance/07-platform.md`, PF-01.4 and PF-01.5 (as reworded).
3. `performance-budgets.json` (the `canvas` block and its part of `$comment`) and `scripts/performance-budgets.test.ts`.
4. `apps/web/tests/performance/canvas-speed.spec.ts` lines 1 to 20 and `checkBudgets` (lines ~69 to 115).
5. #694's body and last comment (`gh issue view 694 --comments`), and `docs/plans/archive/canvas-speed-margin/findings.md` sections M7 and M8 (headings only, and their result tables).

## Known facts

1. The budgets today: `canvas.longestTaskMilliseconds` 50 for every scenario, `droppedFrameShareByTableCount` `{ "500": 0.1, "2000": 0.2, "5000": 0.2 }`, `panZooms` `[1, 0.35, 0.15]`, `attemptsPerScenario` 2. `checkBudgets` reads them per table count only.
2. The job prints one line per scenario and zoom: `2000 tables at 15%: <attempt>; <attempt>` with `longest <n> ms` and `<n>% dropped` in each attempt, in the `Canvas speed within the budgets` step of the `performance` job (CI workflow). Passing runs print the same lines, so every run that measured canvas speed gives numbers; runs that printed `No canvas changes` measured nothing.
3. Recent misses seen by the adviser on 2026-12-17: longest tasks 51 to 68 ms, dropped 10% to 24% at 2,000 tables 15%; #694 names up to 80 ms and 24.6%.
4. PF-03.1 (the 1 MB import) also misses on slow runners; it is not part of this plan (the owner chose #694 only).

## Code

Files: new `docs/plans/tasks/canvas-budget-2000/measurements.md`, `performance-budgets.json`, `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/canvas-speed.spec.ts`, this README.

1. Measure (no code yet): list the last 30 or more CI runs whose `performance` job measured canvas speed (`gh run list --workflow CI --limit 200 --json databaseId,headBranch,createdAt`, then each run's `performance` job log, every attempt of the run: `gh run view <run> --job <job> --log` and `gh api .../actions/runs/<run>/attempts/<n>/jobs` for re-runs). From each, take every `2000 tables at 15%` line of the three 2,000-table scenarios (PF-01.4 pan, PF-01.5 lasso, PF-01.5 presentation) and each attempt's longest task and dropped share. Keep the scratch script and raw lines in `~/prefetch/dbtablesketch/canvas-budget-2000/`.
2. `measurements.md`: the window (first and last run, dates, count), a table per scenario with the worst, the 95th percentile and the median of the longest task and the dropped share, the same numbers for 2,000 tables at 35% and 100% and for 500 tables at 15% (to show they stay within today's budgets), and the budgets D1 gives (worst plus about 10%, tasks rounded up to the next 5 ms, shares to the next whole percent). If the 35% or 100% numbers at 2,000 tables also miss often, say so and stop with `Part 1 blocked:` (the owner chose 15% only).
3. `performance-budgets.json`: keep every existing key; add `"budgetsByTableCountAndZoom": { "2000": { "0.15": { "longestTaskMilliseconds": <D1>, "droppedFrameShare": <D1> } } }` (or a clearer name), and add to `$comment` what it is, that it comes from `docs/plans/archive/canvas-budget-2000/measurements.md` (the path after the fold) and #694, and that only the owner widens it.
4. `canvas-speed.spec.ts`: one small function, `budgetFor(tableCount, zoom)`, returning `{ longestTaskMilliseconds, droppedFrameShare }` from the override when there is one, else today's values; `checkBudgets` uses it per zoom, and the failure message names the budget of the zoom that missed. Update the header comment's "No task may take over 50 ms" sentence to name the exception.
5. `scripts/performance-budgets.test.ts`: a test that the override exists only for 2,000 tables at 15%, that its numbers are above the defaults (otherwise it would tighten), and that the defaults are still 50 ms and `{ 500: 0.1, 2000: 0.2, 5000: 0.2 }`; name it `test("PF-01.4 ...")`.
6. D2 (2026-12-18): add the same override for 2,000 tables at 35% (`"0.35"`: 80 ms by D1's rule, `droppedFrameShare` 0.2), update the test (the overrides exist only for 2,000 tables at 15% and 35%) and the `$comment`. When CI on the head commit passes (every check, CodeQL included; say whether `performance` passed on its first attempt), end the part; part 2 writes the pull request description and marks it ready.

## Steps

1. `git pull` on `fix/canvas-budget-2000`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/performance-budgets.test.ts`, `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `measurements.md` holds the CI numbers, the 2,000-table 15% budgets follow D1, the 35% override follows D2, the budgets test passes and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (the numbers, whether `performance` passed on its first attempt).
