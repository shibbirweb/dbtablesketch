# Part 6: the default view's budgets from CI, ready

## Goal

The default view's speed check (CV-25.4) gets real budgets from 10 CI runs by #694's rule, replacing the measuring stage's, and the pull request is ready.

## Read first

1. This plan's README (Rules, D3, D4, Handoff: what part 5 left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25.4.
3. `docs/plans/tasks/canvas-lines-and-detail/measurements.md`.
4. `performance-budgets.json` (the `canvas` block and its `$comment`), `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/canvas-speed.spec.ts` (the CV-25.4 test), and part 4's saved budgets test patch in `~/prefetch/dbtablesketch/canvas-lines-and-detail/`.

## Known facts

1. D6: budget the default view as the code is now, at 100%, 35% and 15%, from 10 CI runs by #694's rule (worst plus about 10%, tasks up to the next 5 ms, shares up to the next percent). Stop with `Part 6 blocked:` only if a zoom's worst run is past 200 ms or 50% dropped. No speed work in this part.
2. Part 5's head `97441a0f` passed every check (55). Its performance job already prints the CV-25.4 lines (`Optimized view off, 500 tables at <zoom>%: ...`), with the measuring stage's budgets in `performance-budgets.json` `canvas.defaultViewBudgetsByZoom` (10000 ms and 1 at `"1"`, `"0.35"`, `"0.15"`).
3. Part 5's numbers on its kept fixes: 100% 0.0% dropped; 35% 0.0% to 0.5%; 15% 11.7% to 29.1% dropped with tasks up to about 117 ms, depending on the runner. A budget near 130 ms and 0.33 at 15% is expected; the 10 runs decide.
4. Part 4's tools in `~/prefetch/dbtablesketch/canvas-lines-and-detail/` still apply: `scripts/measure-runs.ts <run id> 10` (waits for the run, saves each performance job's log to `logs/`, re-runs only the performance job until 10 attempts are measured, writes `measured-jobs.json`), `scripts/summarize-default-view.ts` (prints per zoom the worst, p95, median and the budgets by the rule), `scripts/wait-check.sh <sha> <check>`, and `draft-cv-25-4-budgets-test.patch` (the budgets test for `scripts/performance-budgets.test.ts`). Delete the old `measured-jobs.json` and `logs/` first, or move them to `runs/part-4/`, so only this part's runs are counted.
5. The CV-25.4 check traces its 15% pan after the budgeted attempts on CI (`traceVariantsAt` with `defaultViewTraceVariants`, part 5). The trace is no longer needed and only lengthens the performance job.

## Code

1. Measure on part 5's head, no new commit first: `gh run list --branch feat/canvas-lines-and-detail --workflow CI --json databaseId,headSha` gives the CI run of `97441a0f`; run `bun ~/prefetch/dbtablesketch/canvas-lines-and-detail/scripts/measure-runs.ts <run id> 10` in the background (it takes a few hours; a cancelled or lost attempt is re-run, not counted). If the run's own first attempt is not a performance job with CV-25.4 lines, stop and say so.
2. `bun .../scripts/summarize-default-view.ts`. If a zoom's worst is past 200 ms or 50%, end with `Part 6 blocked:` and the numbers (D4, D6).
3. `performance-budgets.json`: replace each `defaultViewBudgetsByZoom` entry with the summary's budgets (`longestTaskMilliseconds` a whole number of ms, `droppedFrameShare` such as `0.33`). In `$comment`, replace the sentence that starts `defaultViewBudgetsByZoom (CV-25.4): TEMPORARY MEASURING STAGE` with: `defaultViewBudgetsByZoom (CV-25.4): the default view (Optimized view off, every row at every zoom), 500 tables panned at 100%, 35% and 15%, with long-task and dropped-frame budgets set from the worst of 10 CI runs plus about 10% (docs/plans/archive/canvas-lines-and-detail/measurements.md, the owner's choice on 2026-12-18, D6); only the owner widens them.`
4. `scripts/performance-budgets.test.ts`: `git apply` the draft patch (adapt by hand if it no longer applies); it checks the three zooms, the 220 ms and 0.55 ceilings and the two `$comment` texts above. `bun test scripts/performance-budgets.test.ts`.
5. `apps/web/tests/performance/canvas-speed.spec.ts`: the CV-25.4 check's `traceVariantsAt` returns `[]`; remove `defaultViewTracedZoom` and `defaultViewTraceVariants` from `canvas-speed-pages.ts` and the imports, and the header comment's "on CI its 15% pan is traced too" clause. Keep `traceVariantsAt` on `BudgetCheck` (the PF-01.4 check still uses it).
6. `measurements.md`: a section "Default view budgets (part 6, D6)" with the run id, the 10 job ids, per zoom the worst, p95 and median of longest task and dropped share, and the budgets set. Paths in it and in `$comment` say `docs/plans/archive/canvas-lines-and-detail/` (the adviser moves the folder at the fold).
7. Commit (`test:[#827] ...`) with README Status and Handoff, push, and wait for every check on the new head. A performance miss at a new budget is not widened by this part: report it in Handoff and stop.
8. When every check passes: `gh pr edit 832 --body-file <file>` with a body listing the six parts' results (#828 to #831, #833, #834), CV-03.3 and CV-25.1 to CV-25.4, the default view's budgets and the Test plan as plain bullets; no "Closes" line, no checkboxes. Then `gh pr ready 832`.

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/performance-budgets.test.ts`, `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.4 budgets come from 10 CI runs, the budgets test passes, every check on the head commit passes and the pull request is ready.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
