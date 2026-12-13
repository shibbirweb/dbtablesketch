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
