# canvas-budget-2000 measurements (#694)

The numbers the 2,000-table budgets at 15% zoom come from (D1), read from CI's `performance` job logs (the `Canvas speed within the budgets` step) by part 1 on 2026-12-17.

## Window

- Every attempt of the last 200 runs of the CI workflow (`gh run list --workflow CI --limit 200`): 257 `performance` jobs, 33 cancelled, 2 skipped, 50 measured nothing (`No canvas changes`).
- Measured: 172 `performance` job attempts in 119 runs on 9 branches (`develop` and pull requests), first run 49765771765 (2026-12-16 09:36 UTC), last run 50110034852 (2026-12-17 17:09 UTC). 125 passed, 47 failed; of the 119 first attempts, 35 failed.
- Each job attempt's own log (`gh api repos/<repo>/actions/jobs/<job>/logs`). `gh run view --job <job> --log` is not used: it returns the run's latest attempt for every attempt, which hides the failed first attempts.
- Every budgeted attempt counts, passing and failing alike: the first attempt of every scenario (172 each) and the second one a miss starts. The traced measurements (`traced ... (not budgeted)`) are left out, since no budget reads them.
- Longest task is the longest main-thread task over 50 ms the page saw (0 when there was none); dropped is the share of dropped frames in percent. 95th percentile and median are over every attempt. "Failed the job" counts job attempts where both attempts of the scenario missed.

## 2,000 tables at 15% zoom

| Scenario | Attempts | Longest task worst (ms) | 95th percentile | Median | Dropped worst (%) | 95th percentile | Median | First attempts over today's budgets | Failed the job |
|---|---|---|---|---|---|---|---|---|---|
| PF-01.4 pan | 178 | 96 | 0 | 0 | 15.5 | 12.1 | 1.8 | 6 of 172 | 0 |
| PF-01.5 lasso, then pan | 218 | 67 | 62 | 0 | 22.4 | 17.2 | 6.7 | 46 of 172 | 40 |
| PF-01.5 presentation pan | 217 | 87 | 67 | 0 | 12.8 | 9.4 | 3.1 | 45 of 172 | 28 |

- Worst of the three: a 96 ms task (the PF-01.4 pan, run 49786244994; the next worst are 87, 83 and 78 ms) and 22.4% dropped (the lasso, run 50034248231).

## The other zooms and 500 tables, against today's budgets (50 ms; 20% dropped at 2,000, 10% at 500)

| Tables | Zoom | Scenario | Attempts | Longest task worst (ms) | 95th percentile | Median | Dropped worst (%) | 95th percentile | Median | First attempts over today's budgets | Failed the job |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2,000 | 35% | pan | 172 | 0 | 0 | 0 | 5.3 | 1.8 | 0 | 0 of 172 | 0 |
| 2,000 | 35% | lasso | 172 | 50 | 0 | 0 | 5.2 | 2.7 | 0 | 0 of 172 | 0 |
| 2,000 | 35% | presentation | 192 | 70 | 56 | 0 | 10.4 | 9 | 2.2 | 20 of 172 | 9 |
| 2,000 | 100% | pan | 172 | 0 | 0 | 0 | 0.5 | 0 | 0 | 0 of 172 | 0 |
| 2,000 | 100% | lasso | 172 | 0 | 0 | 0 | 0.5 | 0 | 0 | 0 of 172 | 0 |
| 2,000 | 100% | presentation | 172 | 0 | 0 | 0 | 0.5 | 0 | 0 | 0 of 172 | 0 |
| 500 | 15% | pan | 172 | 0 | 0 | 0 | 0.5 | 0 | 0 | 0 of 172 | 0 |
| 500 | 15% | lasso | 173 | 58 | 0 | 0 | 3.1 | 1.5 | 0 | 1 of 172 | 0 |
| 500 | 15% | presentation | 172 | 0 | 0 | 0 | 2.3 | 0.9 | 0.5 | 0 of 172 | 0 |
| 500 | 35% | presentation | 176 | 56 | 50 | 0 | 8.4 | 6.7 | 0.9 | 4 of 172 | 1 |

- 2,000 tables at 100% and 500 tables at 15% stay within today's budgets (one 58 ms lasso task at 500 tables, passed on its second attempt).
- **2,000 tables at 35%, presentation, also misses often**: 20 of 172 first attempts had a task of 51 to 70 ms (dropped at most 10.4%, within 20%), and it failed the job 9 times (runs 50106802525, 50034248231, 50025587752, 50022276488, 50000208042 attempt 3, 49911240838 attempt 2, 49905124925, 49889340914 attempt 2, 49874817574). About half the first-attempt miss rate of each 15% scenario. The owner chose on 2026-12-18 to give it its own long-task budget by D1's rule too (D2, below).

## Budgets set by D1 and D2

Worst plus about 10%, tasks rounded up to the next 5 ms, shares to the next whole percent; one budget per zoom for all three 2,000-table scenarios:

| Zoom | Budget | Worst measured | Plus 10% | Set |
|---|---|---|---|---|
| 15% (D1) | Longest task | 96 ms | 105.6 ms | 110 ms |
| 15% (D1) | Dropped frames | 22.4% | 24.6% | 25% (0.25) |
| 35% (D2) | Longest task | 70 ms | 77 ms | 80 ms |
| 35% (D2) | Dropped frames | 10.4% | not widened | 20% (0.2, as before; it never missed) |

Without the one 96 ms pan the 15% task budget would be 100 ms (87 ms plus 10%); D1 counts every attempt, so it is 110 ms.

## What the budgets would have changed in the window

| Budgets | Job attempts failing on a canvas budget | Failing on PF-03.1 (1 MB import) | Failing at all | First attempts failing |
|---|---|---|---|---|
| Today's | 44 of 172 | 37 of 172 | 47 of 172 | 35 of 119 |
| 2,000 at 15% widened only | 9 of 172 | 37 of 172 | 39 of 172 | 29 of 119 |
| 2,000 at 15% and 35% widened (D1, D2, set) | 1 of 172 | 37 of 172 | 37 of 172 | 29 of 119 |

- The canvas failures drop from 44 to 1 job attempt with the budgets set; the one left is the 500-table 35% presentation pan (56 ms, run 50034248231), which also failed on PF-03.1.
- PF-03.1, the 1 MB import over 1000 ms, failed 29 of the 119 first attempts on its own or alongside the canvas, so the `performance` job keeps failing about one first attempt in four until its budget is set too (D3, part 2).

## Sources

- CI runs of `shibbirweb/dbtablesketch`, workflow CI, runs 49765771765 to 50110034852, the `performance` job of every attempt.
- The scratch scripts and raw logs: `~/prefetch/dbtablesketch/canvas-budget-2000/` (`scripts/collect-jobs.ts`, `scripts/fetch-and-parse.ts`, `scripts/summarize.ts`, `measurements.json`, `logs/`).
