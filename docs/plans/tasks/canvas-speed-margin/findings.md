# Findings: PF-01.5 at 2,000 tables, 15% zoom (#694)

Part 1 measures, parts 2 and 3 add what changed and its measured effect. Budgets: no task over
50 ms, at most 20% dropped frames at 2,000 tables, two attempts per scenario
(`performance-budgets.json`).

## M1. Ten failed first attempts before this task (part 1, step 1)

Source: the first attempt of the `performance` job in CI runs 49032544694, 49024928560,
49023660526, 49020417593, 49006845865, 49000882533, 48998132361, 48992974343, 48981046848 and
48977214171 (2026-12-11 to 2026-12-12, on `develop` and feature branches; the canvas code was the
same in all of them: the same chunk names `3.DnRzk-_W.js` and `Ba8Tw2Q3.js`). The artifacts had
expired; the numbers come from the logs. Mined with a Bun script in
`~/prefetch/dbtablesketch/canvas-speed-margin/scripts/mine-logs.ts` (not committed).

Every scenario at 2,000 tables and 15%, every attempt:

| Scenario | Tables drawn | Attempts | Missed | Dropped frames | Over 20% dropped | Task over 50 ms | Longest task |
|---|---|---|---|---|---|---|---|
| pan (PF-01.4) | 448 | 11 | 1 | 2.7% to 17.0% | 0 | 1 | 57 ms |
| lasso then pan (PF-01.5) | 498 | 19 | 17 | 6.3% to 24.6% | 12 | 17 | 77 ms |
| presentation pan (PF-01.5) | 826 | 18 | 15 | 1.8% to 15.9% | 0 | 15 | 118 ms |

- The lasso scenario misses on both budgets: its dropped frames sit at the 20% line (12 of 19
  attempts over it) and nearly every attempt has one to five tasks of 51 to 77 ms. The lasso
  itself is fine (its longest frame gap is 33 ms in every attempt): the misses are in the pan
  after it, with the selected tables, groups, notes, hand-shaped lines, enums and badges.
- The presentation scenario never misses on dropped frames (16% at most) but almost always has
  tasks of 51 to 118 ms. It draws the most tables (826: presenting hides the panels, so the view
  is larger). It also missed 4 times at 35% (54 to 60 ms), always with the same script as the
  longest.
- The plain pan, on the same 2,000 tables without the PF-01.5 features, passed 10 of 11 times.
- Run 49024928560 passed all three on the first attempt with 1.8% to 6.3% dropped, so a fast
  runner passes with room; the margin is what the slower runners lack.

Scripts in the long animation frames (over 50 ms), summed over every attempt above:

| Scenario | Script (invoker, function, file:position) | Long frames | Total |
|---|---|---|---|
| presentation | `Worker.onmessage n` at `Ba8Tw2Q3.js:4093` | 16 | 628 ms |
| presentation | `DOMWindow.onmousemove (anonymous)` at `3.DnRzk-_W.js:64331` | 13 | 216 ms |
| lasso | `Worker.onmessage n` at `Ba8Tw2Q3.js:4093` | 7 | 207 ms |
| lasso | `DOMWindow.onmousemove (anonymous)` at `3.DnRzk-_W.js:64331` | 11 | 148 ms |
| presentation | `FrameRequestCallback (anonymous)` | 1 | 53 ms |

- `Worker.onmessage` is the main thread receiving the core worker's answer
  (`core/worker-transport.ts`); during a pan the canvas asks the core for the tables in the new
  view (`viewport.set`, `features/canvas/canvas-view.svelte:336`), so this script is applying the
  answer, including the Svelte updates that mount and unmount table nodes. The longest single one
  was 82 ms (presentation).
- `DOMWindow.onmousemove` in the canvas page's chunk is the pan's pointer handler, which moves the
  view (5 to 29 ms per long frame).
- Several long frames have render or style and layout time of 30 to 44 ms with almost no script
  (lasso attempts): style recalculation and layout of the mounted tables (about 5,900 elements
  and 2,500 text nodes under the tables in the lasso scenario, 9,100 and 3,700 in presentation).
- Some long tasks have no long animation frame with a script at all (for example presentation in
  run 49006845865: a 57 ms task, frames with no script and 1 ms of render), which points at work
  outside script and rendering (garbage collection or browser work); the traces of M2 tell.

## M2. Five CI runs on this branch, with traces (part 1, steps 2 and 3)

Each run's `performance` job measures every scenario as before (the budgeted attempts), then
measures each 2,000-table scenario at 15% once more with a browser trace (D4). The traces are
read with `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/read-trace.ts` (not committed):
main-thread self time by kind for the pan (the four strokes, 3.7 s; the profiler's start task of
160 to 320 ms at the trace's start is left out), and the sampling profile mapped to source with
the build's own hidden source maps (D3; from run 2 on).

Budgeted first attempts at 2,000 tables and 15% (dropped frames, longest task):

| Run (attempt) | Head | pan | lasso | presentation | Job |
|---|---|---|---|---|---|
| 49046285150 (1) | d3725c4 | 1.3%, none | 3.2%, none | 0.5%, none | passed |
| 49047364175 (1) | e19c928 | 0.9%, none | 5.0%, none | 0.9%, none | passed |
| 49047364175 (2) | e19c928 | 1.8%, none | 5.8%, none | 0.9%, none | passed |
| 49047364175 (3) | e19c928 | 5.7%, none | 10.4%, 58 ms (second attempt 8.6%, none) | 2.2%, none | passed |
| 49047364175 (4) | e19c928 | 8.4%, none | 14.3%, none | 1.3%, none | passed (presentation at 35% needed its second attempt: a 56 ms task) |

Every job passed, so none of the five first attempts failed; runs 4 and 5 each needed one
second attempt. The same commit (e19c928, runs 2 to 5) ran on runners of different speed: the
lasso pan's main thread was busy 57% to 73% of the pan. The two misses recorded no long animation
frame with a script, so the traces are the only attribution.

Traced measurement, the pan's main thread as a share of its wall time:

| Run (attempt) | Scenario | Busy | Paint and composite (Layerize, Paint, Commit ms) | Script | Style | Layout | Hit test | GC | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|---|---|---|
| 49046285150 (1) | pan | 54.5% | 26.5% (597, 152, 194) | 11.0% | 5.6% | 2.4% | 2.7% | 2.4% | 0, 28 ms |
| 49046285150 (1) | lasso | 63.4% | 33.8% (711, 235, 280) | 12.4% | 5.6% | 2.4% | 3.0% | 2.1% | 5, 48 ms |
| 49046285150 (1) | presentation | 47.3% | 19.7% (539, 159, 7) | 10.2% | 2.2% | 2.2% | 4.1% | 3.5% | 5, 33 ms |
| 49047364175 (1) | pan | 52.2% | 24.8% (580, 135, 170) | 11.1% | 5.8% | 2.3% | 2.5% | 2.0% | 0, 28 ms |
| 49047364175 (1) | lasso | 56.7% | 28.0% (629, 206, 166) | 12.1% | 5.0% | 2.2% | 3.0% | 2.6% | 3, 43 ms |
| 49047364175 (1) | presentation | 43.4% | 19.4% (524, 159, 13) | 9.8% | 2.1% | 2.2% | 4.2% | 1.7% | 3, 35 ms |
| 49047364175 (2) | pan | 55.5% | 26.3% (577, 156, 208) | 12.1% | 5.8% | 2.7% | 2.7% | 1.8% | 0, 30 ms |
| 49047364175 (2) | lasso | 63.9% | 32.4% (670, 248, 268) | 13.2% | 5.7% | 2.7% | 3.4% | 2.5% | 5, 47 ms |
| 49047364175 (2) | presentation | 49.6% | 19.8% (539, 182, 7) | 11.0% | 2.4% | 2.6% | 4.9% | 3.0% | 6, 92 ms |
| 49047364175 (3) | pan | 67.0% | 30.6% (697, 206, 241) | 13.8% | 7.0% | 2.9% | 4.4% | 3.0% | 12, 39 ms |
| 49047364175 (3) | lasso | 72.8% | 37.2% (844, 313, 284) | 14.5% | 6.7% | 2.7% | 4.2% | 2.5% | 24, 62 ms |
| 49047364175 (3) | presentation | 52.7% | 21.0% (569, 207, 9) | 12.4% | 2.7% | 2.6% | 6.9% | 2.0% | 17, 51 ms |
| 49047364175 (4) | pan | 70.3% | 32.1% (740, 219, 246) | 14.8% | 8.2% | 2.9% | 4.1% | 2.7% | 16, 49 ms |
| 49047364175 (4) | lasso | 72.8% | 36.4% (766, 301, 294) | 14.7% | 6.7% | 3.0% | 4.7% | 2.7% | 27, 67 ms |
| 49047364175 (4) | presentation | 55.9% | 19.9% (531, 192, 9) | 12.8% | 3.2% | 2.7% | 6.5% | 4.6% | 15, 52 ms |

A share of the pan's wall time is also the share of every 16.7 ms frame's budget it takes on
average: in run 49047364175 (4), the lasso pan spends 6.1 ms of every frame on paint and
compositing alone.

What the traces show:

- Paint and compositing on every frame. Svelte Flow's viewport (`.svelte-flow__viewport`:
  `transform-origin`, `z-index`, no `will-change`; nothing in the app's styles promotes it) is not
  a compositing layer of its own, so each pan step changes a transform inside the document's
  layer: the whole document repaints (the lasso trace of run 1 has 187 `Paint` events for the
  full 1600 by 1000 document in one pan, 286 ms) and `Layerize` and `Commit` rebuild the layer
  list from every paint chunk of about 5,900 to 9,100 table elements and 1,500 lines. That is
  13 to 22 ms in each pointermove frame on the slower runners. The minimap (a 200 by 160 SVG of
  all 2,000 tables under a `backdrop-blur` card, `canvas-ui/canvas-minimap.svelte:48`) repaints
  on every frame too (56 times, 34 ms in that pan).
- Script, by function (sampling profile, CI's own source maps, run 49047364175 (4), lasso pan):
  Svelte's effect flush 422 ms in total, of which Svelte Flow's `NodeWrapper` mounting table
  nodes 162 ms (`Table_collapsed_node` 80 ms); the core's answers arriving
  (`core/worker-transport.ts:33`, the message's deserialization) 31 ms;
  `isSameRenderData` and `render-cache.svelte.ts:57` 31 ms; `rowMiddleOf` 12 ms and
  `buildFlowElements` 10 ms (`flow-elements.ts`); garbage collector 106 ms. In the presentation
  pan: flush 335 ms, `NodeWrapper` 128 ms, worker-transport 36 ms, `plainLineFor` 17 ms,
  `getNodesInside` (Svelte Flow) 11 ms, garbage collector 181 ms.
- Mount bursts. After an answer, up to 150 new tables (`nodesPerBatch`,
  `canvas/canvas-view.svelte:158`) mount in one frame with their lines: one task then restyles
  about 2,000 to 2,600 elements (style 22 to 35 ms in that task). In M1 these are the long frames
  with 30 to 44 ms of style and layout and almost no script.
- Garbage collection. Usually 2% to 5% of the pan, but a major collection that traces the DOM
  heap can land in one task: 92 ms in run 49047364175 (2) presentation (64 ms of it collection,
  `V8.GC_MC_INCREMENTAL_EMBEDDER_TRACING` 34 ms), 52 ms in run 49047364175 (4). The garbage is
  the tables and lines unmounted as the view moves. This is the M1 long tasks with no script.
- Hit testing. Every pointer move hit-tests the document: 4% to 7% of the pan, highest in the
  presentation (826 tables mounted) although presenting sets `pointer-events: none` on the
  viewport's elements.

## M3. What the tasks over 30 ms are (part 1, step 3)

Every task over 30 ms in the traced measurements (the whole trace; for the lasso this includes
the Pan tool's click, which restyles every mounted table before the measured pan, D6 of the
steady pan plan), by what took most of it: garbage collection when it took 15 ms or more,
a mount burst when style took 15 ms or more, otherwise paint and compositing or script.

| Run | Scenario | Paint and composite first | Script first | Mount burst (style) | Garbage collection |
|---|---|---|---|---|---|
| 49046285150 (1) | lasso | 2 (32 ms) | 1 (33 ms) | 3 (39 ms) | 1 (48 ms) |
| 49046285150 (1) | presentation | 4 (33 ms) | 1 (32 ms) | 0 | 0 |
| 49047364175 (1) | lasso | 2 (35 ms) | 1 (35 ms) | 2 (42 ms) | 0 |
| 49047364175 (1) | presentation | 3 (34 ms) | 0 | 0 | 0 |
| 49047364175 (2) | lasso | 3 (47 ms) | 1 (34 ms) | 3 (46 ms) | 0 |
| 49047364175 (2) | presentation | 5 (38 ms) | 0 | 0 | 1 (92 ms) |
| 49047364175 (3) | pan | 7 (37 ms) | 2 (39 ms) | 1 (37 ms) | 2 (32 ms) |
| 49047364175 (3) | lasso | 20 (55 ms) | 3 (42 ms) | 3 (62 ms) | 0 |
| 49047364175 (3) | presentation | 17 (51 ms) | 0 | 0 | 0 |
| 49047364175 (4) | pan | 9 (39 ms) | 3 (38 ms) | 4 (49 ms) | 0 |
| 49047364175 (4) | lasso | 24 (66 ms) | 3 (38 ms) | 2 (52 ms) | 0 |
| 49047364175 (4) | presentation | 11 (47 ms) | 1 (48 ms) | 1 (40 ms) | 2 (52 ms) |

(count, longest in brackets; the plain pans of runs 1 to 3 had no task over 30 ms.)

On the slower runners almost every pointermove frame of the lasso and presentation pans takes
30 to 66 ms, and paint and compositing is the largest part of most of them. A runner 1.5 times
slower again (the M1 runs) pushes these frames over 50 ms and the frame gaps over the 20%
dropped share: M1's failures fit the same frames (their long frames were pointer moves and style bursts).

## M4. The causes, ranked, and what part 2 should change (part 1, step 4)

Ranked by their share of the pan's frame budget on the slower runners (runs 49047364175 (3) and
(4)) and by how many tasks over 30 ms they lead:

1. C1, full-document paint and compositing on every pan frame (lasso 36% to 37%, pan 31% to
   32%, presentation 20% to 21% of the frame budget; first in 20 to 24 of the lasso's tasks over
   30 ms and in 11 to 17 of the presentation's). Change: make the moving content a compositing
   layer of its own while the view moves, so a pan step that mounts nothing is a compositor-only
   transform change instead of a repaint and a new layer list: `will-change: transform` on
   `.svelte-flow__viewport` (Svelte Flow's viewport, styled from `canvas/canvas-view.svelte`)
   while a pan or wheel gesture runs, removed when the view stops, so the still canvas (and every
   pixel comparison) draws as today. Also check whether the minimap's moving view box and its
   `backdrop-blur` card force the full repaint; if so, keep the minimap's tables in a layer that
   does not repaint when only its view rectangle moves. Expected: paint and compositing per
   frame from 13 to 22 ms down to a few milliseconds outside the frames that mount tables; most
   tasks over 30 ms go, and the dropped share falls with them. Risk: a layer rastered at one
   scale and then zoomed can look soft, so the layer hint must not stay on through a zoom
   change; the parity tests (still screenshots) and the behavior tests must stay green.
2. C2, mount bursts (script: Svelte flush 335 to 422 ms per pan, `NodeWrapper` 128 to 162 ms;
   style 22 to 35 ms in single tasks; the longest pan and lasso tasks, 49 to 62 ms). Change: mount
   fewer tables per frame while a gesture runs (`nodesPerBatch`, `canvas/canvas-view.svelte:158`,
   150 now; for example 40 to 50 during a pan, 150 at rest), so the same mounting spreads over
   more frames. Expected: style per task under about 10 ms and the burst tasks under 30 ms on the
   slower runners. Risk: tables fill in later at the view's edge; the half screen of margin
   (`viewRectWithMargin`) hides most of it; the drawing progress label must keep its rules.
3. C3, garbage collection of unmounted tables (2% to 5%, but single tasks of 52 to 92 ms in two of
   five presentation traces). No direct change in part 2: C2 spreads the allocation and C1 does
   not touch it; part 3 measures whether these still appear. If they do, keeping tables mounted a
   little longer as they leave the view (less churn) is the next step.
4. C4, hit testing on every pointer move (4% to 7%). Not for part 2: it is spread evenly and
   never leads a long task.
5. C5, the core's answers on the main thread (deserialization 31 to 36 ms, render cache
   comparison about 30 ms, building the flow elements 20 to 30 ms per pan: 2% to 3%). Not for
   part 2: small, and it runs about ten times per pan, in the same frames as C2's mounting.

Runner noise: the same commit's lasso pan ranges from 57% to 73% main-thread busy between
runners, and from 3.2% to 14.3% dropped frames in the budgeted attempts. The traced measurement
adds the profiler's cost (its dropped share is 1 to 8 points above the budgeted attempt's), so
its numbers rank causes but are not budget numbers. None of the five runs failed: the misses of
M1 need a slower runner than any of these five, so part 3 must judge the margin from the
slowest runs, not from pass counts alone.

## M5. What part 2 changed and the measured effect (part 2)

### Step 1: a layer hint while the view pans (tried, removed)

Commit b3e3b63 set `will-change: transform` on `.svelte-flow__viewport` while the view panned at
one zoom (a class on the container, cleared 150 ms after the last view change). Run
49051889968, two performance attempts (jobs 150882876484 and 150885594076), both failed:

| Scenario | M2 (five runs) | Attempt 1 | Attempt 2 |
|---|---|---|---|
| 500 tables, presentation, 35% | passed every run | 24.1%, 8 long frames up to 71 ms | 28.2%, 4 long frames up to 73 ms |
| 2,000 tables, presentation, 35% | passed every run (one second attempt) | 30.6%, 11 long frames up to 81 ms | 29.1%, 6 long frames up to 64 ms |
| 500 tables, lasso, 35% | passed every run | 14.7%, one 50 ms task | 12.8% |
| 2,000 tables, lasso, 15% | 3.2% to 14.3% | 13.2% | 8.8% |
| 2,000 tables, presentation, 15% | 0.5% to 2.2% | 7.5%, one 59 ms task | 3.9% |

(dropped share of the budgeted first attempt; the 35% budgets are 10% at 500 tables and 20% at
2,000.) The new long frames have no blocking script and 4 to 8 ms of render: the time is spent
off the main thread, rastering the whole promoted layer each time the hint comes and again each
time it goes (four strokes, so up to eight such frames), which costs most at 35% where every
table draws its text.

The traces of attempt 1 (2,000 tables at 15%, against 49047364175 (4)) show why it also did not
help at 15%: raster tasks fell (pan 2,152 to 1,189 ms, lasso 2,391 to 1,447 ms) and Commit fell
(252 to 111 ms, 313 to 134 ms), but `Layerize` on the main thread did not (pan 741 to 700 ms in
196 frames, lasso 965 to 1,248 ms), and `#document` still repainted in about half the pan's
frames (122 full-document `Paint` events in the pan). Something in the document repaints on
every pan frame besides the moved content (the blueprint grid's `background-position` on the
container, the minimap's view rectangle at 200 by 160, and Svelte Flow mounting and unmounting
elements at the view's edge with `onlyRenderVisibleElements`), and each repaint makes the
compositor rebuild its layer list from every paint chunk, layer or not. So M4's C1 is not the
viewport's own transform: a layer hint cannot remove the per-frame `Layerize`. The hint was
removed (D5).

### Step 2: fewer new tables per frame while the view pans (kept for now, no clear effect)

Commit 48e83ce (the layer hint removed): `nodesPerBatchWhileMoving = 40` while the view pans at
one zoom, 150 at rest (`currentBatchSize()` in `canvas/canvas-view.svelte`, for both the "fits in
one go" check and each batch). Run 49053369360, three performance attempts (jobs 150887471568,
150890666002, 150892552298). Every other job on the commit passed, the parity shards included.

Budgeted first attempts at 2,000 tables and 15% (dropped share, longest task):

| Attempt | pan | lasso | presentation | Job |
|---|---|---|---|---|
| M2, five runs (before) | 0.9% to 8.4%, none | 3.2% to 14.3%, one 58 ms | 0.5% to 2.2%, none | passed (two second attempts) |
| 1 | 3.1%, none | 9.3%, none | 2.7%, none | passed |
| 2 | 6.2%, none | 12.4%, none | 4.0%, none | passed |
| 3 | 5.7%, none | 15.4%, 51 ms (second attempt 14.2%, 64 ms, one 104 ms frame with a 52 ms `Worker.onmessage` script) | 6.6%, none | failed (and PF-03.1, the known import near-flake: 1,031 ms) |
| 4 (run 49055508248 on bea2897, docs only, same code) | 15.0%, none | 23.3%, 71 ms (second attempt also failed) | 16.6%, 62 ms (second attempt also failed) | failed |

Traced measurement (not budgeted), same columns as M2:

| Attempt | Scenario | Busy | Paint and composite (Layerize, Paint, Commit ms) | Script | Style | GC | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|---|
| 1 | pan | 61.0% | 28.3% (635, 169, 229) | 12.6% | 6.3% | 2.7% | 5, 34 ms |
| 1 | lasso | 70.0% | 34.7% (774, 272, 256) | 14.2% | 6.1% | 2.5% | 16, 43 ms |
| 1 | presentation | 47.0% | 21.3% (558, 168, 42) | 10.8% | 2.4% | 1.6% | 7, 39 ms |
| 2 | pan | 69.2% | 34.5% (805, 186, 285) | 14.1% | 7.5% | 2.8% | 10, 40 ms |
| 2 | lasso | 75.7% | 38.6% (814, 268, 327) | 16.0% | 7.2% | 2.5% | 30, 75 ms |
| 2 | presentation | 53.8% | 23.4% (647, 192, 59) | 13.4% | 2.8% | 1.8% | 17, 57 ms |
| 3 | pan | 65.5% | 32.5% (736, 173, 302) | 14.1% | 7.2% | 1.8% | 15, 51 ms |
| 3 | lasso | 76.1% | 39.1% (865, 280, 382) | 15.1% | 6.8% | 3.5% | 27, 66 ms |
| 3 | presentation | 58.6% | 22.5% (620, 200, 48) | 14.2% | 3.0% | 3.9% | 25, 63 ms |

Against M2's slower runs (49047364175 (3) and (4), lasso busy 73%), attempts 2 and 3 ran on
runners as slow or slower (lasso busy 76%) and show the same per-frame costs: paint and
compositing 39% of the lasso pan, `Layerize` 814 to 865 ms, 27 to 30 tasks over 30 ms. Style
bursts are still there (attempt 2 lasso: one task styling 2,068 elements, 31 ms of style). A
likely reason: Svelte Flow draws only the nodes in view (`onlyRenderVisibleElements`), so a
table enters the page when the pan brings it into view, not when a batch adds it to `nodes`,
and the batch size barely changes what one frame mounts. The pan's full-document repaints are
unchanged too (`#document` `Paint` 131 times in attempt 2's pan against 123 in 49047364175 (4);
the minimap, node 9 at 200 by 160, 55 against 52).

### What part 2 leaves open

Neither Code step brings the 2,000-table 15% scenarios inside their budgets with margin: the
lasso pan failed in two of four runs with step 2's code, and the presentation pan in one. The per-frame
cost is the main thread's `Layerize` and `Commit` after a document repaint on every pan frame
(M5 step 1), not the viewport's transform. What repaints the document on each frame is the next
thing to find (the blueprint grid's `background-position` on the container, the minimap's view
rectangle, Svelte Flow mounting and unmounting nodes at the view's edge), and the per-frame
`Layerize` cost grows with every paint chunk in the page (about 5,900 to 9,100 table elements
and 1,500 lines at 15%). A second cause showed in attempt 3: a 52 ms `Worker.onmessage` script
(the core's answer arriving and the canvas rebuilding from it, C5) in one frame.

## M6. What repaints on every pan frame, and what part 3 changed (part 3)

### Step 1: traced variants (attribution, no app change)

Commit f4ce612 runs the traced measurement (D4, not budgeted) of each 2,000-table scenario at
15% three times: as the app is (baseline), with the blueprint grid off and its position pinned
(`grid-off`), and with the minimap hidden (`minimap-off`), each by a style tag the test adds
before it pans (`traceVariants` in `canvas-speed-pages.ts`).

Attempt 1: run 49057675742, job 150901773893, a fast runner (lasso busy 62%). Budgeted first
attempts at 15%: pan 0.9%, lasso 2.3%, presentation 2.8%, no long task; the job passed.

| Scenario | Variant | Busy | Layerize (events, ms) | Paint ms | Commit ms | `#document` paints | Container paints (node 20) | Minimap paints (node 9) | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|---|---|---|
| pan | baseline | 52.6% | 219, 560 | 136 | 193 | 124 | 73 | 73, 34.5 ms | 1, 30 ms |
| pan | grid-off | 50.2% | 218, 540 | 134 | 103 | 120 | 0 | 75, 35.9 ms | 2, 32 ms |
| pan | minimap-off | 51.2% | 218, 555 | 101 | 177 | 128 | 77 | 0 | 0, 29 ms |
| lasso | baseline | 61.9% | 285, 843 | 224 | 285 | | | | 4, 39 ms |
| lasso | grid-off | 59.4% | 285, 787 | 224 | 175 | | | | 4, 39 ms |
| lasso | minimap-off | 59.1% | 289, 793 | 180 | 244 | | | | 2, 56 ms |
| presentation | baseline | 46.9% | 219, 542 | 175 | 36 | | | | 4, 39 ms |
| presentation | grid-off | 45.2% | 216, 545 | 164 | 19 | | | | 4, 42 ms |
| presentation | minimap-off | 46.9% | 218, 589 | 168 | 43 | | | | 5, 55 ms |

(Busy, Layerize, Paint and Commit in the pan window from `read-trace.ts`; Layerize events and
paints by node from `count-events.ts` and `paint-events.ts` over the whole trace.)

What it shows:

- The grid repaints the canvas container (node 20, 1,600 by 1,000) on 73 of the pan's frames,
  each cheap (4 ms in all), but turning it off lowers Commit by 90 to 110 ms per pan (pan and
  lasso): the container's repainted layer goes to the compositor every time.
- The minimap repaints its whole 200 by 160 picture (2,000 table shapes) on 73 frames, 35 ms of
  Paint per pan; hiding it removes that and about 45 ms of Paint in the lasso.
- Neither removes the `#document` paint (120 to 128 per pan in every variant) or `Layerize`,
  which runs on every frame (about 219 per pan, 285 with the lasso), 540 to 843 ms. So neither
  suspect alone is the per-frame layer update. Since `Layerize` runs on more frames than any
  paint, the likely cause is the viewport's own transform: Svelte Flow moves
  `.svelte-flow__viewport` with a 2D transform that is not composited, which needs no repaint
  but makes the main thread rebuild the layer list from every paint chunk on every frame. Part
  2's hint (D5) composited it only while panning, so the hint's arrival and removal and the grid
  and minimap repaints kept the rebuild going. Attempt 2 adds the variants `viewport-layer`
  (`will-change: transform` on the viewport for the whole measurement) and `all-off` (grid off,
  minimap off and the viewport layer together).

Attempt 2: run 49058409877 (commit a60fdc4), job 150904231435, a middle runner (lasso busy
64%). Budgeted first attempts at 15%: pan 1.8%, lasso 10.0% with one 50 ms task (inside the
budget), presentation 2.2%; the job passed. Traced variants (pan window; Layerize events over
the whole trace):

| Scenario | Variant | Busy | Layerize (events, ms) | Paint ms | Commit ms | Tasks over 30 ms, longest | Dropped (traced) |
|---|---|---|---|---|---|---|---|
| pan | baseline | 56.5% | 212, 610 | 159 | 192 | 2, 37 ms | 5.0% |
| pan | grid-off | 56.2% | 217, 608 | 163 | 136 | 3, 45 ms | 3.6% |
| pan | minimap-off | 53.1% | 219, 584 | 115 | 157 | 0, 27 ms | 3.1% |
| pan | viewport-layer | 57.9% | 214, 615 | 251 | 126 | 9, 39 ms | 5.3% |
| pan | all-off | 52.0% | 220, 556 | 229 | 51 | 1, 37 ms | 1.4% |
| lasso | baseline | 63.7% | 279, 842 | 244 | 277 | 8, 44 ms | 10.4% |
| lasso | grid-off | 63.3% | 283, 864 | 246 | 213 | 5, 43 ms | 7.5% |
| lasso | minimap-off | 61.8% | 282, 830 | 204 | 211 | 7, 40 ms | 7.5% |
| lasso | viewport-layer | 65.9% | 280, 1,058 | 235 | 83 | 16, 44 ms | 9.6% |
| lasso | all-off | 62.6% | 286, 981 | 211 | 61 | 11, 55 ms | 6.1% |
| presentation | baseline | 52.0% | 220, 559 | 182 | 43 | 10, 51 ms | 4.4% |
| presentation | grid-off | 45.9% | 222, 565 | 180 | 30 | 4, 35 ms | 1.3% |
| presentation | minimap-off | 49.4% | 216, 547 | 160 | 36 | 7, 43 ms | 4.4% |
| presentation | viewport-layer | 54.4% | 213, 659 | 218 | 14 | 16, 51 ms | 7.0% |
| presentation | all-off | 52.1% | 221, 581 | 223 | 12 | 10, 39 ms | 3.1% |

What attempt 2 shows:

- The grid and the minimap confirm attempt 1: grid off lowers Commit by 55 to 65 ms per pan,
  minimap off lowers Paint by 40 ms; each lowers the traced dropped share in the pan and the
  lasso (lasso 10.4% to 7.5% for each).
- The viewport on a layer of its own does not remove `Layerize` either, and makes the lasso pan
  worse (`Layerize` 842 to 1,058 ms, 16 tasks over 30 ms, Paint up to 12 ms at a time: the
  promoted viewport's tiles paint as the pan reveals them). It is not a fix, alone or with the
  others, and is not used.
- With all three off, `Layerize` still runs on every frame (220 per pan, 3 to 4 ms each). The
  frames of that trace (`frame-events.ts` in the scripts folder) show the cause: on every frame
  Svelte's flush after the view change (rAF, then microtasks) changes the DOM, Blink runs
  `Layout`, a small `#document` paint (0.4 to 1.4 ms, a mounted table or the plain lines'
  svg), then `Layerize` over every paint chunk of the 900 or so tables in view. The layout and
  style invalidations come from Svelte inserting and removing elements of keyed lists
  (`svelte/.../blocks/each.js:724`, `reactivity/effects.js:582`: 79 layout and 68 style
  invalidations in the pan), which is Svelte Flow mounting and unmounting tables and lines at
  the view's edge (`onlyRenderVisibleElements`). Frames without such a change still paint the
  document and run `Layerize`; why is not visible in the trace. This per-frame `Layerize`, 3 to
  4 ms on a middle runner and growing with the tables in view, is the remaining cause; it is
  not the grid, the minimap or the viewport's transform.

### Step 2: the grid on a layer that only moves, the minimap frame over its shapes

Commit 4482f8e (with dfc1357, the theme test reading the grid from its layer):

- The blueprint grid is no longer the canvas container's background moved by
  `background-position` on every view change. It is a layer of its own (`.blueprint-grid` with
  `data-blueprint-grid` inside a clipping `.blueprint-grid-clip`), one 120 px cell larger than the
  view up and left, `will-change: transform`, moved by `translate()` within one cell
  (`gridShiftWithinCell` in `canvas-geometry.ts`, on whole device pixels, Vitest PF-01.5). Same
  lines at the same places; the grid is hidden in every pixel comparison on both sides, and the
  parity shards stayed green.
- The minimap's view frame is drawn on a second svg over the shapes, same size and viewBox
  (`canvas-ui/canvas-minimap.svelte`, shared by both canvases), so moving it no longer repaints
  the 2,000 shapes. The minimap parity comparisons stayed green.
- Step 3 (D7): part 2's smaller batches while panning (`nodesPerBatchWhileMoving`,
  `currentBatchSize()`, the view-moving flag) are removed; nothing measured in M5 or here
  showed them helping.

Budgeted first attempts at 2,000 tables, 15% (dropped share, longest task), and the baseline
trace of each attempt (lasso busy as the runner's speed):

| Attempt | Run, job | Lasso busy | pan | lasso | presentation | Job |
|---|---|---|---|---|---|---|
| 1 | 49059241485, 150906822128 | 67.6% | 0.9%, none | 4.4%, none | 0.9%, none | passed |
| 2 | 49060096459, 150909439936 | 78.2% (slowest yet) | 12.2%, none | 19.1%, 55 ms (second attempt also missed) | 8.5%, 64 ms (second attempt also missed) | failed |
| 3 | 49060096459 re-run, 150912374586 | 71.5% | 1.8%, none | 8.2%, none | 3.5%, none | passed |

Before and after in the baseline trace on runners of similar speed (pan window, ms):

| Scenario | Before: M5 attempts 2 and 3 (lasso busy 76%) | After: attempts 2 and 3 (lasso busy 72% to 78%) |
|---|---|---|
| pan Commit | 285, 302 | 248, 111 |
| lasso Commit | 327, 382 | 175, 120 |
| presentation Commit | 59, 48 | 12, 12 |
| pan Layerize | 805, 736 | 939, 795 |
| lasso Layerize | 814, 865 | 964, 913 |
| lasso tasks over 30 ms, longest | 30, 75 ms; 27, 66 ms | 34, 83 ms; 23, 58 ms |

What step 2 leaves:

- Commit (the main thread handing repainted layers to the compositor) fell by about half in
  the lasso and by three quarters in the presentation. Traced after the fix (attempt 1),
  `grid-off` no longer lowers Commit (60 ms baseline against 81) and `minimap-off` lowers Paint
  by 15 to 30 ms per pan (the minimap still repaints its frame's svg), against 35 to 45 ms
  before.
- `Layerize` on every frame is unchanged: 3 to 5 ms a frame, 795 to 1,217 ms per pan on the
  slower runners, from the per-frame DOM change and small document paint described in attempt 2
  above (Svelte Flow mounting and unmounting tables and lines at the view's edge). On the
  slowest runner measured (attempt 2) it alone keeps the lasso and the presentation pans over
  their budgets; on the others they pass (attempts 1 and 3).
- The `Worker.onmessage` frame of M5 (C5, the core's answer and the rebuild) is still there: 49
  and 51 ms in traced measurements of attempts 1 and 3 (the presentation's `minimap-off` and
  `all-off` variants), and in one of attempt 2's failed budgeted pans.

## M7. No mounting and unmounting on every pan frame (part 4)

### Attempt 1: Svelte Flow's culling off (Option A), as committed

Commit 4e1ebd4: `onlyRenderVisibleElements={isCullingToTheViewEveryFrame}` with the constant
false in `canvas-view.svelte`, so every node and edge the core sent for the subscription
rectangle is mounted. Run 49063923487, performance job 150921889915.

- Every 15% scenario failed before it measured: no table was drawn within 5 s
  (`waitForCanvas`). Cause, in our own Svelte Flow patch (PF-01.4): without culling, the visible
  nodes are the store's node lookup itself, which the store changes in place, so the kept last
  visible set was the same map and always compared equal; a new node list was drawn only when
  the edges also changed. At 15% every line is a plain line (no edges), so nothing was drawn. The
  same cause failed the e2e app shards (TB-01.2 to TB-04.3 new tables not drawn, CV-16.1 and
  CV-16.2, PG-10.2). Fixed in d0b4d75: the unculled visible nodes are a copy of the lookup.
- 35% got worse at both counts (first attempts; before: run 49063669595 on df57541):

| Scenario | Before (df57541) | Option A (4e1ebd4) |
|---|---|---|
| 500 pan | 0.0%, no long task | 5.6%, none over 50 ms (5 frames over 50 ms) |
| 500 lasso | 0.4%, none | 5.7%, 54 ms |
| 2,000 pan | 0.9%, none | 10.7%, 74 ms |
| 2,000 lasso | 0.0%, none | 14.8%, 72 ms (second attempt 80 ms) |
| 2,000 presentation | (not reached, run cancelled) | 12.4%, 139 ms (second attempt 127 ms) |

  With culling off about twice as many tables are mounted at 35% (2,000 pan: 450 tables, 10,600
  elements under the tables), and each new answer adds its new tables 150 per frame
  (`nodesPerBatch`), each a keys-level card at 35%: those frames are the long tasks. 100% was
  unchanged (0.0% to 1.8%, no long task).

### Attempt 2: Option A with the patch fixed

Commit d0b4d75, run 49064568945, performance job 150923892043 (traced lasso busy 82%, a slow
runner). The e2e app shards that failed in attempt 1 passed. Budgeted first attempts (dropped,
longest task) and the baseline traces at 2,000 tables, 15%:

| Scenario | 35% | 15% | Tables mounted at 15% | Traced: busy, Layerize events and ms (longest), Paint ms |
|---|---|---|---|---|
| 500 pan | 4.9%, none | 0.0%, none | 500 | |
| 2,000 pan | 12.3%, 69 ms | 24.6%, 64 ms | 1,428 | 84.2%, 168 and 1,828 ms (47 ms), 278 ms |
| 2,000 lasso | 12.4%, 77 ms | 18.7%, 61 ms | 1,521 | 82.2%, 253 and 1,628 ms (25 ms), 411 ms |
| 2,000 presentation | 15.0%, 123 ms | 8.1%, none | 1,634 | 62.1%, 212 and 907 ms (39 ms), 238 ms |

What it shows:

- With no element mounted or unmounted between two answers, `Layerize` still runs on most pan
  frames (168 to 253 per pan, against about 220 with culling, M6), so the per-frame layer update
  does not come from the mounting at the view's edge alone: it follows the viewport's transform
  (a 2D transform the browser does not composite) and whatever paints on a frame.
- Its cost grows with what is mounted: about 11 ms a frame with 1,400 to 1,600 tables mounted,
  against 3 to 5 ms with the 700 to 900 culled to the view (M6). Option A doubles the work of
  every pan frame at 15% and adds mount bursts at 35%, so it is not the fix (D10).

### Attempt 3: Option B, culling to the view grown to steps of an eighth (D10)

Commit 011a3f4 (`steppedCullingArea` in the `@xyflow/svelte` patch), run 49065305484,
performance job 150926148232 (traced lasso busy 70%, a middle runner). Budgeted attempts at
2,000 tables (dropped, longest task; both attempts where there were two), against df57541 (run
49063669595, same tables culled to the view):

| Scenario | 35% before | 35% Option B | 15% before | 15% Option B | Tables at 15%, before and B |
|---|---|---|---|---|---|
| pan | 2.2%, 51 ms; 0.9%, none | 1.8%, none | 5.3%, none | 6.1%, 52 ms; 6.6%, 52 ms | 448, 512 |
| lasso | 0.0%, none | 3.6%, 52 ms; 2.6%, none | (cancelled) | 10.8%, 73 ms; 9.3%, 56 ms | 566 |
| presentation | (cancelled) | 6.1%, 54 ms; 6.5%, 54 ms | (cancelled) | 5.4%, 53 ms; 4.4%, 69 ms | 906 |

500 tables passed everywhere (at most 3.2%, one 50 ms task in the presentation at 35%).

Traced at 2,000 tables, 15% (pan window; Layerize events over the whole trace):

| Scenario | Variant | Busy | Layerize (events, ms) | Paint ms | Commit ms | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|
| pan | baseline (B) | 66.8% | 207, 1,008 | 209 | 58 | 17, 72 ms |
| pan | viewport-layer | 67.0% | 194, 771 | 344 | 55 | 21, 75 ms |
| pan | viewport-layer-minimap-off | 62.3% | 203, 802 | 250 | 32 | 17, 70 ms |
| lasso | baseline (B) | 69.8% | 266, 1,094 | 322 | 89 | 20, 69 ms |
| lasso | viewport-layer | 78.5% | 261, 1,470 | 298 | 42 | 25, 74 ms |
| lasso | viewport-layer-minimap-off | 74.3% | 259, 1,339 | 276 | 36 | 23, 87 ms |
| presentation | baseline (B) | 53.7% | 214, 699 | 229 | 11 | 14, 78 ms |
| presentation | viewport-layer | 55.1% | 202, 787 | 176 | 15 | 17, 94 ms |
| presentation | viewport-layer-minimap-off | 54.9% | 208, 739 | 191 | 17 | 20, 90 ms |

What it shows (`frame-events.ts` on the pan traces):

- Stepped culling does not remove the per-frame `Layerize` either: about 207 per pan, as with
  per-frame culling (M6) and with none (attempt 2). Its mount steps add one task of 52 to 73 ms
  to every 2,000-table scenario at 15%, where per-frame culling had none.
- In the baseline (B) a pan frame is: pointer events, Svelte's flush, a style update, PrePaint,
  `Paint #document` (1.2 to 1.5 ms; now and then also one table card, whose hover state changes
  as it slides under the pointer), then `Layerize` (7.7 to 10.5 ms on this runner).
- With the viewport on a layer of its own and the minimap hidden, the frames paint nothing at
  all, and still run a style update, PrePaint and `Layerize` (7.5 to 7.8 ms) each. What still
  changes on those frames is a transform: the viewport's and the blueprint grid's (both
  `will-change: transform`). Attempt 4 adds the variant with the grid hidden too.

### Attempt 4: the viewport layer with the minimap and the grid hidden

Commit 35865e3 (Option B still on), run 49066048972, performance job 150928546240, a fast
runner (traced lasso busy 66.5%). The job passed: at 2,000 tables, 15%: pan 2.7%, lasso 3.6%,
presentation 4.1%; 35%: 0.5%, 0.5%, 2.7%; no long task.

| Scenario | Variant | Busy | Layerize ms | Paint ms | Commit ms | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|
| pan | baseline (B) | 60.6% | 920 | 148 | 99 | 13, 55 ms |
| pan | viewport-layer | 59.2% | 764 | 254 | 57 | 12, 64 ms |
| pan | viewport-layer-minimap-off | 52.3% | 692 | 226 | 26 | 13, 64 ms |
| pan | viewport-layer-minimap-off-grid-off | 57.3% | 770 | 243 | 34 | 14, 74 ms |
| lasso | baseline (B) | 66.5% | 980 | 263 | 150 | 14, 46 ms |
| lasso | viewport-layer-minimap-off-grid-off | 64.4% | 1,058 | 192 | 44 | 18, 66 ms |
| presentation | baseline (B) | 50.6% | 696 | 190 | 9 | 10, 74 ms |
| presentation | viewport-layer-minimap-off-grid-off | 51.0% | 839 | 140 | 13 | 10, 62 ms |

With the viewport on its own layer and the minimap and the grid hidden, `Layerize` still runs on
every pan frame (8 to 9 ms each on this runner), mostly after a small `Paint #document` (1.2 ms).
So the per-frame layer update is not caused by the grid, the minimap, the viewport's transform
being composited or not, or the mounting at the view's edge: it follows any change on a pan frame
and its cost grows with what is mounted (attempt 2: about 11 ms a frame with 1,400 to 1,600
tables, 3 to 5 ms with 450 to 900, M6). At 15% a table at the names-only level is about 11
elements (2,000 pan: 448 tables, 4,928 elements and 1,793 text nodes, plus 1,429 plain-line
paths), and Svelte Flow places every node with its own `transform: translate()`, so each table
probably brings its own paint chunk under its own transform, which `Layerize` walks on every
frame. Attempt 5 traces that (`node-transforms-off`).

Decision D11: Option B is removed (the patch is back to df57541's): it did not lower `Layerize`
and its mount steps added 52 to 73 ms tasks on the middle runner (attempt 3). The patch's copy
fix for unculled nodes goes with it, since culling stays on.

### Attempt 5: the nodes' own transforms (the remaining cause, with numbers)

Commit 24d705a (culling to the view on every frame, the app as at df57541), run 49066748419,
performance job 150930833376, a slower runner (traced lasso busy 75.7%). Budgeted attempts at
2,000 tables: 35% pan 1.8%, lasso 3.1%, presentation 9.8% with 54 ms then 8.7% with 54 ms (missed);
15% pan 12.2% with 51 ms then 10.8% (passed on the second attempt), lasso 19.6% with 56 ms then
18.4% with 63 ms (missed), presentation 5.7% with 51 ms then 5.7% with 54 ms (missed). The job
failed on PF-01.5 lasso and presentation, as in M6 attempt 2: the thin margin is still there.

`node-transforms-off` adds `.svelte-flow__node { transform: none !important; }` before the pan,
so every mounted table sits at the diagram's origin (only to measure; the tables mounted and
culled are the same). Traced at 2,000 tables, 15% (pan window; Layerize events over the trace):

| Scenario | Variant | Busy | Layerize (events, ms, longest) | Paint ms | Commit ms | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|
| pan | baseline | 75.5% | 194, 1,013, 24.8 ms | 242 | 176 | 26, 61 ms |
| pan | node-transforms-off | 57.3% | 209, 399, 15.7 ms | 156 | 11 | 22, 78 ms |
| lasso | baseline | 75.7% | 256, 1,206, 16.8 ms | 313 | 167 | 36, 75 ms |
| lasso | node-transforms-off | 57.9% | 290, 98, 1.6 ms | 144 | 11 | 15, 52 ms |
| presentation | baseline | 58.2% | 210, 646, 23.5 ms | 214 | 12 | 24, 75 ms |
| presentation | node-transforms-off | 45.4% | 224, 31, 1.1 ms | 78 | 11 | 3, 33 ms |

What it shows:

- The per-frame `Layerize` stays a step of every pan frame, but without the nodes' own
  transforms it costs about a tenth to a twentieth as much (lasso 1,206 to 98 ms, presentation
  646 to 31 ms; under 1.6 ms a frame), Commit falls from 167 to 176 ms to 11 ms, and the main
  thread's busy share falls by 13 to 18 points. So the remaining cause is that Svelte Flow places
  every node with its own `transform: translate()` (`NodeWrapper.svelte:270` in
  `@xyflow/svelte` 2.0.3): each of the 450 to 900 tables in view is its own transform in the
  browser's property trees, and the layer update walks every one of them on every frame the view
  moves.
- The pan scenario keeps 399 ms of `Layerize` without node transforms: what is left there is
  the plain lines' svg and the other layers, not yet traced.
- Placing the nodes with `left` and `top` instead of a transform (a change to our
  `@xyflow/svelte` patch) would keep their place and look while removing those transforms; it
  is not part 4's plan (Options A and B), so it goes to the adviser (D12). Svelte Flow's drag,
  selection and the canvas's own reads of a node's place may assume the transform.

## M8. The nodes placed with left and top instead of a transform each (part 5)

### The change, as measured

Commit 9e51148 (our `@xyflow/svelte` patch: `NodeWrapper.svelte` sets `style:left` and
`style:top` instead of `style:transform="translate(...)"`) and fbd0ce1 (`nodePosition` in
`canvas-diagrams.ts` reads `left` and `top`). Run 49068020563 on fbd0ce1, performance job
150934969295, a middle runner (traced lasso busy 73.4%). The change was live: every e2e and
parity shard passed, including the tests that read a node's position through `nodePosition`.
Every node type the canvas draws (tables at each detail level, groups, notes) carries its own
width and height, and the node keeps `z-index`, so `left` changes neither its size nor its
stacking; no Svelte Flow code reads a node's transform from the DOM (only the viewport's).

Budgeted attempts at 2,000 tables (dropped, longest task; both attempts where there were two),
against M7 attempt 5 (24d705a, run 49066748419, a slower runner):

| Scenario | 35% before | 35% left and top | 15% before | 15% left and top |
|---|---|---|---|---|
| pan | 1.8%, none | 0.5%, none | 12.2%, 51 ms; 10.8% | 5.0%, none |
| lasso | 3.1%, none | 0.0%, none | 19.6%, 56 ms; 18.4%, 63 ms | 16.9%, 63 ms; 14.5%, 66 ms (missed) |
| presentation | 9.8%, 54 ms; 8.7%, 54 ms | 3.6%, none | 5.7%, 51 ms; 5.7%, 54 ms | 10.9%, 51 ms; 8.7%, 56 ms (missed) |

500 tables passed everywhere (at most 0.9% dropped, no long task); 5,000 at 10% 0.0%. PF-03.1
import also missed once (1,028 ms against 1,000 ms, a known near-flake, not the canvas).

Traced at 2,000 tables, 15%. `node-transforms-off` is a no-op on this commit (the nodes have no
transform to switch off), so it is a second baseline on the same runner:

| Scenario | Variant | Busy | Layerize (events, ms, longest) | Paint (events, ms in the pan) | Commit ms | Tasks over 30 ms, longest |
|---|---|---|---|---|---|---|
| pan | left and top | 66.0% | 204, 815, 13.2 ms | 1,192, 175 | 188 | 15, 56 ms |
| pan | same, second trace | 66.5% | 202, 865, 14.5 ms | 1,201, 182 | 212 | 11, 39 ms |
| lasso | left and top | 73.4% | 254, 974, 13.6 ms | 23,750, 589 | 160 | 40, 81 ms |
| lasso | same, second trace | 76.5% | 250, 1,062, 12.7 ms | 23,872, 593 | 211 | 39, 68 ms |
| presentation | left and top | 64.1% | 186, 491, 21.0 ms | 32,701, 764 | 9 | 42, 78 ms |
| presentation | same, second trace | 60.7% | 179, 465, 15.9 ms | 32,800, 763 | 9 | 42, 71 ms |

Against M7 attempt 5's targets (`node-transforms-off`: lasso 98 ms, presentation 31 ms of
`Layerize`), the real change lowered nothing: `Layerize` is as with the transforms (M7 baseline
lasso 1,206, presentation 646 ms on a slower runner), and Paint grew (Paint events over the trace:
lasso 6,144 to 23,750, presentation 4,150 to 32,701; Paint ms in the pan window lasso 313 to 589,
presentation 214 to 764).

### Why M7's variant misled

M7's `node-transforms-off` set `transform: none` on every node, and so put every mounted table
at the diagram's origin, mostly outside the view. Its traces show the tables stopped painting
(Paint events over the trace, M7 attempt 5's artifacts: lasso 6,144 to 1,641, presentation 4,150
to 223, pan 1,210 to 1,035). So it measured the canvas with the tables not drawn, not the tables
without their own transforms; the per-frame `Layerize` cost follows the painted tables in the
view, however each is placed.

### Attempt 2: the change removed (same app as 6ceed00)

Commit 44da5b7, run 49069152403, performance job 150938444821, a slower runner (traced lasso
busy 78.9%). Every other job passed. The job failed on PF-01.5 at 15% as before part 5: lasso
19.7% dropped with a 57 ms task, presentation 6.5% with 63 ms tasks (pan 10.9%, none; 35%: pan
1.8%, lasso 1.8%, presentation 8.4%, none). Traced at 2,000 tables, 15%, with each node's own
transform back:

| Scenario | Busy | Layerize (events, ms in the pan) | Paint (events over the trace, ms in the pan) | Commit ms | Tasks over 30 ms, longest |
|---|---|---|---|---|---|
| pan | 74.3% | 198, 954 | 1,190, 231 | 207 | 28, 83 ms |
| lasso | 78.9% | 241, 938 | 5,885, 303 | 176 | 34, 75 ms |
| presentation | 62.6% | 202, 681 | 4,159, 208 | 14 | 34, 76 ms |

So the Paint growth of attempt 1 came from `left` and `top` (lasso 23,750 to 5,885 Paint events,
presentation 32,701 to 4,159, on the same branch a run apart), while `Layerize` in the pan
moved within runner noise (lasso 747 to 938 ms, presentation 491 to 681 ms, on a slower runner).
Neither attempt comes near M7's `node-transforms-off` numbers.

Decision D14: the change is removed (the patch and `nodePosition` back to 6ceed00), and
`traceVariants` is the baseline only.
