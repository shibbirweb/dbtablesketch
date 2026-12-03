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

Status: Done (2026-12-04). Owner's answer (2026-12-04): option B, straight dashed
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

Status: Done (2026-12-04), no code change; pull request #424 marked ready.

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

From part 3 (2026-12-04). No scenario broke the budgets for the border's
cause, so no code changed; only this file is committed. Measured with a
throwaway spec (deleted): the PF-01.5 diagram (groups of 25, a note every
40 tables), the item selected by a click (a group's header, a note), or
Select all (Cmd+A), or a group selected with its toolbar open (the view
moved so the groups' right ends, where the toggle sits, are in view), then
the Pan tool and the same four strokes. One run each (dropped %, long
tasks, longest):
- 4x slowdown, 500 tables, 35% and 15%: group 0.5 / 1.4%, note 0.9 /
  0.0%, toolbar 0.9 / 0.5%, no long task.
- 4x slowdown, 2,000 tables at 35%: group 0.5%, note 2.3%, Select all
  (120 selected tables drawn) 4.1%, toolbar 1.8%, no long task.
- 4x slowdown, 2,000 tables at 15%: group 10.2%, 2 up to 53 ms; note
  8.3%, 1 of 52 ms; Select all (507 drawn selected) 9.2%, 2 up to 56 ms;
  toolbar 8.3%, none. Dropped frames are within the 20% budget; the few
  tasks just over 50 ms are the same local 4x gap PF-01.4 and PF-01.5 show
  at 2,000 and 15% (main-thread mounting at compact detail, not drawing),
  so they were not looked into, as the adviser asked.
- No slowdown (CI-like): every scenario 0.0 to 0.5% dropped, no long task.
Final suites, all passing: `bun run check`, `bun run test` (app 205 unit
tests), `bun scripts/acceptance.ts`, `bun scripts/ci/links.ts`, the app's
whole Playwright suite (346 passed), and `bun run test:performance` twice
without the slowdown: PF-01.4 and PF-01.5 at 500 and 2,000 tables, every
zoom, 0.0 to 0.9% dropped and no long task in both runs.

From the adviser (2026-12-04): CI on #424 after part 2b (head 60adfc8)
passed every check. PF-01.5 on CI: 0.0% dropped and no long task at every
zoom, except 2,000 tables at 15% with 1.4% and no long task; PF-01.4 0.0%
everywhere. Part 3 only needs to keep this: the local 4x gap at 2,000 and
15% is not a CI failure, so look into it only if a scenario of part 3
breaks the budgets.

From part 2b (2026-12-04). Committed: the group border in
`apps/web/src/lib/features/canvas-ui/group-region-view.svelte` (shared, so
the design preview changed the same way, as the owner approved), and the
CHANGELOG line now covers groups. The region keeps a transparent 2px
border (box, tint, header and toolbar stay where they were); a
`[data-group-border]` layer over its border box draws:
- the four sides as fills: a 6px dash and 4px gap gradient tile (the
  browser's dash for a 2px border) with `background-repeat: round` over the
  side plus one gap, clipped to the side, so each side starts and ends
  with a dash;
- each corner as a 12x12 box with `overflow: hidden` showing a quarter of a
  dashed 24px ring (same color, width and 12px radius as before).
Why fills and not straight dashed borders: with `border-*-style: dashed`
on side pieces, CV-19.3 at 100% and CV-19.4 at 25% failed (1 to 10 pixels
per group): the preview rasters its board in its own scaled layer and the
real canvas in the page's layer, and the browser's stroked dashed lines
and the corners' polygon clips came out about 0.1 px apart. Fills and the
uniform-border ring match exactly: all 24 parity tests pass.

Drawing time over the pan at 2,000 tables, CPU raster (`--disable-gpu
--disable-gpu-compositing`, RasterTask summed), this laptop, ms:
- PF-01.5 setup, old border (same session): 100% 2,777; 35% 5,081; 15% 4,213.
- PF-01.5 setup, new border, 3 runs: 100% 1,536 / 1,568 / 1,436; 35%
  1,609 / 1,629 / 1,569; 15% 1,816 / 1,811 / 1,820.
- PF-01.4 setup, 3 runs: 100% 1,455 / 1,504 / 1,461; 35% 1,658 / 1,561 /
  1,595; 15% 1,777 / 1,824 / 1,755.
So the border no longer costs drawing time: the PF-01.5 setup equals the
PF-01.4 one at every zoom.

With `CANVAS_CPU_SLOWDOWN=4`, 3 runs each (dropped %, long tasks):
- PF-01.5: 500 tables, every zoom, 0.0 to 2.8%, no long task. 2,000 at
  100% 0.0%, at 35% 0.9 to 2.3%, no long task. 2,000 at 15% fails as in
  part 2: 10.9% / 8.7% (2 up to 67 ms), 12.6% / 12.2% (4 up to 62 ms),
  11.5% / 7.9% (4 up to 66 ms).
- PF-01.4 passes all 3 runs: 2,000 at 15% 4.4%, 4.8%, 8.7% / 6.1% (one of
  51 ms on a first attempt); everything else 0.0 to 1.8%, no long task.
- So PF-01.5 at 2,000 and 15% is still a little worse than PF-01.4 there.
  The slowdown throttles only the main thread, and drawing time there is
  now equal, so the gap is main-thread work at compact detail (part 1's
  profiles: node and line mounting; PF-01.5 also mounts group regions and
  notes). Part 3 can profile it if the CI `performance` job still fails
  at 2,000 and 15%; CI after part 2 failed there at 16.9% while its
  drawing time was still 4,213 ms here.
- `bun run check`, the app's unit tests (205), the pixel and behavior tests
  (`design-parity`, `canvas-behavior`, 133) and `editor-design-preview`
  pass.

For part 3: measure the related scenarios with the 4x slowdown as the
part says; the method above is a temporary spec in
`apps/web/tests/performance/` (import the helpers by copying them from
canvas-speed.spec.ts, add `launchOptions: { args: ["--disable-gpu",
"--disable-gpu-compositing"] }`, trace the pan with CDP `Tracing` and the
`cc` and `devtools.timeline` categories, sum `RasterTask` durations) and
deleted before committing.

## Log

- 2026-12-03 Adviser: task file written, split into 3 parts.
- 2026-12-04 Part 1: cause found (group region's dashed rounded border
  rastered again per frame on CI's CPU raster); before numbers and a fix
  proposal in Handoff; question on part 2's 4x criterion.
- 2026-12-04 Part 2: grid drawn on whole pixels (faster to draw at low
  zoom, PF-01.4 passes with the slowdown); the border needs the owner's
  choice, moved to part 2b with the question and numbers in Handoff.
- 2026-12-04 Part 2b: group border drawn as straight dashed sides (fills)
  and rounded corners (owner's option B); drawing time of the PF-01.5 pan
  now equals PF-01.4's at every zoom; parity tests pass; numbers in Handoff.
- 2026-12-04 Part 3: related scenarios (a group, a note, Select all, a
  group's toolbar) within the budgets without the slowdown, no code change;
  final suites pass; pull request #424 marked ready.
