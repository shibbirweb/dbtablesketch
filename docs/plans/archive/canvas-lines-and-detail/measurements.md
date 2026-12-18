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

## Part 5: what the default view's 15% pan costs (D4)

Traced on CI by the CV-25.4 test (`defaultViewTraceVariants`): after the budgeted attempts, one more 500-table pan at 15% per variant with a browser trace saved; traced numbers include the profiler's cost, so they rank causes and are not budget numbers. Each line: dropped share, long tasks, longest task, and what the longest task spent its time on.

### T1. First trace: rows, lines and containment (commit `82398407`, run 50233720985, job 154930152376)

Budgeted attempt in the same job: 49.6% dropped, 20 long tasks, longest 444 ms (100%: 0.0%; 35%: 4.9%, no long task).

| Variant | Dropped | Long tasks | Longest task | The longest task |
|---|---|---|---|---|
| baseline | 57.3% | 25 | 578 ms | Layerize 449 ms, script 38 ms, Paint 32 ms, hit test 26 ms (1,163 elements styled) |
| cards-contained (`contain: layout style paint` on every node) | 31.3% | 12 | 232 ms | Layerize 138 ms, script 47 ms |
| lines-hidden (the edges not rendered) | 46.9% | 19 | 458 ms | Layerize 373 ms |
| rows-hidden (the column rows not rendered) | 12.1% | 4 | 67 ms (one 221 ms V8 interrupt task outside the frames) | no frame over 67 ms; Paint 9 ms and Layerize 4 ms in a typical task |

- The long tasks are not script: the browser's layer update (`Layerize`) on the frames that mount tables at the view's edge takes most of them, and its cost follows the column rows. The lines add little.
- Each full table has 3 rows here, each with two connection dots (Svelte Flow handles, `position: absolute`, `transform: translate(-50%, -50%)`, `opacity: 0` until hover) inside a `position: relative` row, plus two hidden header anchors with the same transform: about 8 transformed handles per table, 2,900 at 360 tables. T2 splits the rows' cost among those.

### T2. The rows part by part (commit `ee700198`, run 50234864795, job 154933781174)

A slower runner than T1 (budgeted attempt at 15%: 56.7% dropped, 14 long tasks, longest 768 ms; 35%: 8.5%, longest 52 ms; 100%: 0.0%). Whole pan per trace (read with the canvas-speed-margin task's `read-trace.ts`), main thread busy share and the biggest kinds of work, in ms over the about 4.1 to 5.1 s pan:

| Variant | Dropped | Longest frame task | Busy | Layerize | Script | Paint | Hit test | Style |
|---|---|---|---|---|---|---|---|---|
| baseline | 66.3% | 902 ms | 89% | 1,762 | 910 | 485 | 435 | 306 |
| dots-without-transform | 57.1% | 593 ms | 88% | 1,156 | 861 | 577 | 412 | 314 |
| dots-hidden-not-transparent (opacity 1, visibility hidden) | 49.6% | 209 ms | 83% | 673 | 843 | 593 | 273 | 315 |
| dots-removed (`display: none`) | 46.2% | 203 ms | 82% | 694 | 849 | 592 | 202 | 287 |
| rows-not-positioned (`position: static`) | 49.4% | 242 ms | 83% | 693 | 845 | 606 | 452 | 318 |
| row-icons-removed | 50.4% | 346 ms | 85% | 847 | 851 | 507 | 451 | 302 |

(The 287 to 300 ms `V8.InvokeApiInterruptCallbacks` task some variants list as their longest is the profiler starting, outside the pan.)

- The see-through resting dots (`opacity: 0`) and the positioned rows that hold them each take the layer update from about 1,760 to about 690 ms; the dots' transforms about 600 ms. So a resting dot that is left out of the drawing and an unpositioned row remove most of `Layerize`.
- Script (about 850 ms, all Svelte mounting the tables and lines that enter the view) is the same in every variant. The CPU profile of the baseline: the table nodes 458 ms (their rows 315 ms: Svelte Flow's `Handle` components for the dots 173 ms and the header anchors 48 ms, Lucide icon components 127 ms), the lines 112 ms.

### F1. Resting dots and handles, inline icons (part 5's first fix)

- Svelte Flow's `Handle` components only on the table under the pointer or a selected one (`table-node.svelte`, `hasHandleComponents`); every other full table draws the dots as plain elements without the `source` class (`plainDot`), which Svelte Flow never measures, so lines keep the handles the node is given.
- A resting dot (see-through, table not hovered) is `display: none`, and a row holding one is `position: static` (`canvas-view.svelte`); computed opacity stays 0, so CV-07.1 and CV-19.1 read the same.
- The key icons and the header's chevron are inline SVG in the shared `table-card.svelte`, with the icon components' own attributes, classes and shapes (restored to the components in F3 to bisect a parity difference, inline again in F4).
- T3 measures it.

### T3. F1 measured (commit `758da6c7`, run of job 154940144334)

Budgeted attempts: 100% 0.0% dropped, 35% 0.0%, 15% 11.7% (53 fps), no long task at any zoom, longest frame 34 ms at 15%. PF-01.4 to PF-01.6 (Optimized view on): 0.0% to 1.4% dropped, no long task. Traced at 15%:

| Variant | Dropped | Longest task | Busy | Paint | Layerize | Script | Style | Hit test |
|---|---|---|---|---|---|---|---|---|
| baseline | 17.0% | 78 ms | 66% | 623 | 527 | 348 | 192 | 174 |
| nodes-ignore-pointer | 13.5% | 64 ms | 60% | 609 | 353 | 319 | 164 | 187 |
| cards-layout-contained (`contain: layout style`) | 18.4% | 88 ms | 65% | 604 | 484 | 358 | 213 | 182 |
| lines-removed | 10.9% | 73 ms | 61% | 598 | 463 | 355 | 111 | 151 |

- Svelte mounting fell from about 860 to 306 ms per pan (the table nodes 458 to 60 ms). What is left is spread out: the whole document repaints on every drawn frame (89 `Paint #document` events, about 7 ms each), the layer update (about 6 ms a frame), mounting at the view's edge, and hover as cards slide under the pointer.
- F1 failed the 50% parity comparisons (CV-19.4 and CV-02.3, both themes): the line ends at the tables' sides moved by about a pixel, since tables without Svelte Flow's handles took their ends from the handles the node is given, not from the measured dots, whose rounding the design preview shares. 100% passed.

### F2. Plain dots measured as handles

- The plain dots and header anchors carry the `source` class and the handle data (`data-handleid`, `data-handlepos`), so Svelte Flow measures them as it measured the handles and the lines end where they did.
- A resting dot is `visibility: hidden` instead of `display: none` (T2: as cheap as removing it), so it keeps its box for that measuring; the rows stay positioned. T4 measures it, with variants for the resting dots removed and the rows not positioned.

### T4. F2 measured (commit `3cbe09d0`, performance job 154946488423)

A slower runner (PF-01.4 2,000 tables at 15%: up to 8.3% dropped, against 1.4% in T3). Budgeted: 100% 0.0%, 35% 0.5%, 15% 29.1% with tasks up to 117 ms. Traced at 15%: baseline 36.5% (busy 77%: Paint 684, Layerize 599, script 530, hit test 330, style 250 ms), resting-dots-removed 36.3%, resting-rows-not-positioned 36.4%, lines-removed 34.7%. So `visibility: hidden` costs the same as removing the resting dots, the rows' positioning no longer matters, and Svelte Flow measuring the plain dots is small (`getBoundingClientRect` 36 ms, `getHandleBounds` 10 ms per pan); every kind of work is 10 to 20% above T3, as the slower runner's other pans are.

- F2 fixed the line ends: the online shop and dot grid comparisons at 50% pass. One comparison still fails, the Blog at 50% (both themes): table `posts` (about 470 pixels, also 487 in F1), where the text of the rows from `flags` down is rasterized half a pixel lower than on the preview, the row backgrounds in place. F3 bisects: the icon components restored, the rest of F1 and F2 kept.

### T5. F3, the icon components restored (commit `674297be`, performance job 154952156658, parity job 154952156792)

- The Blog at 50% fails the same way (`posts`: 467 pixels), so the inline icons are not the cause; the difference comes from the plain dots (or their anchors) on the real canvas, though every resting dot is hidden in the comparison on both pages.
- A slow runner again: 15% budgeted 38.1% dropped, tasks up to 213 ms; traced baseline 47.4%, resting-dots-removed 46.8%, resting-rows-not-positioned 48.6%, lines-removed 42.0%.

### F4. Svelte Flow's handles on every full table again

- The plain dots are dropped: every full table mounts Svelte Flow's handles as before part 5 (`table-node.svelte` as at `ee700198`), so the real canvas's markup is the one that matched the preview.
- Kept: a resting dot is `visibility: hidden` (T2 and T4: as cheap as removing it; the 100% comparisons passed with it in F1 and F2) and the inline icons (back from F3). T6 measures it.

### T6. F4 measured (commit `4cd7049f`, performance job 154956923873, parity job 154956923795)

- Budgeted: 100% 0.0%, 35% 0.0%, 15% 23.9% with tasks up to 95 ms (PF-01.4 2,000 tables at 15%: 0.5% to 5.3%, a middling runner). Traced at 15%: baseline 31.1% (longest 126 ms), resting-dots-painted 53.4% (longest 599 ms), lines-removed 27.2%. Not painting the resting dots is the biggest single fix.
- The Blog at 50% still fails the same way (`posts` 467 pixels; `people` 251, the `users` rows with an attribute badge). F3 and F4 differ in everything but the resting-dots rule, which both have, so that rule is the cause, though the comparison hides those dots on both pages. The comparison's notes say on Linux the preview's see-through dots change how a row with an attribute badge is rasterized, and that each table's layer keeps the raster scale it was first drawn at until a repaint; the 100% comparisons pass with the rule (F1, F2, F4).

### F5. Resting dots unpainted below 50%, plain dots again

- The rule applies below 50% only (`restingDotsUnpaintedBelowZoom` in `canvas-geometry.ts`, the `resting-dots-unpainted` class on the canvas): there many full tables are in view and the dots' cost shows; from 50% up few tables are in view and the dots stay painted see-through, as on the preview, where the 50% and 100% comparisons run.
- F2's plain dots are back (measured as handles; F2's online shop and dot grid comparisons passed with them), with the inline icons. T7 measures it.

### T7. F5 measured (commit `d5713d91`, performance job 154962174229; every other check passed)

- Budgeted: 100% 0.0%, 35% 0.5%, 15% 20.1% dropped with tasks up to 72 ms (PF-01.4 2,000 tables at 15%: 0.5% to 2.2%). Every e2e and parity shard passed, the Blog at 50% too.
- Traced at 15% (pan about 3.9 s): baseline 27.9% dropped, busy 72% (Paint 608, Layerize 585, script 437, hit test 255, style 195, gc 129 ms), longest task 93 ms; resting-dots-painted 43.9%, longest 467 ms (Layerize 1,191); lines-removed 24.2%, longest 90 ms. The document repaints on 74 frames of the pan (608 ms, about 8 ms each).

### Where part 5 stops (Code step 4, D4)

| Commit | 15% dropped | 15% longest task | 35% | 100% | Runner (PF-01.4 2,000 at 15%) |
|---|---|---|---|---|---|
| `6d1ac2f8` (part 4) | 43.5% | 430 ms | 1.8% | 0.0% | |
| `82398407` (T1, before any fix) | 49.6% | 444 ms | 4.9% | 0.0% | |
| `ee700198` (T2, before any fix) | 56.7% | 768 ms | 8.5%, 52 ms | 0.0% | |
| `758da6c7` (F1) | 11.7% | none over 50 ms | 0.0% | 0.0% | 0.0% to 1.4% |
| `3cbe09d0` (F2) | 29.1% | 117 ms | 0.5% | 0.0% | up to 8.3% |
| `674297be` (F3) | 38.1% | 213 ms | 2.7% | 0.0% | |
| `4cd7049f` (F4) | 23.9% | 95 ms | 0.0% | 0.0% | 0.5% to 5.3% |
| `d5713d91` (F5, kept) | 20.1% | 72 ms | 0.5% | 0.0% | 0.5% to 2.2% |

- 100% and 35% are within PF-01.4's 500-table budgets (50 ms, 10%) on every run since F1. 15% is not: 11.7% to 29% dropped and tasks of 72 to 117 ms on the runs with the kept fixes, varying with the runner.
- The main costs part 4 measured are gone: the `mousemove` frames that mounted full tables (script about 860 to 310 ms per traced pan) and the layer updates of 430 to 900 ms when they mounted (resting dots and their handles).
- What is left is spread over every frame, not in a few long tasks: the whole document repaints on each drawn pan frame (about 600 ms of Paint and 600 ms of `Layerize` per pan with 360 full tables), the tables and lines mounting at the view's edge (about 440 ms of script), and hit testing and hover as cards slide under the pointer (about 250 ms; the nodes-ignore-pointer variant took 3.5 points off in T3). Removing the lines takes about 4 points (T3, T7).
- The next step for 15% would be the per-frame document repaint, which needs the moving content on a compositor layer while it pans; #694's M5 tried a layer hint and removed it (each time the hint came and went the whole layer was rastered again). That is a design choice for the owner (D4).

## Default view budgets (part 6, D6)

Measured on part 5's head `97441a0f` (no code change since `d5713d91`): CI run 50245121447, its performance job re-run until 10 attempts had their CV-25.4 lines (none was lost or cancelled). Jobs, in attempt order: 154967350458, 155033091512, 155037568805, 155041796152, 155046040628, 155050319552, 155054530090, 155058331411, 155062653779, 155066969430. Each job panned 500 tables once per zoom with Optimized view off; the default view's own trace at 15% was still on in these runs (removed in part 6).

| Zoom | Longest task worst | p95 | median | Dropped worst | p95 | median |
|---|---|---|---|---|---|---|
| 100% | 0 ms | 0 ms | 0 ms | 0.0% | 0.0% | 0.0% |
| 35% | 0 ms | 0 ms | 0 ms | 3.6% | 3.6% | 0.0% |
| 15% | 123 ms | 123 ms | 108 ms | 37.3% | 37.3% | 27.2% |

A longest task of 0 ms means no task passed 50 ms. With 10 runs the p95 is the worst run.

- 15% per run, longest task: 89, 123, 108, 123, 95, 119, 72, 114, 116, 54 ms; dropped: 24.2, 37.3, 28.2, 30.6, 25.6, 36.8, 19.9, 30.5, 27.2, 12.6%.
- 35% per run, dropped: 0, 3.6, 0, 0.5, 0, 3.6, 0, 0, 0.5, 0%.
- The rule (D6): worst plus about 10%, tasks up to the next 5 ms, shares up to the next percent, never below PF-01.4's 500-table defaults of 50 ms and 0.1 (the adviser's correction to D6, since a worst of 0 ms would make a 0 ms budget that fails on any long task).
- Budgets first set from the 10 runs in `performance-budgets.json` `canvas.defaultViewBudgetsByZoom` (15%'s task budget replaced after the 11th run, below): 100% 50 ms and 0.1 (the floor; the rule gives 0 ms and 0); 35% 50 ms and 0.1 (the floor; the rule gives 0 ms and 0.04); 15% 140 ms and 0.42 (123 ms times 1.1 is 135.3, up to 140; 37.3% times 1.1 is 41.0%, up to 42%).
- No worst run is past part 6's stop (200 ms or 50%, D4).

### The 11th run and the 15% task budget again (head `c0e792d5`, performance job 155072351712)

The first run at the budgets above missed 15%'s task budget of 140 ms on both of its measurements; every other zoom and share passed.

| Run | Zoom | First measurement | Second measurement | Budget then |
|---|---|---|---|---|
| 11 | 100% | 0 ms, 0.0% | | 50 ms, 0.1 |
| 11 | 35% | 0 ms, 3.1% | | 50 ms, 0.1 |
| 11 | 15% | 142 ms, 36.6% | 143 ms, 34.9% | 140 ms, 0.42 |

- A budget that fails on the 11th run is the flaky check #694 removed, so the adviser had D6's rule applied again over every measured run, these two measurements included (D6): 15%'s worst task is now 143 ms, plus 10% is 157.3, up to the next 5 ms is 160 ms; its worst share is still 37.3%, so 0.42 stays. 100% and 35% stay at 50 ms and 0.1. This is the owner's rule on more data, not a new widening.
- Budgets now in `performance-budgets.json`: 100% 50 ms and 0.1; 35% 50 ms and 0.1; 15% 160 ms and 0.42.
- This head no longer traces the 15% pan; the trace ran after the budgeted measurements, so it did not change them.

## Sources

- CI run 50228939146, job 154915096040 (its own log).
- CI run 50233720985, job 154930152376 (part 5, T1).
- CI run 50234864795, job 154933781174 (part 5, T2).
- CI performance job 154940144334 and parity jobs on `758da6c7` (part 5, T3).
- CI performance job 154946488423 and parity job 154946488536 on `3cbe09d0` (part 5, T4).
- CI performance job 154952156658 and parity job 154952156792 on `674297be` (part 5, T5).
- CI performance job 154956923873 and parity job 154956923795 on `4cd7049f` (part 5, T6).
- CI performance job 154962174229 and every check on `d5713d91` (part 5, T7).
- Trace reading: the canvas-speed-margin task's `read-trace.ts` and `paint-events.ts` (copied to `~/prefetch/dbtablesketch/canvas-lines-and-detail/trace-scripts/`).
- CI run 50245121447 on `97441a0f`, performance jobs 154967350458 to 155066969430 (part 6, the 10 budget runs).
- CI performance job 155072351712 on `c0e792d5` (part 6, the 11th run).
