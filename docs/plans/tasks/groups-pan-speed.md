# Keep panning groups and notes after a lasso within the speed budgets

Issue: #256 (PF-01). Criteria: PF-01.5 (and PF-01.4 must stay green).
Worktree: worktrees/groups-pan-speed.
Branch: fix/groups-pan-speed-1 (one branch for every part; part 1 named it
before the one-branch rule). Pull request title: `fix:[#256] keep panning
groups and notes after a lasso within the speed budgets`, opened (or, if
part 1 opened one, marked ready) by the last part.
Commits: `fix:[#256] summary` (`docs:[#256] ...` for a part that only
changes this file). E2E_PORT: 4191.

Rules for every part: never change `apps/web/performance-budgets.json`, the
scenarios in `apps/web/tests/performance/canvas-speed.spec.ts` (table
counts, groups, notes, zooms) or the measuring code to make a check pass;
if a budget cannot be held, write the numbers in Handoff as a question.
The canvas looks and behaves exactly as now, and the design preview
(`/d/online-shop`) is not changed. Run one performance file at a time:
`cd apps/web && CANVAS_CPU_SLOWDOWN=4 bun run test:performance -g "PF-01.5" 2>&1 | grep -E "tables at|passed|failed"`
(drop the slowdown for CI-like numbers).

## Part 1: find what runs on every pan frame

Status: Done (2026-12-04)

Read: `apps/web/tests/performance/canvas-speed.spec.ts` lines 1-60 and
190-340 (how PF-01.4 and PF-01.5 drive the canvas);
`docs/plans/11-ui-architecture.md` from "## Performance rules" (about 40
lines). Then only the code the trace points at, likely in
`apps/web/src/lib/features/canvas/` (`canvas-view.svelte`,
`canvas-state.svelte.ts`, `flow-elements.ts`, `nodes/`) and
`apps/web/src/lib/features/canvas-ui/` (`group-region.svelte`,
`sticky-note.svelte`, `selection-overlays.svelte`, `lasso.ts`).
Do: run PF-01.5 with `CANVAS_CPU_SLOWDOWN=4` three times and record the
numbers at 500 and 2,000 tables (35% and 15% matter most). Find what work
runs during the pan after the lasso and grows with the drawn groups, notes
or selected tables: a Chromium performance trace of that pan (Playwright
`page.context().tracing` or CDP `Tracing`, in a throwaway script outside
the repository), or temporary `performance.mark` counters in suspected
`$effect`s and derived values (removed before committing). Candidates:
group regions recomputed per viewport change, the selected tables' group
areas or toolbars, note nodes, the palette toggle kept the same size on
screen (it depends on zoom, not on pan), the Tables list or Inspector
reacting to the viewport, Svelte Flow node updates of selected nodes.
Compare with PF-01.4 (no selection, no groups).
Tests: none beyond the measurements; `bun run check` if anything but this
file changed (nothing should).
Done when: Handoff names the cause with file and line, says how it scales
(per group, note or selected table, per frame), proposes the fix in a few
lines, and holds the before numbers of 3 runs. Commit only this file.

## Part 2: fix the per-frame work

Status: Open

Read: Handoff, then the files it names.
Do: change the code so a pan frame does work proportional to what changed
(the viewport transform and the objects entering or leaving the view),
never to every group, note or selected table. Add a unit test named
`test("PF-01.5 ...")` if the fix has testable logic (for example a pure
function that decides what to recompute). CHANGELOG.md under Unreleased,
Fixed: smoother panning of large diagrams with groups and notes.
Tests: `cd apps/web && bunx --bun vitest run --reporter=dot 2>&1 | tail -15`;
`bun run check`; the pixel and behavior tests
(`cd apps/web && E2E_PORT=4191 bunx playwright test tests/e2e/design-parity.spec.ts tests/e2e/canvas-behavior.spec.ts --workers=2 --reporter=dot 2>&1 | tail -20`);
then PF-01.4 and PF-01.5 with `CANVAS_CPU_SLOWDOWN=4`, three runs.
Done when (adviser, 2026-12-04, answering part 1's question: PF-01.4
itself fails at 2,000 tables and 15% with the 4x slowdown on this laptop,
from tables mounting, which this task does not change):
- the drawing time of the pan at 2,000 tables and 35% with drawing forced
  onto the CPU (part 1's method) is close to the PF-01.4 setup's
  (1,302 ms; it was 5,503 ms), over 3 runs;
- with the 4x slowdown, PF-01.5 has no long task at 500 tables at any
  zoom, nor at 2,000 tables at 100% and 35%, in 3 runs in a row; at 2,000
  tables and 15% it is no worse than PF-01.4 there;
- PF-01.4 is no worse; the pixel and behavior tests pass;
- the look is exactly as before. The fallback that changes the border's
  shape changes the design preview, so it needs the owner's approval:
  write it as a question in Handoff instead of doing it;
- the numbers before and after are in Handoff. After the push, the
  adviser checks the CI `performance` job on the draft pull request #424.

## Part 3: check the related scenarios

Status: Open

Read: Handoff, then the fix from part 2.
Do: with the 4x slowdown, measure a pan at 500 and 2,000 tables, 35% and
15%, with: one group selected, one note selected, Select all at 2,000, and
a group's toolbar open, using a throwaway script outside the repository
(copy the helpers from canvas-speed.spec.ts; do not add scenarios to it).
If one breaks the budgets for the same cause, fix it the same way with its
tests as in part 2; otherwise change only this file.
Tests: as in part 2 if code changed. Then, as the last part, before the
pull request: `bun run check`, `bun run test`, `bun scripts/acceptance.ts`,
`bun scripts/ci/links.ts`, the app's whole Playwright suite
(`cd apps/web && E2E_PORT=4191 bun run test:e2e --workers=2 --reporter=dot 2>&1 | tail -30`)
and `bun run test:performance` twice (no slowdown, the CI numbers).
Done when: Handoff holds the numbers of each scenario and any fix made,
every suite above passes, and the pull request is open.

## Handoff

From part 1 (2026-12-04). Nothing in the app's JavaScript runs per pan
frame in proportion to groups, notes or the selection. The cost is in
raster: the group region's dashed, rounded border.

Cause: `apps/web/src/lib/features/canvas-ui/group-region-view.svelte`
line 49, `rounded-xl border-2 border-dashed` on the region (with its
`color-mix` border color, lines 50-52). While panning, tables and lines
mount and unmount in the same paint layer (about 850 table nodes and 880
lines over the PF-01.5 pan at 2,000 tables and 15%; 220 and 210 at 35%),
so about 10 tiles are rastered again per drawn frame. Every tile that a
region's border crosses draws the whole dashed rounded border again
(Skia only clips a dashed path to the tile for straight lines, not for a
rounded rectangle). So the cost grows per drawn group, times the tiles
rastered per frame, times the dashes along the region's perimeter on
screen (a row-wide region is about 3,150 px wide at 35%).
On CI (ubuntu-latest, 4 vCPU, no GPU) raster runs on the CPU and takes
cores from the main thread, hence long tasks and dropped frames during
the pan while the lasso frame stays at 17 ms. On a laptop with a GPU it
does not show: `CANVAS_CPU_SLOWDOWN` throttles only the page's main
thread, not raster.

Evidence (throwaway Playwright script outside the repository, unminified
build, Chromium with `--disable-gpu --disable-gpu-compositing` to raster
on the CPU like CI, a CDP trace of the pan with the `cc` and
`devtools.timeline` categories, summing `RasterTask` on the
`ThreadPoolForegroundWorker` threads). Raster CPU time over the four-stroke
pan, 2,000 tables:
- 35%: PF-01.4 setup 1,302 ms (1,516 tasks, median 0.88 ms); PF-01.5
  setup 5,503 ms (1,428 tasks, median 3.73 ms, so the same tiles cost 4x).
  Groups and notes without a selection 5,065 ms; lasso selection without
  groups 1,356 ms (the selection costs nothing). Groups hidden 2,312 ms;
  notes hidden 5,363 ms (notes cost nothing). Border solid 2,531 ms;
  border dashed but square corners 2,710 ms; region tint removed 5,473 ms;
  header tint removed 5,020 ms.
- 15%: PF-01.4 2,268 ms; PF-01.5 3,403 ms; square corners 2,467 ms.
- 100%: PF-01.4 1,722 ms; PF-01.5 3,615 ms.
- CPU profiles of the main thread (4x slowdown, no tracing) are the same
  in all four setups, about 2,550 ms busy over the pan: Svelte Flow's
  NodeWrapper and EdgeWrapper mounting the nodes and lines that enter the
  view, `buildFlowElements` and `renderCache.replace` per core answer. No
  `$effect`, derived value, Inspector, Tables list or palette toggle
  runs per frame.
- CI, same code (develop a52a7d2 equals PR head e6bb73e for `apps/`):
  PF-01.4 at 2,000 and 35% 0.0% dropped; PF-01.5 at 2,000 and 35% 21.5%
  and 25.1% dropped, 5 and 8 long tasks up to 61 ms (run 46955302103,
  job 143844683205). The PR's run (46939606340) passed: runner noise
  decides whether the raster fits.

Rejected: `will-change: transform` on `.svelte-flow__node-group-region`
cuts raster to 2,082 ms but Layerize on the main thread grows from 377 to
901 ms, since every table drawn above a region then needs its own layer.

Proposed fix for part 2 (keep the look identical):
1. Keep the tint and header where they are and draw the dashed border so
   table mounts do not raster it again: for example the border alone in
   an element painted after the tables (the front `ViewportPortal`, as
   the group toolbar already does in `group-region-node.svelte`),
   `pointer-events: none`, on its own layer. A layer painted last does
   not promote the tables under it. Check (verify) that lines crossing a
   border still look as in the preview; the pixel tests must stay green.
2. If 1 changes pixels: draw the four straight sides as straight dashed
   borders (Skia clips those to the tile) and only the corners rounded.
   That changes the shared component, so the preview too: ask the owner
   first.
Measure with the method above (`--disable-gpu`, raster time) as well as
PF-01.5; aim for raster near the PF-01.4 numbers.

Question for the adviser (part 2's Done when): with
`CANVAS_CPU_SLOWDOWN=4` on this laptop, PF-01.4 itself fails at 2,000
tables and 15% in 3 of 3 runs (long tasks up to 137 ms, 11 to 24%
dropped), from the node mount churn shared by both tests, which a groups
fix does not touch. So "no long task at any zoom with the 4x slowdown at
2,000 tables" cannot be reached by this fix. Suggest judging part 2 by
raster time on the CPU (above), PF-01.5 at 35% and 100%, PF-01.4 no
worse, and the CI performance job.

Before numbers, PF-01.5 with `CANVAS_CPU_SLOWDOWN=4` (minified build),
each scenario with its retry after a miss:
- Run 1: 500 at 100% 1.8%, 0 long tasks; 500 at 35% 10.5%, 6 long up to
  70 ms, retry 3.2%, 0; 500 at 15% 1.5%, 0; 2,000 at 100% 0.0%, 0; 2,000
  at 35% 7.7%, 4 up to 68 ms, retry 1.8%, 0; 2,000 at 15% 10.4%, 2 up to
  54 ms, retry 7.8%, 2 up to 56 ms (failed).
- Run 2: 500: 0.5%, 0.0%, 1.5%, no long task; 2,000 at 100% 0.0%, at 35%
  1.4%, no long task; 2,000 at 15% 9.2%, 1 of 54 ms, retry 9.7%, 2 up to
  53 ms (failed).
- Run 3: 500: 1.4%, 0.9%, 0.0%, no long task; 2,000 at 100% 0.5%, at 35%
  1.4%, no long task; 2,000 at 15% 8.8%, 3 up to 59 ms, retry 8.7%, 3 up
  to 58 ms (failed).
PF-01.4 with `CANVAS_CPU_SLOWDOWN=4`:
- Run 1: 500 at 100% 2.3%, 1 of 63 ms, retry 0.0%; 500 at 35% 17.8%, 6
  up to 229 ms, retry 2.3%, 0; 500 at 15% 1.8%, 0; 2,000 at 100% 0.5%;
  at 35% 4.9%, 0; at 15% 23.8%, 9 up to 137 ms, retry 11.4%, 2 up to
  70 ms (failed).
- Run 2: 500 at 15% 3.6%, 1 of 83 ms, retry 0.9%; 2,000 at 100% 2.7%, 1
  of 67 ms, retry 0.5%; at 35% 4.1%, 1 of 50 ms; at 15% 12.2%, 5 up to
  61 ms, retry 10.7%, 1 of 52 ms (failed).
- Run 3: 500 all under 4.0%, no long task; 2,000 at 35% 5.0%, 1 of 50 ms;
  at 15% 20.3%, 5 up to 83 ms, retry 14.7%, 7 up to 68 ms (failed).

## Log

- 2026-12-03 Adviser: task file written, split into 3 parts.
- 2026-12-04 Part 1: cause found (group region's dashed rounded border
  rastered again per frame on CI's CPU raster); before numbers and a fix
  proposal in Handoff; question on part 2's 4x criterion.
