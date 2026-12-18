# canvas-lines-and-detail measurements (CV-25.4)

The default view's pan (Optimized view off, 500 tables, the PF-01.4 pan scenario) measured on CI by part 4 on 2026-12-18, for its budgets by #694's rule (D3). Read from the `performance` job's own log (`gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<job>/logs`), the `CV-25.4` test's lines `Optimized view off, 500 tables at <zoom>%`.

## Runs

| Run | Attempt | Job | Commit | Date | Job result |
|---|---|---|---|---|---|
| 50228939146 | 1 | 154915096040 | `6d1ac2f8` (measuring stage: every budget 10000 ms and 1.0) | 2026-12-18 05:10 to 05:14 UTC | passed (11 tests) |

Measuring stopped after this first attempt: its 15% pan is already past the plan's stop rule (a task over 200 ms), so the owner decides before more runs (Code step 4).

## Measured

| Zoom | Tables drawn | Elements and text nodes under the tables | Dropped | fps | Long tasks | Longest task | Longest frame |
|---|---|---|---|---|---|---|---|
| 100% | 20 | 760 and 1,241 | 0.0% | 60 | 0 | 0 ms | 17 ms |
| 35% | 130 | 4,940 and 8,061 | 1.8% | 59 | 0 | 0 ms | 33 ms |
| 15% | 360 | 13,667 and 22,303 | 43.5% | 34 | 14 | 430 ms | 417 ms |

- At 15% the 7 long animation frames spent 300 ms in the page's `mousemove` handler (the pan stroke, the Svelte Flow viewport update), plus 130 ms rendering and 96 ms style and layout; the longest frame was 204 ms (136 ms blocking).
- The same job's PF-01.4 pans with Optimized view on, at 500 tables: 0 long tasks and 0.0% dropped at every zoom; at 15% they draw 320 tables with 3,517 elements and 1,280 text nodes under them (name-only cards), about a quarter of the elements and a seventeenth of the text nodes of the default view.

## Budgets by #694's rule

Not set. With one attempt: 100% and 35% would take 50 ms (no long task; the PF-01.4 default) and 0.02 or the PF-01.4 0.1 share; 15% would need at least 475 ms (430 ms plus 10%, up to the next 5 ms) and 0.48 (43.5% plus 10%), past the plan's limits of 200 ms and 50%.

## Sources

- CI run 50228939146, job 154915096040 (its own log).
