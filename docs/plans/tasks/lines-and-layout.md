# Lines and layout on the real canvas, matching the design preview

Issues: #396 (RL-12), #66 (RL-04), #232 (RL-10), #5 (CV-05), #394
(TB-14.1's Reset all positions clause), #89 (SE-05's line items), #258
(PF-03.1's auto layout budget).
Criteria: RL-12.1 to RL-12.6, RL-04.3, RL-10.3, CV-05.1 to CV-05.3,
TB-14.1 (only its Reset all positions clause is untested), the Tidy line
and Reset line items of SE-05.1 and SE-05.4 (all in
`docs/plans/acceptance/01-canvas-editor.md`), and PF-03.1's auto layout
clause (`07-platform.md`). Read only the criteria your part names.
Worktree: worktrees/lines-and-layout.
Branch: feat/lines-and-layout (one branch for every part).
Pull request: #429, `feat:[#396] lines and layout on the real canvas,
matching the design preview` (a draft the adviser opened; the last part
marks it ready).
Commits: `feat:[#<issue of the part's feature>] summary`
(`test:[#N] ...` for a part that only adds tests).

Rules for every part:
- The design preview (`/d/online-shop`, `apps/web/src/lib/features/design-preview/`)
  already has every feature here. The real canvas must match it exactly,
  look and behavior (drag targets, cursors, hover areas, double-click
  actions, menus, shortcuts). Build from the preview's own code: move what
  is needed into `apps/web/src/lib/features/canvas-ui/` so both canvases use
  it (for example `design-preview/canvas/manual-route.ts` and
  `auto-layout.ts`). Never change how the preview looks or behaves.
- If a criterion disagrees with the preview, the preview wins: reword the
  criterion in `01-canvas-editor.md` to match it and leave it unticked.
- Behavior tests run the same steps on both pages
  (`apps/web/tests/e2e/canvas-behavior.spec.ts`, helpers in
  `canvas-behavior-pages.ts`); new visible states go into the pixel
  comparison (`tests/e2e/design-parity.spec.ts`, `design-parity-pages.ts`).
  Test names start with exactly one criterion ID.
- UI code never touches the model: changes go through the core
  (`apps/web/src/lib/core/ts-core/operations/`, sent by `CoreClient`), each
  as one undo step. A file format change updates `06-data-model.md` and
  `09-core-interface.md` and upgrades older files.
- Real canvas: `apps/web/src/lib/features/canvas/` (`canvas-view.svelte`,
  `canvas-state.svelte.ts`, `flow-elements.ts`, `relationship-route.ts`,
  `edges/`, `canvas-controls.svelte`), shared parts in `features/canvas-ui/`
  (`relationship-line.svelte`, `relationship-popup-view.svelte`,
  `canvas-context-menu-view.svelte`, which already lists Tidy line and
  Reset line). Preview: `design-preview/canvas/` (`preview-canvas.svelte`,
  `manual-route.ts`, `auto-layout.ts`, `canvas-controls.svelte` for the
  canvas `...` menu, `canvas-context-menu.svelte`),
  `design-preview/reset-positions-dialog.svelte`,
  `design-preview/preview-diagram.svelte.ts` (`tidyRelationshipLine`, the
  reset), `design-preview/editor-preview-state.svelte.ts` (`lineLabels`).
  Find a feature with `grep -n`; the preview's comments name them.
- Never run Playwright on the laptop (owner, 2026-12-04: it hung the
  machine). Where a part's Tests line names e2e files or the performance
  suite, write those tests, run only vitest and `bun run check` locally,
  commit and push, then wait for CI on #429 (`gh pr checks 429 --watch`;
  a failing job's log with `gh run view --job <id> --log-failed`) and fix
  what the part broke before ending. A failure the part did not cause
  goes into Handoff.
- Keep the speed budgets: never change `performance-budgets.json` or the
  measuring code.
- Temp files outside the repository (downloads, Docker images saved to
  disk, CI artifacts, scratch scripts, logs) go in
  `~/prefetch/dbtablesketch/lines-and-layout/`, never in `/tmp`.

## Part 1: line labels (RL-10.3)

Status: Done

Read: RL-10.3; `lineLabels` and `lineLabelOf` in the preview
(`editor-preview-state.svelte.ts`, `preview-canvas.svelte` near "Line
labels (feature 32)", `canvas-controls.svelte`).
Do: the canvas `...` menu's line labels choice (none, kind, constraint
name with the dialect's default naming) on the real canvas, drawn by the
line's middle as in the preview, from a shared component or function in
`canvas-ui/`. Keep it where the preview keeps it (not in the file unless
the preview saves it).
Tests: RL-10.3 behavior tests on both pages; both label kinds in the
pixel comparison; `cd apps/web && bunx --bun vitest run --reporter=dot 2>&1 | tail -15`;
the two e2e files above with `--workers=2 --reporter=dot`.
Done when: RL-10.3 has a passing test on both pages for each choice.

## Part 2: hover a line (RL-04.3)

Status: Done

Read: RL-04.3; `hoveredLine` and `hoveredLineLabel` in
`preview-canvas.svelte`, `messages.lineHoverLabel`.
Do: hovering a line on the real canvas highlights it and its two columns
and shows the tooltip by the pointer (`orders.user_id → users.id (N:1)`),
the same hover area, delay and look as the preview; no tooltip during a
drag or gesture. Also (adviser, 2026-12-04, from part 1's Handoff): a
line label must stack like the preview's, so a selected table covers a
label it overlaps instead of the label drawing above every table.
Tests: RL-04.3 behavior tests on both pages; the hovered state in the
pixel comparison; an RL-10.3 test that a selected table covers an
overlapping label on both pages; vitest and the two e2e files as in
part 1.
Done when: RL-04.3 has a passing test on both pages, and labels stack as
in the preview.

## Part 3: hand-shaped lines in the file and the core (RL-12, no UI)

Status: Done

Read: RL-12.4 and RL-12.6; `ManualRoute` in
`design-preview/sample-schema.ts`; how the preview stores a route next to
`bend` (`grep -n "route\|bend" design-preview/preview-diagram.svelte.ts`);
`06-data-model.md` near "Relationship lines are routed automatically";
`09-core-interface.md` near `layout.bend`; the file format package
(`packages/file-format/`) and the core's layout operations.
Do: file format version 4: a relationship layout entry may hold a `route`
(`from_side`, `to_side`, `vertical_xs`, `horizontal_ys`, as the preview's
`ManualRoute`), with an upgrade from version 3; core operations to set and
clear it (one undo step each), and Reset line clears it as the preview
does. Decide how `route` and `bend` relate by reading the preview, and
write the decision in `06-data-model.md` and Handoff.
Tests: the file format and core unit tests (`bun run test` in the changed
packages); `bun run check`.
Done when: a route round-trips through save and load, version 3 files
open, and the core tests cover set, clear and undo.

## Part 4: handles on a selected line (RL-12.1)

Status: Done

Read: RL-12.1; `routeHandles` in `manual-route.ts` and the handle markup
in `preview-canvas.svelte` (near line 2220 to 2260).
Do: move `manual-route.ts` (and its tests) into `canvas-ui/` so both
canvases use it; a selected line on the real canvas shows the segment and
corner handles, the same size on screen at every zoom, none on segments
shorter than about 36 px on screen, drawn the same as the preview.
Tests: RL-12.1 behavior tests on both pages at two zoom levels; the
handles in the pixel comparison; vitest and the two e2e files.
Done when: RL-12.1 has a passing test on both pages.

## Part 5: dragging the handles (RL-12.2, RL-12.3)

Status: Done

Read: RL-12.2 and RL-12.3; `routeWithSegmentMoved`,
`routeWithCornerMoved`, `normalizedRoute` and the drag handling in
`preview-canvas.svelte` (`startRoute`).
Do: dragging a segment handle slides that segment, dragging a corner
moves both its segments at right angles, runs that line up merge when the
drag ends, a drag on the run leaving a column row adds a step just past
the table; one undo step per drag through part 3's operation; the cursor
and edge scrolling as in the preview.
Tests: RL-12.2 and RL-12.3 behavior tests on both pages (with undo);
vitest and the two e2e files.
Done when: both criteria have passing tests on both pages.

## Part 6: following tables, saving and Reset line (RL-12.4, RL-12.6)

Status: Done

Read: RL-12.4 and RL-12.6; `manualRoutePoints` and `routeEnds` in
`manual-route.ts`; Reset line in the popup, the line context menu and the
line's double-click on both canvases.
Do: a hand-shaped line follows its tables when they move (runs on the
column rows move with the rows, the others stay), saved with the layout
and drawn again after reload; Reset line from the popup, the context menu
and a double-click puts it back on its automatic route, as in the preview.
Tests: RL-12.4 and RL-12.6 behavior tests on both pages, RL-12.4's reload
on the real page (`canvas.spec.ts`); vitest and the two e2e files.
Also (adviser, 2026-12-04, from part 5): the preview's sample stores
`route` for shipments.order_id to orders.id (`sample-schema.ts`, vertical
runs at 300 and 640), which is why the real canvas draws that line
differently (340 and 630). Put the preview's routes into the parity
fixtures and stop hiding routed lines in the pixel comparison, so every
line matches the preview.
Done when: both criteria have passing tests on both pages, and every
line in the pixel comparison matches the preview, routed lines included.

## Part 7: Tidy line and the line menu (RL-12.5, SE-05.1, SE-05.4)

Status: Done

Read: RL-12.5, SE-05.1 and SE-05.4; `tidiedRoute` and `cornerCount` in
`manual-route.ts`; `tidySelectedLine` and `canTidySelectedLine` in
`preview-canvas.svelte`; the line items in
`canvas-context-menu-view.svelte`.
Do: Tidy line in the popup and the line's context menu for a
hand-shaped line with more than 2 corners, one undo step; check that the
line menu has every item SE-05.4 names (Tidy line, Reset line, reverse
the flow, zoom, delete) with its shortcut and keyboard use, as in the
preview.
Tests: RL-12.5 behavior tests on both pages; the SE-05.4 line menu test
gains Tidy line and Reset line; vitest and the two e2e files.
Done when: RL-12.5 has a passing test on both pages; Handoff says
whether SE-05.1 and SE-05.4 are now fully tested.

## Part 8: Reset all positions, asking first (CV-05.1)

Status: Done

Read: CV-05.1; `reset-positions-dialog.svelte`, the canvas `...` menu and
the View menu items and Ctrl/Cmd+Shift+L in the preview.
Do: move the dialog into `canvas-ui/` so both pages render it; the canvas
`...` menu, View > Reset all positions and Ctrl/Cmd+Shift+L open it on the
real canvas; Cancel changes nothing. Confirming can do nothing yet if part
9 is not done; say so in Handoff.
Tests: CV-05.1 behavior tests on both pages; the dialog in the pixel
comparison; vitest and the two e2e files.
Done when: CV-05.1 has a passing test on both pages.

## Part 9: the layout itself (CV-05.2, TB-14.1)

Status: Done

Read: CV-05.2 and TB-14.1; `tidyLayout` in `auto-layout.ts` and its
tests; the reset in `preview-diagram.svelte.ts`; the core's layout
operations.
Do: move `auto-layout.ts` (and its tests) into `canvas-ui/` or the core,
whichever keeps UI code off the model; confirming the dialog lays out
every table and note as the preview does, leaves locked tables where they
are, puts every line back on its automatic route (bends and routes
cleared) and fits the view; one core operation, so it is one undo step.
Tests: CV-05.2 behavior tests on both pages (positions on the grid, no
overlaps, groups together, notes near their tables, lines reset, view
fitted); TB-14.1's "Reset all positions leaves a locked table where it
is" on both pages; vitest and the two e2e files.
Done when: CV-05.2 and TB-14.1's Reset clause have passing tests on both
pages.

## Part 10: one undo step and the 200-table budget (CV-05.3, PF-03.1)

Status: Done

Read: CV-05.3 and PF-03.1 (`07-platform.md`, only its auto layout
clause); `apps/web/tests/performance/` and `performance-budgets.json`
(read it, do not change existing budgets).
Do: a test that the whole reset is one undo step on both pages; a check
that laying out 200 tables takes under 500 ms, run in CI the way the
other budgets are (add the new budget entry with the owner's PF-03.1
number; never loosen an existing one).
Tests: CV-05.3 behavior tests; the new budget check;
`bun run test:performance`.
Also (adviser, 2026-12-04, from part 9's Handoff): the preview's fit to
view never zooms below 45%, while the real canvas's has no lower limit,
so after Reset all positions (and Fit to view, Shift+1, opening a
diagram) the two pages show different zooms. Make the real canvas's fit
stop at the preview's limit, find every place that fits the view, and
add a behavior test on both pages (CV-05.2 and the fit's own criterion);
then the CV-05.2 test can check the fitted zoom again, not only that the
diagram is centred.
Done when: CV-05.3 has passing tests, the 200-table check runs in CI, and
the real canvas's fit to view stops at the same zoom as the preview's.

## Part 11: last part, speed, full suites and the pull request

Status: Done

First (adviser, 2026-12-04, from part 10's Handoff): fit to view must
match the preview exactly, not only its 45% limit. The real canvas keeps
48 px on every side; the preview keeps 40 px across and 64 px down and
centres a little lower. Read the preview's fit, make the real canvas's
the same, and extend the fit test on both pages to compare the zoom and
the diagram's place after a fit. Then the rest of this part.

Read: Handoff; `tests/performance/canvas-speed.spec.ts` (the PF-01.5
scenarios).
Do: add hand-shaped lines to the PF-01.5 speed scenarios (PF-01.5 waits
for them) and keep every budget green; check every new visible state is
in the pixel comparison; add CHANGELOG lines users would notice that
earlier parts left out. Locally run `bun run check`, `bun run test`,
`bun scripts/acceptance.ts` and `bun scripts/ci/links.ts` (and `cargo test`
then `cargo clean` only if Rust changed); never Playwright. Push, wait
for every check on #429 (e2e shards, performance, CodeQL), write the
pull request description (test plan as plain bullets, which criteria
are fully tested, for the adviser to tick) and mark it ready with
`gh pr ready 429`.
Done when: #429 is ready and every check on its head commit passed.

## Handoff

From part 11 (fit to view as the preview's, PF-01.5 with hand-shaped lines, CV-17.1):
- Fit to view: `ViewportState.fitTo` now uses the preview's `fitBounds` numbers: 40 px at each
  side and 64 px above and below (the preview's `margin` 80 and `margin * 1.6`), and centres on
  the box's middle plus 24 diagram units down, so the diagram sits 24 units high. Zoom to
  selection shares it. Not changed: an empty diagram (the real canvas centres the origin at
  100%, the preview fits an 800 by 600 box at 0,0).
- Tests: `viewport-state.svelte.test.ts` (4, CV-17.1: a wide box leaves 40 px across, a tall one
  64 px down, both centred 24 units high). New cross-page behavior test in
  `canvas-behavior.spec.ts` (after SE-05.1): Fit to view at 2400x1400 and 1100x700 and Shift+2
  on `orders` read the zoom readout and every drawn table's place relative to the canvas on both
  pages; the real one must match within 1.5 px. CV-17.1 in `01-canvas-editor.md` now names the
  margins and the lift (still unticked).
- PF-01.5: `generateDiagram` has `handShapedLineEvery`; the PF-01.5 scenarios shape the line from
  every 5th table by hand (80 routes at 500 tables, 320 at 2,000; tables that start a row keep
  the automatic route). Checked with `readDiagramFile`: the generated file reads.
- Pixel comparison: every new visible state of this task is compared (labels, hover, handles,
  hand-shaped lines in the fixtures, the line popup and menu with Tidy line and Reset line, the
  reset dialog, the lock icon). The laid-out diagram after Reset all positions is not compared
  as pixels: it is the same tables in new places (the core parity test checks the places and the
  objects are compared elsewhere), and at a 45% fit the two canvases do not keep the diagram at
  the same fraction of a pixel, which `compareRect` needs.
- CHANGELOG: the fit line now names the preview's framing too.
- Local: vitest 241, `bun run check`, `bun scripts/acceptance.ts`, `bun scripts/ci/links.ts`
  clean. No Rust change.
- First CI run (9b707a8): every check passed except the new CV-17.1 cross-page test:
  opened at 1100x700, the real canvas does not draw `audit_events`, which `openSample` waits for.
  Fixed: both pages open at 1600x1000 and the window is resized before the fit. Performance
  passed with the hand-shaped lines: PF-01.5 at 500 and 2,000 tables had no long task and at
  most 0.5% dropped frames (2,000 tables at 15%, longest frame 33 ms).
- Second CI run (1c76c84): every check passed, CodeQL too. The pull request description lists
  the criteria fully tested here (RL-12.1 to RL-12.6, RL-04.3, RL-10.3, CV-05.1 to CV-05.3,
  CV-17.1, TB-14.1, the line menu items of SE-05.1 and SE-05.4) and the partly tested ones
  (PF-03.1: only auto layout; PF-01.5: enum and attribute badges and presentation drawings
  still missing). Marked ready. Every part is Done; next is the adviser's merge.

From part 10 (one undo step, the 200-table budget, fit to view's 45% floor; CV-05.3, PF-03.1,
CV-17.1):
- Fit to view: `ViewportState.fitTo` (`state/viewport-state.svelte.ts`) never zooms below the
  new `lowestFitZoom` (0.45, as the preview's `fitBounds`). It is the only fit on the real
  canvas, so Fit to view (button, `...` menu, zoom menu, Shift+1, context menu), opening a
  diagram without a saved view, zoom to selection (Shift+2, as the preview's `fitBounds` does
  too) and the fit after Reset all positions all stop there. Not changed (still differs from
  the preview, not asked for): the real fit's margin is 48 px on every side, the preview's 40
  px across and 64 px down, and the preview centres 24 units lower.
- CV-17.1 reworded to the preview (45% floor, larger diagram centred, opening and zoom to
  selection the same) and unticked (acceptance README count now 220). CHANGELOG: a Changed line.
- Tests: `state/viewport-state.svelte.test.ts` (3, CV-17.1). Behavior (both pages, after
  TB-14.1's reset test): CV-05.3 (one undo puts every table back in diagram units and the
  hand-shaped line's route, Undo then disabled; Redo lays it out the same way, Redo disabled)
  and CV-17.1 (at 2400x1400 the sample fits above 45% with every table 20 px inside the canvas;
  at 1600x1000 the laid-out sample fits at exactly 45%, centred within 40 px). CV-05.2 checks
  the 45% zoom again (readout and table width) besides centring. `canvas.spec.ts`: CV-17.1 now
  opens 3 generated tables (12 in a row went under 45%); CV-16.1 and CV-16.2 open the
  1,000-table diagram at a saved 10% view (new helper `startAtView`), since a fit at 45% no
  longer brings over 150 tables into view.
- Budget: `performance-budgets.json` has a new `autoLayout` entry (200 tables, 500 ms, 2
  attempts; existing budgets untouched). `tests/performance/auto-layout-speed.spec.ts` opens a
  generated 200-table diagram (groups of 25, a note every 40, two far links), wraps the page's
  `Worker` to time each `layout.auto` request to its answer, runs Reset all positions, checks it
  is one undo step and undoes it; a miss is measured once more. Locally the layout alone
  (`autoLayoutOperations`) took 1 to 11 ms for 200 tables. `scripts/ci/changes.ts` now counts
  `features/canvas-ui/` (the shared layout and canvas parts) as a canvas change, so the
  `performance` job runs when they change (`workflow-gates.test.ts` covers it); the CI comment
  in `ci.yml` and `11-ui-architecture.md` name the new check.
- Not run locally (no Playwright): the behavior, `canvas.spec.ts` and performance changes; CI on
  #429 runs them. Vitest 240, `bun run check` clean, `bun scripts/acceptance.ts` and
  `bun scripts/ci/links.ts` clean.
- First CI run (d063980): the new auto layout budget passed (1.7 s for the whole test). Fixed
  in the next commit: `canvas.spec.ts` CV-17.1 still counted 12 tables; at 45% the real canvas
  draws only the tables near the view, so the CV-05.2, CV-05.3 and CV-17.1 behavior tests now
  zoom out to 25% with the Zoom out button (`showEveryTable`) before reading every table, and
  check centring across only (`expectCentredAcross`, from the table nearest the middle; drawn
  heights change with the level of detail, the unit test checks both directions). Found: in
  the preview, Shift+1 does nothing right after the reset dialog closes (the focus is on the
  `...` button, where canvas keys are ignored); the real canvas fits. Not changed (preview); the
  tests use the Fit to view button. PF-01.5 at 2,000 tables and 15% missed once (one task of
  51 and 56 ms in its two attempts); it opens at a saved view, so the fit change does not reach
  it. If it misses again, it is a flaky budget for the adviser.
- Second CI run (6531e29): performance and every other shard passed; on the real canvas the
  zoom out loop overshot to 10% (its readout follows the glide), fixed by waiting for the view
  to stop before each step.

From part 9 (the layout itself, CV-05.2, TB-14.1):
- Shared code: `canvas-ui/auto-layout.ts` (moved from the preview with its tests, now named
  CV-05.2), generic over the table type (`LayoutTable`, `LayoutRelationship`, `LayoutGroup`,
  `LayoutNote`); the preview's `reset-positions-dialog.svelte` imports it from there and behaves
  as before.
- Core: the protocol's `layout.auto` request (it was specified but not built) now runs it. Payload
  `{ scope: "all", label, snap_step? }` (label and snap_step added; `requests.ts` and
  `09-core-interface.md` updated), result `{ revision }`. `ts-core/auto-layout.ts`
  (`autoLayoutOperations`) reads the document (heights as the light index, with comments shown
  or not) into `tidyLayout` and returns one `layout.move` (every unlocked table and every note)
  plus `layout.route null` for each line with a bend or route. `tool-requests.ts` records them
  with the new `applyAsOneStep` (shared with `apply` in `editing-requests.ts`), so it is one undo
  step and redo replays the operations. A diagram without tables records nothing; `{ ids }` is
  `unsupported`, a read-only diagram refuses it. The core imports the layout from
  `#lib/features/canvas-ui/` (allowed by the lint rule, which only guards UI code), so the
  preview and the core share one algorithm.
- Real canvas: `CoreSession.layOutDiagram(label, snapStep)`, `TableActions.resetAllPositions()`
  (snap step 12 when snapping is on, else whole units; undo label "All positions reset", as the
  preview names it; a refused change shows the usual toast), and `diagram-canvas.svelte`'s
  `onConfirm` closes the dialog, resets, then after a tick runs `view.fitToView`.
- Decision (from the preview): the layout places locked tables as if they moved and then leaves
  them, so another table may land on a locked one. CV-05.2 reworded to say so (unticked).
- Tests: `core/ts-core/auto-layout-acceptance.test.ts` (5): the online shop fixture through
  `layout.auto` gets exactly the preview's `tidyLayout` positions for its sample (snap on and
  off), every bend and route cleared, sizes and schema untouched; TB-14.1 two locked tables stay;
  one undo restores the layout and redo repeats it, with the undo label; empty, `{ ids }` and
  read-only cases. Behavior (both pages, in `canvas-behavior.spec.ts` after CV-05.1, helpers
  `resetAllPositions` and `tableBoxes`): CV-05.2 (all 17 tables in view, distances on the 12
  grid, no overlaps, referenced left of referencing, groups hold their tables only, notes under
  a table at its left edge, the shipments->orders line offers Reset line before and not after)
  and TB-14.1 (users and orders locked keep their distance while products moves). The
  fixture type in `design-parity-pages.ts` now has `group_id`. Not run locally (no Playwright on
  the laptop); CI on #429 runs them. Vitest 237, `bun run check` clean.
- CI on #429 (head 9dd68bd, after merging develop, which #429 conflicted with so no CI ran):
  everything passed except the CV-05.2 preview test, whose "every table in view" check was
  wrong for the preview; fixed in the next commit to check the laid-out tables are centred in
  the canvas and the view zoomed out. Found (not changed, older than this task, CV-17): the
  preview's fit to view never zooms below 45% ("the rest is a pan away"), the real canvas's
  `viewport.fitTo` has no such floor, so after Reset all positions the sample (about 3300 units
  wide) is fully in view on the real canvas but runs past both sides in the preview. The
  adviser may want a parity fix for fit to view.
- No new pixel comparison: the dialog is in it (part 8); the laid-out diagram is drawn with the
  same components, and the vitest parity test pins identical positions. Part 11 may add a
  comparison after the reset if it wants one.
- For part 10: the whole reset is already one undo step (tested in the core); the e2e CV-05.3
  test can confirm, undo with Ctrl/Cmd+Z and compare every table box with the boxes before. The
  layout runs in the worker inside `layout.auto`; a 200-table budget can time
  `autoLayoutOperations` or the request.
- CHANGELOG: one Added line for Reset all positions.

From part 8 (Reset all positions, asking first, CV-05.1):
- Shared code: `canvas-ui/reset-positions-dialog-view.svelte` (props `isOpen`, `onOpenChange`,
  `onConfirm`). The preview's `design-preview/reset-positions-dialog.svelte` keeps its layout
  (`tidyLayout`, `diagram.resetAllPositions`, then `fitToView` after a tick) and renders the
  shared view; it looks and behaves as before.
- Real canvas: `LayoutState.isResetPositionsDialogOpen` (not remembered); the controls' `...`
  menu (`canvas/canvas-controls.svelte`) ends with a separator and "Reset all positions…", as in
  the preview (disabled when the diagram cannot be edited); `canvas/diagram-canvas.svelte`
  renders the dialog. Confirming only closes it for now: part 9 replaces the `onConfirm` in
  `diagram-canvas.svelte` with the layout (one core operation, then fit to view).
- Decision (from the preview): the preview opens the dialog only from the canvas `...` menu and
  its command palette; it has no View menu item and no Ctrl/Cmd+Shift+L, and the real editor has
  no command palette yet (NV-03). CV-05.1 reworded to say so (unticked); no View item or
  shortcut added.
- Tests: behavior (both pages) CV-05.1 (the menu item opens the dialog with Cancel and Reset all
  positions, Cancel and Escape each close it, every table stays where it was, nothing to
  undo); parity CV-05.1 the dialog in both themes (the `...` menu is used with the comparison
  style off: `chooseInCanvasMenu`'s toggle is now the top-level `setComparisonStyleOff`). Not
  run locally (no Playwright on the laptop): CI on #429 runs them. Vitest 232, `bun run check`
  clean.
- No CHANGELOG line yet: the dialog does nothing on the real canvas until part 9, which adds
  one for Reset all positions.

From part 7 (Tidy line and the line menu, RL-12.5, SE-05.1, SE-05.4):
- Owner, 2026-12-04 (through the adviser): the laptop hangs, so parts no longer run Playwright
  (e2e or performance) locally. Run vitest and `bun run check` only; CI runs the e2e suites.
  Say in Handoff which e2e tests were added but not run.
- Real canvas: the selected line's edge publishes `cornerCount` and `tidiedRoute()` in
  `CanvasState.selectedRoute` (`edges/relationship-edge.svelte`, new `tableEnds` derived); the
  route comes from the new `tidiedRelationshipRoute` in `relationship-route.ts` (the preview's
  shared `tidiedRoute` with our boxes). For that the selected hand-shaped line gets every table
  box as `obstacles` (`flow-elements.ts`, like a bent line). `canvas-view.svelte` has
  `canTidySelectedLine` and `tidyLine`, passed to `relationship-popup.svelte` (new
  `canTidyLine`/`onTidyLine`) and to the line's context menu. The core gets it through the new
  `RelationshipActions.tidyLine` (`layout.route`, undo label "Relationship line tidied", as the
  preview names it): one undo step.
- Decision (from the preview): the popup offers Tidy line only for a hand-shaped line with more
  than 2 corners, the line's context menu for every hand-shaped line. RL-12.5 reworded to say
  so (unticked). Both pages tidy the sample's shipments->orders line to the same route (checked
  in diagram units: left out of shipments 20 units, up, into orders).
- Tests: behavior (both pages) RL-12.5 (popup and menu, fewer than 3 corners, right angles,
  across no table, still hand-shaped, popup offers it no more, one undo, an automatic line
  offers it nowhere) and SE-05.4 a line's menu (exact items for a hand-shaped and an automatic
  line, Zoom to it and Delete shortcuts, ArrowDown then Enter runs Tidy line, undo); parity
  RL-12.5 a hand-shaped line's expanded popup and its menu (both themes); the SE-05.1 menu
  test and the CV-19.4 menu parity test no longer drop Tidy line as a later slice (the helper
  `hideLaterSliceItems` is gone). The shared unit test is now named RL-12.5.
- Run: vitest 232 passed, `bun run check` clean. Before the owner's stop, these passed
  locally: RL-12.5 and SE-05.4/SE-05.1 behavior on both pages, the RL-12.5 parity test and the
  CV-19.4 menu parity test (both themes). The full run of the behavior, parity and selection
  files was stopped at 279 passed, with 3 timeouts at about 30 s under load that this part does
  not touch (verify on CI): CV-04.1 minimap parity (dark), SN-02.1 a new note (real), SE-08.2
  zoom to a group, a note and a line (real). The rest of those files was not run.
- SE-05.1 and SE-05.4: every item they name is now on both canvases and tested on both pages
  (SE-05.1 menu comparison and long press; SE-05.4 several-tables menu, line menu with
  shortcuts and keyboard, `selection.spec.ts` keyboard on the table menu). Both look fully
  tested once CI is green; the adviser can tick them with RL-12.5.
- CHANGELOG: the shaping line now also names Tidy line.

From part 6 (following tables, saving and Reset line, RL-12.4, RL-12.6):
- Real canvas: a stored route already followed its tables (part 4's `manualRelationshipRoute`
  draws it between the tables as they are now); now tested. Reset line looks at `route` as well
  as `bend` everywhere, as in the preview: the popup's prop is now `canResetLine`
  (`canvas/relationship-popup.svelte`, set in `canvas-view.svelte` from `bend || route`), the
  line's context menu offers it for `bend || route`, and the double-click on the line (or the
  grip) in `edges/relationship-edge.svelte` resets either. All still call
  `setBend(id, null)`, which clears both (part 3).
- Parity: `tests/design-parity/preview-fixtures.ts` now writes the preview's routes
  (`shipments.order_id->orders.id`, blog `comments.author_id->users.id`) into the fixtures
  (rebuilt); `hand-shaped-lines.ts` is deleted and nothing is hidden for hand-shaped lines or
  their labels any more; the fixture test checks every sample route lands in the file. With
  the routes in the fixtures, the real canvas draws shipments->orders exactly as the preview
  (part 5's "340 and 630" was the automatic route; behavior tests using that line now start
  from the stored route on both pages, and all still pass).
- Found: the blog's hand-shaped line runs above the diagram's top (y -20). At 100% the
  preview's lines share one SVG layer, and that line moved the layer's corner, which changed
  how the comments self-reference line was antialiased (4 to 6 pixels in group discussion; the
  line geometry was identical). Fixed in the comparison only: at 100% the preview's line SVG
  gets `outline: 200px solid transparent` (`hiddenStyles` in `design-parity-pages.ts`), which
  keeps the layer's corner fixed. Taking the lines' own layers away instead broke other lines.
  Verified on macOS only; if CI on Linux shows line or group differences in the 100% tests,
  look there first.
- Tests: behavior (both pages) RL-12.4 (moving shipments then orders: the row runs move with
  their rows, the vertical runs and middle run stay, both undos restore it) and RL-12.6 (Reset
  line from the popup's Options, the line's context menu, and a double-click, each back to the
  same automatic path with the grip, an automatic line's menu has no Reset line, one undo puts
  the shape back); `canvas.spec.ts` RL-12.4 (real only: slide a run by hand, move shipments,
  Save to file has `route` and no `bend`, opening the file draws the same path). Vitest 232,
  parity 56 passed, behavior and canvas specs 255 passed (SE-10.1 Arrange on the preview
  failed once under load, then 6 of 6 on rerun; untouched by this part), `bun run check`
  clean.
- CHANGELOG: the shaping line now also says the line follows its tables and Reset line.
- RL-12.4 and RL-12.6 have passing tests on both pages; ready to tick.

From part 5 (dragging the handles, RL-12.2, RL-12.3):
- Real canvas: `edges/relationship-edge.svelte` passes `startReroute` to `RouteHandles`, the
  preview's reroute gesture: the route at the press (`handleRoute`, the stored route or the
  drawn automatic line read with `manualRouteFromPoints`), the target snapped
  (`layout.snap(handleStart + pointer delta)`), `routeWithSegmentMoved`/`routeWithCornerMoved`
  with the ends as drawn now, `normalizedRoute` on drop. While dragging the route lives in
  `CanvasState.liveRoute` (like `liveBend`), followed on the window with the same 3 px
  threshold and `scrollAtEdgeDuring` for edge scrolling; on drop it goes to the core once:
  `canvas.callbacks.shapeRelationshipLine` (wired in `shell/diagram-editor.svelte`) calls the
  new `RelationshipActions.setRoute` (`layout.route`, undo label "Relationship line moved",
  reset with null labelled "Relationship line reset"). `storedRouteOf` in
  `relationship-route.ts` turns a `ManualRoute` into the file shape. Hover is off while a
  route is live.
- Decision (from the preview): pressing the body of a hand-shaped line only selects it (no
  bend, no undo step); tested in the RL-12.2 corner test. The cursor comes from the handles
  (`ns-resize`/`ew-resize` pills, `move` dots), as in the preview.
- Found: the real canvas's automatic route for `shipments.order_id->orders.id` differs from
  the preview's (real `x 340, y 445, x 630`, preview `x 300, y 330, x 640`); the other lines
  matched. Not changed here (the tests read each page's drawn line); the adviser may want a
  parity look. The double-click on a hand-shaped line still checks only `bend` (part 6).
- Tests: behavior (both pages) RL-12.2 corner (both segments move, right angles, rest stays,
  4 dots and no grip after, body drag changes nothing, one undo), RL-12.2 segment (slide
  ignores the pointer across, then a merge of two vertical runs to 2 corners, three undos
  back one drag each), RL-12.3 (the row corner and the row run each add a step 20 units past
  the table, the line stays on the row), CV-01.4 "a line's corner handle" edge scroll; the
  three shared unit tests in `canvas-ui/manual-route.test.ts` now carry RL-12.2/RL-12.3. All
  use `shipments.order_id->orders.id` after Shift+1 then Shift+2 (zoom about 0.66 to 0.70),
  helpers `selectSteppedLine`, `handleAt`, `dragBy`, `expectRightAngles` in the spec. Vitest
  232, both e2e files 275 passed, `bun run check` clean.
- CHANGELOG: one Added line for shaping a line by hand (saying file format version 4).

From part 4 (handles on a selected line, RL-12.1):
- Shared code: `canvas-ui/manual-route.ts` (moved from the preview, with its tests; it now
  owns the `ManualRoute` type, which `sample-schema.ts` re-exports) and
  `canvas-ui/route-geometry.ts` (`Point`, `Side`, `LineEnd`, `Rectangle`, `RelationshipPath`,
  `RouteTable` = `{ x, y, width }`, `lineStub`, `tableEdgeX`, `outwardDirection`,
  `simplifiedPoints`, `roundedPolyline`, `segmentCrossesRectangle`, moved out of the preview's
  `table-geometry.ts`, which re-exports them). `manualRoutePath` now takes the two row middles
  (`fromY`, `toY`) instead of column ids; the preview passes `columnRowMiddle(...)`. New
  `visibleRouteHandles(route, ends, zoom, grip)` (segments under 36 px on screen and handles
  within 16 px of an automatic line's grip left out; `grip` null for a hand-shaped line) and
  `canvas-ui/route-handles.svelte` (the pills and dots, sized by `/ zoom`, props
  `onSegmentPointerDown` and `onCornerPointerDown(event, handle, handleStart)`, the same
  arguments as the preview's `startReroute`). The preview renders both; it looks and behaves
  as before.
- Real canvas: `relationship-route.ts` has `manualRouteOf` (file shape to `ManualRoute`) and
  `manualRelationshipRoute(from, to, isSelfReference, route)` (draws a stored route between
  the tables as they are now; `automaticMiddle` from the automatic route).
  `edges/relationship-edge.svelte` draws `data.relationship.route` when set (so a stored route
  already follows its tables, part 6 still needs its tests), leaves the grip off a
  hand-shaped line as the preview does, and while selected shows the handles in a
  `ViewportPortal` (front, z-20, like the grip). An automatic line's handles come from
  `manualRouteFromPoints(route.points, ...)`, as in the preview. Pressing a handle does
  nothing yet: part 5 passes `onSegmentPointerDown`/`onCornerPointerDown` to `RouteHandles`
  in the edge (the preview's drag is `startReroute` and the `reroute` gesture in
  `preview-canvas.svelte`), and must also decide what dragging the body of a hand-shaped line
  does (it still sets a bend today, which clears the route).
- Parity: the preview no longer hides `[data-line-segment], [data-line-corner]`; the CV-19.4
  selected line test checks 2 corners on both pages and compares the line with its handles
  (both themes pass). Hand-shaped lines are still hidden (`handShapedLineIds`).
- Tests: `canvas-ui/manual-route.test.ts` 2 new RL-12.1 cases (short segments by zoom, under
  the grip); behavior test RL-12.1 on both pages (`payments.order_id->orders.id`, fitted with
  Shift+1 then 2 steps out, bent down 40 px first so the grip leaves the vertical run's middle;
  every corner and every segment of 36 px or more has its handle at its place and size, none
  on shorter ones). `orders.user_id->users.id` is a poor line for handles: its rows are 26
  apart, so its corners sit under the grip. On the real page at 100% the right part of the
  diagram is under the Issues panel; Shift+1 fits it beside the panel.
- No CHANGELOG line yet: handles alone do nothing for users; part 5 adds one with dragging.

From part 3 (hand-shaped lines in the file and the core, no UI):
- File format version 4: `layout.relationships[id].route` =
  `{ from_side, to_side, vertical_xs, horizontal_ys }` (sides `left`/`right`, absolute
  canvas units, `horizontal_ys` one fewer than `vertical_xs`, both empty for a straight
  line), the preview's `ManualRoute` in snake case. Step `from-3-to-4.ts` only moves the
  version on. The schema refuses a bend next to a route (`dependentSchemas`; Ajv strict mode
  refuses `not: { required }`). Fixtures: every version 3 file bumped to 4,
  `upgrade/blog-version-3.dbts.json` added, `newer/` renamed to `*-version-5`,
  `valid/every-field` has a route on relationship `01a2291d-7571-7159-88b6-0c151bfe98fd`.
- Decision (from the preview, written in `06-data-model.md` and `09-core-interface.md`): a
  line has a bend or a route, never both. Setting one removes the other; `layout.bend` null
  and `layout.route` null both reset the line (remove both, keep `flow_reversed`). So the
  real canvas's existing Reset line (`relationshipActions.setBend(id, null)` in
  `canvas-view.svelte` and `relationship-popup.svelte`) already clears a route; only its
  `canResetLine`/`hasBend` checks must also look at `route` (part 6).
- Core: `layout.route { id, route | null }` in `core-protocol/src/operations.ts` and
  `ts-core/operations/layout-operations.ts`, one undo step, rounds every x and y (as the
  preview's `placeRelationshipRoute`), refuses a bad route with `invalid_op`. Relationship
  render data now has `route` (`RelationshipRoute | null`); new types `RelationshipLayout`
  and `RelationshipRoute` in `core-protocol/src/model.ts`. Conformance checks for
  `layout.route` added.
- Not done here: the real canvas does not draw `route` yet, the parity fixtures
  (`tests/design-parity/preview-fixtures.ts`) still leave preview routes out and
  `handShapedLineIds` still hides those lines; parts 4 to 6 add routes to the fixtures,
  draw them and un-hide them. No CHANGELOG line yet: the part that makes hand-shaped lines
  visible adds one, saying diagrams are saved in file format version 4 and older files open
  as before.
- Tests: file format 40 (RL-12.4 upgrade from 3, round trip, route or bend), core-protocol 8,
  app vitest 230 (5 new in `relationship-acceptance.test.ts`, describe "line shaped by
  hand"), parity fixture test 4, `open-and-save.spec.ts` 9; `bun run check` clean.

From part 2 (hover a line, RL-04.3, and label stacking):
- Shared code: `canvas-ui/line-hover.ts` (`lineHoverText`, types `HoveredLine` and
  `HoveredLineEnds`, `lineHoverTooltipOffset` = 14 px) and
  `canvas-ui/line-hover-tooltip.svelte` (`role="tooltip"`, `data-line-hover-label`).
  The preview's tooltip and its text now use them; it looks and behaves as before.
- The preview has no hover delay: the tooltip shows on the first pointer move over
  the line and follows it. The real canvas does the same. RL-04.3 matched the preview,
  so it was not reworded.
- Real canvas: `CanvasState.setHoveredLine`, `hoveredLine` (with the pointer),
  `hoveredRelationshipId` and `isLineHovered(id)` (per line `IdFlags`, so a pointer move
  wakes only the tooltip). `edges/relationship-edge.svelte` sets it from the hit area's
  `pointermove` (not while a button is held, a line is drawn or bent), clears it on
  `pointerleave`, a primary press and when the edge is destroyed, and draws the line
  highlighted while hovered. `canvas-view.svelte` adds the hovered line's columns to
  `highlightedColumnIds` and draws the tooltip in the canvas container; the names come
  from the render cache, and a column the render data leaves out (a unique referenced
  column at Keys only) is looked up once with `session.objectDetail`.
- The real hit area is now 12 wide (was 14), as the preview's.
- Label stacking: the real canvas already stacked like the preview (Svelte Flow lifts a
  selected node to z-index 1000, above the label's z-10 in the front portal; an unselected
  node is z 0). Part 1's note that labels draw above every table was wrong; nothing
  changed, the new RL-10.3 test covers it on both pages.
- Tests: `canvas-ui/line-hover.test.ts`; behavior tests (both pages): RL-10.3 a selected
  table covers an overlapping label, RL-04.3 hover (text, place by the pointer,
  highlighted line and rows, follows, leaves, 1:1), RL-04.3 no tooltip while a line is
  dragged or a lasso crosses lines; parity: RL-04.3 hovered line, both tables and the
  tooltip in both themes. Both e2e files passed in full (265), vitest 225.
- CHANGELOG: one Added line for the line hover.
- Setup notes (from part 1): a fresh worktree needs `bunx --bun svelte-kit sync` in
  `apps/web` before `bunx --bun vitest run`. Playwright ran with Herd's Node:
  `export PATH="$HOME/Library/Application Support/Herd/config/nvm/versions/node/v26.13.1/bin:$PATH"`.

From part 1 (line labels, RL-10.3), still useful:
- Shared code: `canvas-ui/line-label.ts` and `canvas-ui/line-label.svelte`; the
  real canvas keeps the choice in `layout.lineLabels` (not remembered, as in the
  preview) and `flow-elements.ts` puts `label` in each edge's data.
- The real editor's command palette has no column display or line label
  actions (the preview's palette has both); not in this task.
- Parity: `design-parity-pages.ts` hides the labels of hand-shaped lines
  (`handShapedLineIds`) on both pages with their lines. When parts 4 to 6 draw
  hand-shaped lines, un-hide both together.

Before part 1: the real canvas already had lines with a bend point
(RL-09.2), the relationship popup with Reset line for a bent line, the
line context menu (`canvas-context-menu-view.svelte` lists Tidy line and
Reset line when given), edge scrolling as in the preview for every drag
(`canvas-ui/edge-scroll.ts`), and file format version 3 (`locked` on
layout tables). The parity spec starts Chromium with `--disable-lcd-text`
and `--disable-prefer-compositing-to-lcd-text`; keep both.

## Log

- 2026-12-04 Adviser: task file, 11 parts.
- 2026-12-04 Part 1: line labels on the real canvas from shared `canvas-ui/line-label`, RL-10.3 tests on both pages and in the pixel comparison.
- 2026-12-04 Adviser: part 2 also makes line labels stack under a selected table, as in the preview.
- 2026-12-04 Part 2: line hover tooltip and highlight on the real canvas from shared `canvas-ui/line-hover`, RL-04.3 tests on both pages and in the pixel comparison; labels already stacked as in the preview, now tested.
- 2026-12-04 Part 3: file format version 4 with `route` on a relationship layout (upgrade from 3), core `layout.route`, route in render data; a line has a bend or a route, never both, and Reset line clears both.
- 2026-12-04 Part 4: `manual-route.ts` moved to `canvas-ui/` with shared `route-geometry.ts` and `route-handles.svelte`; a selected line on the real canvas shows segment and corner handles as in the preview, and a stored route is drawn; RL-12.1 tests on both pages and handles in the pixel comparison.
- 2026-12-04 Part 5: dragging a selected line's segment and corner handles on the real canvas, as in the preview (snapped, merged on drop, a step past the table from a row run), one `layout.route` undo step per drag; RL-12.2 and RL-12.3 tests on both pages.
- 2026-12-04 Adviser: part 6 also brings the preview's stored routes into the parity fixtures.
- 2026-12-04 Part 6: Reset line (popup, context menu, double-click) also resets a hand-shaped line on the real canvas; RL-12.4 and RL-12.6 tests on both pages and the RL-12.4 save and reopen test; the preview's routes are in the parity fixtures and hand-shaped lines are compared, not hidden.
- 2026-12-04 Part 7: Tidy line in the popup (more than 2 corners) and the line's menu on the real canvas, one undo step; RL-12.5 and SE-05.4 line menu tests on both pages and in the pixel comparison; RL-12.5 reworded to the preview; Playwright no longer run locally (owner).
- 2026-12-04 Adviser: no Playwright on the laptop (owner); parts push and read CI on draft #429.
- 2026-12-04 Part 8: the Reset all positions confirmation shared in `canvas-ui/`, opened from the real canvas's `...` menu (confirming does nothing until part 9); CV-05.1 reworded to the preview (no View item or shortcut), tested on both pages and in the pixel comparison.
- 2026-12-04 Part 9: Reset all positions lays the diagram out on the real canvas through the core's `layout.auto` (the preview's layout moved to `canvas-ui/auto-layout.ts` and shared), one undo step, locked tables stay, lines reset, view fitted; CV-05.2 reworded for locked tables; CV-05.2 and TB-14.1 tests on both pages and a core parity test.
- 2026-12-04 Part 9: merged develop (#429 conflicted, so CI had not run); CV-05.2's view check fixed for the preview's 45% fit floor, a fit-to-view parity gap noted in Handoff.
- 2026-12-04 Adviser: part 10 also makes the real canvas's fit to view stop at the preview's 45%.
- 2026-12-04 Part 10: fit to view on the real canvas stops at the preview's 45% (CV-17.1 reworded); CV-05.3 one undo step tested on both pages; PF-03.1's 200-table auto layout budget checked in the performance job.
- 2026-12-04 Part 10: CI fixes for the new tests (every table read at 25%, centring across, the Fit to view button in the preview).
- 2026-12-04 Part 10: the zoom out steps in the reset tests wait for the real canvas's glide.
- 2026-12-04 Adviser: part 11 first makes fit to view match the preview's margins and centring.
- 2026-12-04 Part 11: fit to view uses the preview's margins and centring (compared on both pages), PF-01.5 runs with hand-shaped lines, CHANGELOG fit line updated.
- 2026-12-04 Part 11: the CV-17.1 cross-page test opens at the usual window before resizing.
- 2026-12-04 Part 11: every check on #429 passed; pull request marked ready.
