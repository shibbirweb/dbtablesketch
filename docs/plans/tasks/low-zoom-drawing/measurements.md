# Low zoom measurements

The `performance` job's numbers for panning at low zoom (part 1), with the PF-01.4 and PF-01.5
rows at 2,000 tables and 15% from the same run for comparison. Budgets (`performance-budgets.json`):
no task over 50 ms, and at most 20% dropped frames at 2,000 tables (the PF-01.4 budget for the
largest table count; also used here for 5,000).

## Run 48528974344 on `4c5ff0e` (CI passed)

| Tables | Zoom | Drawn tables | Dropped | fps | Long tasks | Longest task | Within budget |
|---|---|---|---|---|---|---|---|
| 5,000 | 15% | 507 | 8.9% | 55 | 1 | 61 ms | no (task over 50 ms) |
| 5,000 | 12% | 687 | 10.9% | 53 | 2 | 107 ms | no (task over 50 ms) |
| 5,000 | 10% | 820 | 15.1% | 51 | 5 | 81 ms | no (task over 50 ms) |
| 2,000 | 10% | 821 | 11.6% | 53 | 4 | 61 ms | no (task over 50 ms) |
| 2,000 | 15% (PF-01.4) | 507 | 3.0% | 58 | 0 | 0 ms | yes |
| 2,000 | 15% (PF-01.5, lasso) | 547 | 6.1% | 56 | 0 | 0 ms | yes |

## The same scenarios in the other runs on this branch

The numbers vary from run to run, so the earlier runs are listed too.

| Run, commit | 5,000 at 15% | 5,000 at 12% | 5,000 at 10% | 2,000 at 10% |
|---|---|---|---|---|
| 48527269477, `46acc4d` (first run with the fix) | 507 drawn, 0.4%, 0 long tasks: within | 687 drawn, 2.7%, longest 51 ms: over | 820 drawn, 5.3%, longest 78 ms: over | 821 drawn, 1.3%, 0 long tasks: within |
| 48522722319, `80bb07d` | not measured (bug below) | not measured | not measured | 821 drawn, 8.6%, longest 56 ms: over |
| 48521436581, `81659fb` | not measured | not measured | not measured | 821 drawn, 4.7%, longest 52 ms: over |
| 48519565117, `197738f` | not measured | not measured | not measured | 821 drawn, 4.3%, longest 50 ms: at the budget |

The PF-01.4 and PF-01.5 rows at 2,000 tables and 15% (507 and 547 drawn) were within the budgets
in all five runs (0 long tasks). No scenario came near the dropped frames budget (at most 15.1%);
every miss is a task over 50 ms.

## Bug found and fixed first (D6)

Before `46acc4d`, a 5,000-table diagram opened at x 0, y 0, 100% instead of its saved view, and the
stored view was overwritten with that, so the first three runs could not measure 5,000 tables.
Cause: the canvas's viewport report effect (`canvas-view.svelte`) saved Svelte Flow's first view
300 ms after mount; a 5,000-table index loads slower than that, so the restore read back the
default. Fixed in `46acc4d`; test `apps/web/tests/e2e/canvas-large-saved-view.spec.ts`.

## Proposed

- Cut-off zoom: 15%. The highest zoom that fails is 15% (5,000 tables, 61 ms in run 48528974344),
  already a whole percent; 12% and 10% fail in every run that measured them. The rectangles
  drawing applies below 15% (zoom under 0.15), so the PF-01.4 and PF-01.5 scenarios at exactly 15%
  (within the budgets in every run) keep drawing table nodes.
- Table count: 500 tables in view. The lowest count of drawn tables in a failing scenario is 507
  (5,000 tables at 15%), rounded down to a hundred. The design preview's samples (17 tables or
  fewer) stay far under it.
