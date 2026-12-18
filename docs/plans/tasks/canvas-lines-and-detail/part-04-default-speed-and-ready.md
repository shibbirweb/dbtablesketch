# Part 4: the default view's speed budget, ready

## Goal

A speed check for the default view (Optimized view off): a scripted pan of 500 tables at 100%, 35% and 15% within budgets of its own in `performance-budgets.json`, set from its CI measurements by #694's rule (D3); the CHANGELOG lines (the line fix, the default full tables, the Optimized view switch); the pull request description and `gh pr ready` (CV-25.4).

## Read first

1. This plan's README (Rules, D3, Handoff: what part 3 left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25.4 and `07-platform.md` PF-01.4.
3. `performance-budgets.json` (the `canvas` block, `budgetsByTableCountAndZoom` and its `$comment` part) and `scripts/performance-budgets.test.ts`.
4. `apps/web/tests/performance/canvas-speed.spec.ts` (`budgetFor`, `checkBudgets`) and `canvas-speed-pages.ts` (`measurePan` at ~751, its `withOptimizedView` since part 3).
5. `docs/plans/archive/canvas-budget-2000/measurements.md` (how #694's budgets were measured: each attempt's own log through the jobs API, the worst plus about 10%) and its scratch scripts in `~/prefetch/dbtablesketch/canvas-budget-2000/scripts/` (reuse them).
6. `CHANGELOG.md` (`[Unreleased]`).

## Known facts

1. Since part 3 every speed scenario switches Optimized view on (D3); the default view (off) has no speed check yet. With it off, the 500 tables are drawn in full at every zoom (no levels, no rectangles), so they cost more than the budgeted runs; the budget must come from measurements (D3), not from the 50 ms and 10% defaults.
2. No run has measured the default view yet, so this part makes the measurements itself on CI.

## Code

Files: `apps/web/tests/performance/canvas-speed-pages.ts`, `canvas-speed.spec.ts` (or a new `canvas-default-view-speed.spec.ts`), `performance-budgets.json`, `scripts/performance-budgets.test.ts`, new `docs/plans/tasks/canvas-lines-and-detail/measurements.md`, `CHANGELOG.md`, this README.

1. `measurePan` gets an `isOptimizedViewOn` option (default true, so PF-01.4 to PF-01.6 stay as they are).
2. A new test `CV-25.4 with Optimized view off, panning 500 tables at 100%, 35% and 15% stays within the default view's budgets`: the PF-01.4 pan scenario with the switch off, each zoom measured like `checkBudgets` (one more attempt when it misses), its budgets read from a new `canvas.defaultViewBudgetsByZoom` (or a clearer name) `{ "1": {...}, "0.35": {...}, "0.15": {...} }`, each `{ longestTaskMilliseconds, droppedFrameShare }`.
3. Measure first: push the test with budgets that cannot fail (a clearly named measuring stage, for example every budget 10000 ms and 1.0, with a comment that it is temporary), then run the `performance` job at least 10 times on that commit (the first run and `gh run rerun <run> --job <performance job id>` one at a time, each attempt's own log through the jobs API). From every `500 tables at <zoom>%` line of the CV-25.4 test take each attempt's longest task and dropped share.
4. `measurements.md`: the runs (ids, count, dates), per zoom the worst, the 95th percentile and the median, and the budgets #694's rule gives (worst plus about 10%, tasks rounded up to the next 5 ms, shares to the next whole percent). Then set those budgets in `performance-budgets.json`, add the `$comment` part (what it is, where the numbers come from: `docs/plans/archive/canvas-lines-and-detail/measurements.md`, only the owner widens it), and a `test("CV-25.4 ...")` in `scripts/performance-budgets.test.ts` (the default view's budgets exist for 100%, 35% and 15% and the PF-01.4 defaults are unchanged). If the worst task at any zoom is above 200 ms or the worst dropped share above 50%, stop with `Part 4 blocked:` (the default view would be too slow to budget; the owner decides).
5. `CHANGELOG.md`, `[Unreleased]`: under Fixed, a relationship line that crosses the view stays drawn even when both its tables are out of view; under Changed, tables keep every row at every zoom; under Added, Preferences has a View section with an Optimized view switch (off by default) that hides table rows when zoomed out for very large diagrams, and the self-hosted server's editor now has Preferences for it.
6. When CI on the head commit passes (every check, CodeQL included), rewrite the pull request #832's description (the two problems the owner found, the fixes, D1 to D3, the new budgets and where they come from, a plain bullet test plan, no closing keyword for #3 or #827, no AI references) and `gh pr ready 832`.

## Steps


1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.4 check passes in CI with its budgets set from measurements and the pull request is ready and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
