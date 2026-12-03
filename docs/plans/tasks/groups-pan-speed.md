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

Status: Done (2026-12-04), first half: the grid. The border's half needs the
owner's answer and moved to part 2b (see Handoff).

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

## Part 2b: draw the group border so a pan frame does not draw it again

Status: Open. Owner's answer (2026-12-04): option B, straight dashed
sides with only the corners rounded, in the shared component, so the
design preview changes the same way (approved by the owner); both
canvases must still match exactly in the pixel check.
CI on #424 after part 2 (run 47181287014): PF-01.5 at 35% still failed,
500 tables 25.0% dropped, 6 long tasks up to 61 ms; 2,000 tables 26.3%,
10 up to 70 ms; 2,000 at 15% 16.9%, 3 up to 70 ms; 100% and 500 at 15%
passed. PF-01.4 passed everywhere (2,000 at 15%: 1.8% dropped, was
12.3% on develop).

Read: Handoff (the question, the answer, the recipe for the chosen option).
Do: the option the owner picks. Option A: the recipe in Handoff, then
update the 25% parity check only as the owner allows. Option B: change
`canvas-ui/group-region-view.svelte` (and so the preview) as approved.
Tests and Done when: as in part 2 (drawing time at 2,000 tables and 35%
close to the PF-01.4 setup's, PF-01.5 with the 4x slowdown, PF-01.4 no
worse, the pixel and behavior tests), with the numbers in Handoff. Keep
the corner arcs and the dashes looking as close to today's border as
the straight sides allow (same color, width, dash and radius). After
the push the adviser checks the CI `performance` job on #424.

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

From part 2 (2026-12-04). Committed: the canvas grid starts on a whole
device pixel (`gridOffsetOnScreen` in `apps/web/src/lib/features/canvas/canvas-geometry.ts`,
used by `gridPosition` in `canvas-view.svelte`, tests `PF-01.5 ...` in
`canvas-geometry.test.ts`), and a CHANGELOG line. Nothing else changed.

What part 2 found (traces as in part 1: `--disable-gpu
--disable-gpu-compositing`, raster time summed per layer, CDP LayerTree
snapshots for the layers and their draw commands):
- The grid is the canvas container's CSS background, moved on every pan
  frame, so the page's own layer, which holds the whole canvas, is drawn
  again over the canvas area every frame (about 10 tiles), not only where
  tables mount. Every group border in view is drawn again with it, and a
  dashed rounded border costs its whole length per tile (part 1).
- The grid's four gradients cost 2.0 ms per full draw in the PF-01.4 setup
  but 5.4 ms in the PF-01.5 one: there the grid's anchor (a group region's
  top edge, 50 above the tables) lands at -969.5 px at 35%, and a grid at
  half a pixel is drawn several times slower (and blurred). The fix rounds
  it. The design preview's grid scrolls with its board, so it is always on
  whole pixels: the canvas is closer to the preview, and the pixel tests
  pass.

Drawing time over the pan at 2,000 tables, CPU raster, this laptop
(develop / branch, ms):
- PF-01.5 setup: 100% 3,995 / 3,687; 35% 7,280 / 5,421; 15% 6,357 / 4,618.
- PF-01.4 setup: 100% 1,685 / 1,697; 35% 1,997 / 1,996; 15% 3,963 / 2,256.
So 35% is still 2.7 times the PF-01.4 setup: the border is still drawn
every frame.

With `CANVAS_CPU_SLOWDOWN=4`, 3 runs each (dropped %, long tasks):
- PF-01.5: 500 tables, every zoom, all runs 0.0 to 1.5%, no long task.
  2,000 at 100% 0.0%, no long task; at 35% 0.9 to 1.5%, no long task; at
  15% 11.4% / 8.8% (3 up to 63 ms), 7.0% / 8.7% (2 up to 60 ms), 14.8% /
  7.8% (3 up to 61 ms): fails.
- PF-01.4: passes all 3 runs (it failed 3 of 3 before): 2,000 at 15% 7.0%
  (1 of 50 ms), 5.2% and 6.1% (none); everything else 0.0 to 3.2%, no long
  task.
- `bun run check`, the app's unit tests (205) and the pixel and behavior
  tests (133) pass.

Tried for the border and taken out (the look changes):
- The border drawn by the real canvas in Svelte Flow's back layer (painted
  after the regions and before the lines, so the order stays), and that
  layer given its own compositing layer (`.svelte-flow__viewport-back:has(> *)
  { transform: translateZ(0) }`, only at keys and full detail). Drawing time
  at 2,000 tables: 35% 1,614 ms (PF-01.4 setup 2,020), 100% 2,176, so the
  target is met, and PF-01.5 with the 4x slowdown had no long task at 35%
  and 100%. But (1) at 25% the composited border is drawn as separate
  dashes where the preview draws a faint even line, so CV-19.4 at 25%
  fails in both themes (every group and the objects next to a border, 60
  to 200 pixels each), with translateZ, will-change (worse, also 50%),
  backface-visibility and will-change: opacity alike; (2) a border drawn
  on its own element blends with the tint about 1 level differently,
  failing CV-19.3 at 100% (3 corner pixels). Drawing the tint with the
  border in the back layer and putting the back layer under the regions
  (`z-index: -2`) should fix (2), not tried. At compact detail (15%) the
  extra layers cost the main thread more than they save (Layerize 270 to
  750 ms over the pan with the slowdown), hence keys and full only.
- Placing the borders as one grid in one layer: more drawing (2,380 ms at
  35%), same main thread.
- The border on top of everything (front layer): cheap, but lines would
  then pass under the border; the preview draws them over it.

Question for the owner (part 2b): the border can only stop being drawn
every pan frame by changing how it looks somewhere. Which is acceptable?
- A: draw it in its own layer at 25% to 49% zoom (and above): at those
  zooms the 2 px dashed border, 0.5 to 1 px on screen, shows its dashes
  where it is now a faint even line; the preview stays as is, the parity
  check at 25% would accept the group borders' pixels. Measured: target
  met (above).
- B: part 1's fallback, the four sides as straight dashed borders and only
  the corners rounded, in the shared component, so the preview changes too
  (part 1: about 2,500 ms at 35%, close to solid).
- C: neither: keep the border as is and accept PF-01.5 at 35% on CI
  failing when the runner is slow (part 1: 21 to 25% dropped in one CI
  run, passed in another).

Before numbers (part 1, `CANVAS_CPU_SLOWDOWN=4`): PF-01.5 at 2,000 and 15%
failed 3 of 3 (8.7 to 10.4%, 1 to 3 long tasks up to 59 ms), everything
else passed after a retry; PF-01.4 at 2,000 and 15% failed 3 of 3 (11.4 to
23.8%, up to 137 ms). Part 1's raster numbers (another session):
PF-01.4 setup 1,302 ms and PF-01.5 setup 5,503 ms at 35%.

## Log

- 2026-12-03 Adviser: task file written, split into 3 parts.
- 2026-12-04 Part 1: cause found (group region's dashed rounded border
  rastered again per frame on CI's CPU raster); before numbers and a fix
  proposal in Handoff; question on part 2's 4x criterion.
- 2026-12-04 Part 2: grid drawn on whole pixels (faster to draw at low
  zoom, PF-01.4 passes with the slowdown); the border needs the owner's
  choice, moved to part 2b with the question and numbers in Handoff.
