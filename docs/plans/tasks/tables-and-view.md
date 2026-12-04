# Tables and view on the real canvas, matching the design preview

Issues: #393 (TB-13), #394 (TB-14), #389 (CV-21), #390 (CV-22), #391
(CV-23), #392 (CV-24), #4 (CV-04), #2 (CV-02), #100 (NV-07), #28 (TB-10),
#73 (GR-02 and the other GR criteria), #80 (SN criteria).
Criteria: TB-13.1, TB-14.1, CV-21.1, CV-22.1, CV-23.1, NV-07.2, CV-02.3,
CV-04.1 to CV-04.3, CV-24.1, TB-10.1, the Collapse, Lock and Focus items of
SE-05.1 and SE-05.4, SE-10.1's locked part, and the parts #421 left
untested in GR-02.1, GR-03.2, GR-04.1, GR-05.1, GR-09.1, SN-01.1, SN-02.1
and SN-03.1 (all in `docs/plans/acceptance/01-canvas-editor.md`; read only
the criteria your part names).
Worktree: worktrees/tables-and-view.
Branch: feat/tables-and-view (one branch for every part).
Pull request title: `feat:[#393] tables and view on the real canvas,
matching the design preview`, opened by the last part.
Commits: `feat:[#<issue of the part's feature>] summary`
(`test:[#N] ...` for a part that only adds tests). E2E_PORT: 4193.

Rules for every part:
- The design preview (`/d/online-shop`, `apps/web/src/lib/features/design-preview/`)
  already has every feature here except the dots grid. The real canvas
  must match it exactly, look and behavior (drag targets, cursors, hover
  areas, double-click actions, menus, shortcuts). Build from the preview's
  own components: move what is needed into
  `apps/web/src/lib/features/canvas-ui/` so both canvases render it. Never
  change how the preview looks or behaves, except for CV-02.3 (part 8,
  approved by the owner on 2026-12-04).
- If a criterion disagrees with the preview, the preview wins: reword the
  criterion in `01-canvas-editor.md` to match it and leave it unticked.
- Behavior tests run the same steps on both pages
  (`apps/web/tests/e2e/canvas-behavior.spec.ts`, helpers in
  `canvas-behavior-pages.ts`); new visible states go into the pixel
  comparison (`tests/e2e/design-parity.spec.ts`, `design-parity-pages.ts`).
  Test names start with exactly one criterion ID.
- UI code never touches the model: changes go through the core
  (`apps/web/src/lib/core/ts-core/operations/`, sent by `CoreClient`), each
  as one undo step.
- Real canvas: `apps/web/src/lib/features/canvas/` (`canvas-view.svelte`,
  `canvas-state.svelte.ts`, `flow-elements.ts`, `nodes/`,
  `canvas-controls.svelte`), shared parts in `features/canvas-ui/`
  (`table-card/`, `canvas-context-menu-view.svelte`), `features/inspector/`,
  `features/tables-panel/`, `features/issues/`. Preview: `design-preview/canvas/`
  (`preview-canvas.svelte`, `table-node.svelte`, `canvas-controls.svelte`
  for the canvas `...` menu, `canvas-context-menu.svelte`,
  `canvas-minimap.svelte`), `design-preview/editor-preview-state.svelte.ts`,
  `design-preview/inspector/inspector-panel.svelte`,
  `design-preview/tables-panel/`. Find a feature with `grep -n`; the
  preview's comments name them ("feature 27" and so on).
- Keep the speed budgets: never change `performance-budgets.json` or the
  measuring code.

## Part 1: collapse a table (TB-13)

Status: Done

Read: TB-13.1; in the preview, `collapsed` in `preview-canvas.svelte`,
`table-node.svelte`, `canvas-context-menu.svelte` and the inspector; on the
real canvas, `nodes/table-collapsed-node.svelte` and the core's
`layout.collapse` (`core/ts-core/operations/layout-operations.ts`).
Do: the header chevron (on hover and when selected), the inspector's
"Collapsed on the canvas" and the table menu's Collapse, as in the preview,
through `layout.collapse` (one undo step, saved in the layout); lines meet
the header of a collapsed table.
Tests: TB-13.1 behavior tests on both pages; a collapsed table in the
pixel comparison; `cd apps/web && bunx --bun vitest run --reporter=dot 2>&1 | tail -15`;
the two e2e files above with `--workers=2 --reporter=dot`.
Done when: TB-13.1's every clause has a passing test on both pages.

## Part 2: locked tables in the file and the core (TB-14, no UI)

Status: Done

Read: TB-14.1; `docs/plans/06-data-model.md` (the layout `tables` entry,
`grep -n collapsed`), `packages/file-format/` (schema and fixtures),
`core/ts-core/operations/layout-operations.ts`, `core/ts-core/render-data.ts`.
Do: add `locked` (boolean, default false) to a table's layout in the data
model doc, the schema, its fixtures and the core, with a core operation to
lock and unlock (one undo step), render data carrying it, and copies
(`table.duplicate`, paste) never locked. Follow 06-data-model.md's rules on
format versions.
Tests: core unit tests named `TB-14.1 ...`; `bun run test` in the packages
you changed; `bun run check`.
Done when: the core locks and unlocks a table, saves and loads it, and
copies come out unlocked.

## Part 3: locked tables on the canvas (TB-14, SE-10.1's locked part)

Status: Done

Read: TB-14.1 and SE-10.1; `locked` in the preview (`preview-canvas.svelte`,
`table-node.svelte`, `canvas-context-menu.svelte`, the inspector);
`canvas-ui/arrange-tables.ts`.
Do: the lock icon in the header (a click unlocks), no resize handles, drags,
arrow keys, Arrange and Reset all positions leave it where it is; Lock in
the table menu and "Locked in place" in the inspector; as in the preview.
Tests: TB-14.1 and SE-10.1 behavior tests on both pages; a locked table in
the pixel comparison; unit and e2e as in part 1.
Done when: every clause of TB-14.1 and SE-10.1's "locked tables stay" is
tested on both pages.

## Part 4: focus mode (CV-21)

Status: Done

Read: CV-21.1; `focusMode` and `dimmedTableIds` in the preview
(`editor-preview-state.svelte.ts`, `preview-canvas.svelte` about lines
214-260, `canvas-controls.svelte`, `canvas-context-menu.svelte`).
Do: F, the canvas `...` menu and the table menu's Focus dim every table not
linked to the selected ones and the lines to them, as in the preview.
Tests: CV-21.1 on both pages; a focused state in the pixel comparison.
Done when: CV-21.1 is tested on both pages.

## Part 5: column display (CV-22)

Status: Done

Read: CV-22.1; `columnDisplay` in the preview (`editor-preview-state.svelte.ts`,
`preview-canvas.svelte`, `canvas-controls.svelte`); the real canvas's
`table-keys` and `table-compact` node types (`canvas-view.svelte`).
Do: every column, key columns only, or names only, from the canvas `...`
menu; lines to a hidden column meet the header.
Tests: CV-22.1 on both pages; the keys-only and names-only states in the
pixel comparison.
Done when: CV-22.1 is tested on both pages.

## Part 6: issue badges (CV-23)

Status: Done

Read: CV-23.1; `issueCount` and `onIssueClick` in the preview's
`table-node.svelte`, `preview-issues.ts`; `features/issues/`.
Do: a warning badge with the count in the header of a table the Issues
panel lists; a click opens the Issues panel at that table.
Tests: CV-23.1 on both pages; a badge in the pixel comparison.
Done when: CV-23.1 is tested on both pages.

## Part 7: search dimming and one open table (NV-07.2, TB-10.1)

Status: Done

Read: NV-07.2 and TB-10.1; the preview's `tables-panel/tables-panel.svelte`
(`matchesSearch`) and `table-list-item.svelte`, the search part of
`dimmedTableIds` in `preview-canvas.svelte`; the real
`features/tables-panel/tables-panel.svelte` and `expanded-tables.svelte.ts`.
Do: typing in the Tables list search dims the canvas tables that do not
match by name or column and highlights matching columns; clearing restores
them. Clicking a table in the list opens it and closes the one open before;
clicking its name closes it (one open table, not remembered per diagram).
Tests: NV-07.2 and TB-10.1 on both pages (`tables-list.spec.ts` may hold
TB-10 tests to update).
Done when: both criteria are tested on both pages.

## Part 7b: the Tables list search matches like the preview

Status: Done

Read: part 7's Handoff; the preview's `matchesSearch` in
`design-preview/tables-panel/tables-panel.svelte`; the real list's search
(`lib/state/table-search.svelte.ts`) and the core search it calls
(`core/ts-core/search.ts`, and who else uses it: `grep -rn` for its
exported names).
Do (adviser, 2026-12-04, by the owner's standing rule that the preview
wins on behavior): the Tables list search, and the canvas dimming that
follows it, match the way the preview does: a table matches when its
name or a column name contains the typed text, ignoring case; matching
columns as the preview highlights them. Keep the core's fuzzy search for
anything else that uses it (the command palette); change only what the
Tables list and the dimming use.
Tests: NV-07.2 and a Tables list search test on both pages with a term
the fuzzy search would match but the preview's rule does not (for
example letters in order but not together); the unit and e2e files part 7
ran.
Done when: both pages give the same results for any typed text.

## Part 8: dots grid (CV-02.3, preview change approved)

Status: Done

Read: CV-02.3; `docs/plans/11-ui-architecture.md` (`grep -n "CV-02.3"`);
how both canvases draw the blueprint grid (`grep -n -i grid` in
`canvas-view.svelte`, `preview-canvas.svelte`, `canvas/canvas-geometry.ts`).
Do: a per-user grid style, blueprint lines (as now) or dots, chosen from
View and the canvas `...` menu on both pages and remembered in the browser;
dots scale with zoom, lines keep their size on screen, both follow the
theme. Build it once in shared code (`canvas-ui/` or `canvas-geometry.ts`)
so both canvases draw the same; keep the grid on whole pixels (#424).
Tests: CV-02.3 on both pages; dots in light and dark in the pixel
comparison; run PF-01.4 once (`bun run test:performance -g "PF-01.4"`).
Done when: CV-02.3 is tested on both pages and PF-01.4 passes.

## Part 9: minimap, display (CV-04.1, CV-04.3)

Status: Done

Read: CV-04.1 and CV-04.3; the preview's `canvas/canvas-minimap.svelte` and
its use in `preview-canvas.svelte` and `canvas-controls.svelte`; how the
real canvas reads the light index (`canvas-state.svelte.ts`).
Do: move the minimap into `canvas-ui/` and show it on the real canvas,
docked above the bottom-right controls, every table, group and note in its
color from the light index, the view as a rectangle; Alt/Option+M and the
`...` menu toggle it, remembered; theme, accessible name, hidden in image
export.
Tests: CV-04.1 and CV-04.3 on both pages; the minimap in the pixel
comparison.
Done when: both criteria are tested on both pages.

## Part 10: minimap, moving the view (CV-04.2)

Status: Done

Read: CV-04.2; the minimap from part 9;
`apps/web/tests/performance/canvas-speed.spec.ts` (how PF-01.4 opens the
canvas).
Do: clicking or dragging in the minimap moves the view there, as in the
preview. Show the minimap during PF-01.4 and PF-01.5 (adviser's choice: the
scenarios gain the minimap; budgets and measuring code unchanged).
Also (adviser, from part 9's gap): under Keys only and Table names only
the real minimap must use the table sizes as drawn, as the preview's
does; add those two displays to the minimap's pixel comparison.
Tests: CV-04.2 on both pages; `bun run test:performance` twice.
Done when: CV-04.2 is tested and both speed checks pass with the minimap.

## Part 11: first-run tips (CV-24)

Status: Done

Read: CV-24.1; the tips in the preview's `preview-canvas.svelte` (about line
1261, `tipsStorageKey`).
Do: an empty diagram shows the "Start your diagram" card with the Table and
Keyboard shortcuts buttons; hiding it is remembered in that browser.
Tests: CV-24.1 on both pages; the card in the pixel comparison.
Done when: CV-24.1 is tested on both pages.

## Part 12: groups, the parts #421 left untested

Status: Done

Read: GR-02.1, GR-03.2, GR-04.1, GR-05.1, GR-09.1 and the groups tests in
`canvas-behavior.spec.ts` (`grep -n "GR-0"`).
Do: add the missing tests, and fix what they find, for: a table menu's
Move to group and New group; a group folder in the Tables list closing and
opening, not saved; a table in at most one group, no nesting, notes never
join; the group menu's Delete and Copy its tables (menu and Ctrl/Cmd+C);
the palette toggle the same size on screen at every zoom.
Tests: those criteria on both pages.
Done when: every clause of the five criteria has a passing test.

## Part 13: notes, the parts #421 left untested; menus check

Status: Done

Read: SN-01.1, SN-02.1, SN-03.1, SE-05.1, SE-05.4; the notes tests in
`canvas-behavior.spec.ts`.
Do: add tests, and fix what they find, for the canvas menu's Add a note
here, warm yellow by default, the text size saved; check that the table,
several-tables and group menus now offer Collapse, Lock and Focus where the
preview does, with tests. Also (adviser, from part 11's difference): a
table added from the tips card's Table button on an emptied diagram lands
where the preview puts it (about 68 px left of the view's middle; read
how the preview places it), changing the real canvas, never the preview;
check whether `T` and the toolbar's Table place it the same way in both.
Tests: those criteria on both pages.
Done when: the notes clauses and the menu items added in parts 1, 3 and 4
are tested on both pages.

## Part 14: last part, full suites and the pull request

Status: Done

Read: Handoff.
Do: CHANGELOG.md under Unreleased (Added) for what users see; check that
every new state is in the pixel comparison; run the full suites and fix
what fails. First make `SE-10.1 Arrange leaves locked tables ...` on the
preview page stable: it failed once in the full runs of parts 9 and 12
and passed when run alone, so find what it races (run it with
`--repeat-each=20` inside the full behavior file) and fix the test or the
cause, not by adding retries.
Tests: `bun run check`, `bun run test`, `bun scripts/acceptance.ts`,
`bun scripts/ci/links.ts`, the app's whole Playwright suite
(`cd apps/web && E2E_PORT=4193 bun run test:e2e --workers=2 --reporter=dot 2>&1 | tail -30`),
`bun run test:performance` twice.
Done when: every suite passes and the pull request is open, listing in
its description which criteria are fully tested (for the adviser to tick).

## Part 15: no edge scrolling the preview does not have

Status: Done

Read: the CI fix's notes in Handoff; how the preview handles a drag near
the canvas edge (`preview-canvas.svelte`); Svelte Flow's auto-pan options
on the real canvas (`grep -n -i autopan` in `features/canvas/` and
`node_modules/@xyflow/svelte` types).
Do (adviser, 2026-12-04, by the standing rule that the preview wins on
behavior): the real canvas scrolls the view while a table is dragged to
its edge, and the preview does not. Make the real canvas behave as the
preview for dragging tables, groups and notes, drawing a line from a
column dot, and the lasso: for each, check what the preview does and
match it.
Tests: a behavior test on both pages, named after the criterion that
covers dragging (find it with `grep -n "drag" docs/plans/acceptance/01-canvas-editor.md`),
dragging a table to the edge of the view and checking the view did not
move; the unit tests and the canvas-behavior file.
Done when: both pages behave the same at the edge and the test passes.
This is the last part again: run the full suites as part 14 did, push,
and say so (the pull request is #426, already open).

## Handoff

Second fix of the checks on pull request #426 (CI's e2e job, Linux x86): since `--disable-lcd-text`
(d5c8069), four dark parity tests (CV-19.3 online shop, CV-22.1 Keys only and Table names only,
CV-02.3 at 100%) each had one differing pixel in group fulfillment, on every run. Tests only, no
product change (owner's choice, 2026-12-04, after the findings below):
- The pixel is on the dashed arc of the group's top-left corner (`.group-border-corner::before`,
  clip point 22,14). The real canvas draws the same pixels with and without the flag; the preview
  changed. Without LCD text Chromium prefers giving boxes their own layer, so the preview's
  scrolling board (`.blueprint-grid`) gets one ("overlaps other composited content", the table
  cards' `will-change` layers), while the real canvas draws its groups on the page's layer.
  Chromium's software rasterizer then draws a few points of that arc a few levels apart; on arm64
  it stays under pixelmatch's threshold, on x86 one pixel does not.
- Tried on the real canvas, none drew the preview's arc: its own layer for the Svelte Flow
  viewport, the group node, the region or the corner; the same local coordinates as the preview
  (3040, 3600); a layer anchored at the preview board's origin (Chromium clips the viewport
  layer to the canvas, which a scroller's content layer is not). Matching it would mean drawing
  the real diagram on a scrolling board like the preview's.
- Fix: the parity spec also passes `--disable-prefer-compositing-to-lcd-text`, so Chromium makes
  the layers it makes when LCD text is on (both canvases draw groups on the page's layer, as on
  develop) while text stays grayscale. No threshold changed, the preview did not change.
- How to reproduce x86 locally: Docker Desktop's pulls hung here, so the amd64 image
  (`mcr.microsoft.com/playwright:v1.65.1-noble`) was fetched through the registry API from inside
  a container and loaded with `docker load`; the app built and served on the host (port 4193),
  reached from the container as `localhost` through a small port forwarder (the app needs a
  secure origin), tests run with `--platform linux/amd64` (about ten times slower; the spec's
  2 minute limit needs raising in a scratch copy).
Results: in the Linux image under amd64, the four failing tests 4 of 4 (before the fix the
same check showed CI's one pixel; every group of the online shop now differs by 0 pixels). The
whole design-parity.spec.ts in the Linux image (arm64), both themes: 47 passed and 3 light
tests timed out loading the page in the slow container (no pixel difference); those 3
passed when rerun, so 50 of 50. `bun run check` clean (one run hit a Bun segmentation fault in
svelte-check; the rerun passed).
Next: the adviser checks the pull request's checks and merges.

Part 15 (edge scrolling as in the preview) is done. The part's premise did not hold: the
preview does scroll at the edge (`startEdgeScroll` in `preview-canvas.svelte`): while any drag
but a pan is held within 40 px of an edge of its scroller (or past it), it scrolls 14 px a frame,
the same anywhere in that band, and re-applies the drag so the object stays under the pointer.
That covers tables, notes, groups, a new line from a column dot, a line's bend, a table's width,
a note's size and the lasso. So the real canvas now matches that instead of never scrolling:
- Shared `canvas-ui/edge-scroll.ts`: the band and step, `edgeScrollDirection` (the preview's
  loop now uses it, same behavior) and an `EdgeScroller` loop the real canvas runs.
- Real canvas: Svelte Flow's `autoPanOnNodeDrag` and `autoPanOnConnect` are off (they speed up
  with the depth into the band, up to 15 px: measured 1 px a frame 38 px from the edge, against
  the preview's 14). `scrollAtEdgeDuring` / `stopScrollAtEdge` in `canvas-view.svelte` run the
  scroller for table and note drags and new lines (Svelte Flow's own drags: after each step the
  last mouse move is dispatched again on the document so they follow), and for group moves, the
  lasso and note resizes (their move step runs again directly). `table-resize.ts` and
  `relationship-edge.svelte` reach it through two new `CanvasCallbacks`; the width resize is now
  measured in diagram units (`diagramPointAt`) so the edge stays under the pointer while the view
  moves (same result as before when the view does not move).
- Held objects stay drawn far from their saved place. The real canvas only builds what the core
  sends around the view, by saved place, so a long hold at the edge (1,500 px and more) dropped
  the dragged note, turned the dragged table into a name-only stub and left a moved group's area
  behind (the first full run caught the note; Svelte Flow's old auto-pan could reach this too).
  Now `showInBatches` keeps a node a drag holds (`dragging`, or in `localBoxes`, which a note
  resize now also uses) when the build drops it or has only a stub for it; `drawnBoxOf` places a
  held table at its local box for its group's area (`groupRegionFor` passes the index entry);
  and `showTableBox` sets `measured` too, since Svelte Flow skips drawing by the measured size.
  Not done: lines to a held table outside the core's window are not drawn until the drop.
- Known gap: a touch drag of a table or note (Svelte Flow follows touches, not the replayed mouse
  move) scrolls the view but the table catches up only on the next finger move.
- New criterion CV-01.4 (unticked, README counts updated), fully tested by this part:
  `edge-scroll.test.ts` (5 unit tests) and 8 behavior tests on each page
  (`canvas-behavior.spec.ts`): a table held 120 px from the edge does not scroll, 38 px and 2 px
  from it scroll exactly 14 px every frame, a 2 second hold, then 60 px stops it, and the table is
  still under the pointer and drops there; and one test per other drag (note, group, new line,
  bend, table width, note size, lasso): 14 px a frame right and down, then a 1 second hold with
  the note, group and resized edges still at the pointer. They failed against the old real
  canvas (1 and 7 px a frame), and the long holds against the first version of this part. The
  right dot of `orders.status` is under the Issues panel on the real page, so the test draws from
  the left dot.
- CHANGELOG: a Fixed line.
Results: `bun run check` clean; `bun run test` passed (web vitest 219, core-protocol 8,
file-format 37, scripts 120, website 19); `bun scripts/acceptance.ts` 239 / 349 criteria have
tests; `bun scripts/ci/links.ts` passed; the CV-01.4 tests 64 of 64 with `--repeat-each=4`; the
whole app e2e suite 463 passed; `bun run test:performance` passed twice (59 to 60 fps, no long
tasks). No Rust changed.
Fully tested, for the adviser to tick: CV-01.4 (new), plus everything part 14 listed.
Next: the adviser checks the pull request's checks (#426) and merges.

Fix of the failing checks on pull request #426 (CI's e2e job, Linux; both passed on macOS).
Reproduced in Playwright's Linux image (`mcr.microsoft.com/playwright:v1.65.1-noble`, the app
built and served on the host, the tests run in the container); tests only, no product change:
- `CV-22.1 ... Table names only` (design-parity.spec.ts): every collapsed header's name and
  column count differed (the same 210 to 1143 pixels per object as CI). The layout is identical
  on both pages; the preview's text was drawn with LCD (colored) antialiasing and the real
  canvas's in grayscale. Both cards are composited layers (`will-change: transform`) at the same
  place; Chromium on Linux keeps LCD text on the card the preview resizes in place when it
  switches to names only, while the real canvas mounts a new node, drawn in grayscale. A repaint
  does not change it; recreating the layer does. macOS headless never draws LCD text. The
  parity spec now launches Chromium with `--disable-lcd-text`, so text is grayscale on both
  pages on every system; no threshold changed.
- `GR-02.1 dragging a table into another group's area ...` (real): the test dropped Users on
  the middle of Sales's area box, but at 100% the real canvas shows only its left part beside
  the Issues panel (area x 1128 to 1728, canvas edge at 1312), so the drop was past the canvas's
  edge. Svelte Flow pans the view while a dragged node is held there, so Users and Accounts left
  the screen (off-screen groups are not drawn, so Accounts' header was missing); how far it
  panned depended on timing. The test now drops on the middle of the visible part of the area.
  Found, not changed: the real canvas pans when a table is dragged to its edge (Svelte Flow's
  `autoPanOnNodeDrag`, on by default); the preview does not. A parity question for the owner.
Results in the Linux image: both tests 5 of 5 with `--repeat-each=5`; design-parity.spec.ts and
canvas-behavior.spec.ts whole: 228 passed, 3 failed (`SE-05.4 the several-tables menu ...`
(real), `SE-10.1 Arrange leaves locked tables ...` (real), `SE-05.1 the right-click menus ...`).
Those three passed on CI's Linux runner in the failing run, and 20 of 20 on macOS against the
same build; they fail about half the time only in the local container (arm64, about 3.5 times
slower), where clicking the products header at the canvas's bottom right corner times out
(Playwright reports the minimap's view rectangle, then the Svelte Flow pane, taking the click).
Not changed; if CI ever shows them, start from the minimap overlapping that header.
`bun run check` clean.
Next: the adviser checks the pull request's checks and merges.

Part 14 (last part, full suites and the pull request) is done:
- CHANGELOG: an Added line for locking tables (menus, Inspector, lock icon, drags, arrow keys
  and Arrange, copies unlocked, file format version 3), which part 3 left out. Every other part's
  feature already had its line. Every new visible state already has a pixel comparison
  (collapse, lock, tips, minimap, badge, focus, search dimming, column display, dots, menus).
- Flaky `SE-10.1 Arrange leaves locked tables ...` (preview): it did not fail here in 40 runs
  alone, 40 under 6 workers, 270 preview-side behavior tests (3 repeats) or the whole suite.
  Found a race in the test, from the code: bits-ui moves focus into a menu one animation frame
  after it opens and its escape layer only calls `preventDefault`, and the preview's shortcuts
  skip keys only when their target is inside a menu (`isInMenuOrDialog`). An Escape sent before
  that frame reaches the canvas, which clears the selection, so the Arrange buttons go (the
  "Arrange step" that failed). The test now waits until the menu holds focus before Escape and
  checks "3 tables selected" afterwards; 20 of 20 passed. No retries added. The same Escape
  timing exists on the real canvas; a user pressing Escape within a frame of the menu opening
  would also clear the selection (not changed: the preview is the reference).
Results: `bun run check` clean; `bun run test` passed (web vitest 214, core-protocol 8,
file-format 37, scripts 123, website 19); `bun scripts/acceptance.ts` 238 / 348 criteria have
tests; `bun scripts/ci/links.ts` passed; the whole app e2e suite 447 passed;
`bun run test:performance` passed twice (58 to 60 fps, no long tasks).
Fully tested, for the adviser to tick: TB-13.1, CV-21.1, CV-22.1, CV-23.1, TB-10.1, NV-07.2,
CV-02.3, CV-04.1, CV-04.2, CV-24.1, GR-02.1, GR-03.2, GR-04.1, GR-05.1, GR-09.1, SN-01.1,
SN-02.1, SN-03.1, the Collapse, Lock and Focus items of SE-05.1 and SE-05.4, SE-10.1's locked
part. Not fully: TB-14.1 (Reset all positions, CV-05, not built), CV-04.3 (its image export
clause, EX-07).
Next: the adviser checks the pull request's checks and merges.

Part 13 (notes, the parts #421 left untested; menus check) is done, tests only; no product change was needed:
- New behavior tests on both pages (`canvas-behavior.spec.ts`, groups and notes block):
  `SN-01.1` the canvas menu's Add a note here puts the note's top left at the point the menu
  opened (within a 12-unit snap step), selected and open for writing; `SN-01.1` a note added that
  way on Catalog's area does not join it (the area keeps its size though the note sticks out
  below, Catalog stays at 3 tables); `SN-02.1` a new note from N, the toolbar's Note and the
  canvas menu is yellow and the note toolbar marks Yellow; `SN-02.1` all 8 colors keep the text at
  a contrast of 4.5 or more in light and dark (measured 12 to 14.2 on both pages).
  `canvas.spec.ts` (real only, the preview keeps its sample in memory): `SN-03.1` a note set to XL
  is saved as `font_size: "xl"` in the file and opens at 22 px again.
- Menus: `SE-05.4` (first block) the several-tables menu collapses and locks both selected tables,
  one undo step each, keeping them selected, then offers Expand and Unlock. The `SE-05.1` menu
  test now also checks Collapse, Lock in place and Focus on it in the table menu, Collapse and
  Lock in place in the several-tables menu and Lock its tables in the group menu, on both pages.
  The table menu's Collapse, Lock and Focus and the group's Lock its tables were already tested
  (TB-13.1, TB-14.1, CV-21.1).
- Placement on an emptied diagram: no difference. Both canvases put the new table's top left at
  the view's middle minus 120 by 60 diagram units, from the tips card's Table, `T` and the
  toolbar's Table alike (new `CV-24.1` test, all three ways on both pages). Part 11's "68 px" was
  the zoom: the preview opens fitted at 45%, the real test page at 100% (-54 px against -120 px
  on screen). `openSample`'s comment "At 100%, like the preview" is out of date (the preview
  fits on open); left as is.
- Found, not changed (the preview is the reference; for the owner): on the preview, pressing
  Escape right after writing in a new, empty note shows "Empty note, double-click to write"
  although the text is saved (its label reads "Note: <text>"); the real canvas shows the text.
  Leaving the note with a click shows the text on both, so the new tests leave notes that way.
  Also, at 100% the toolbar of `note-ungrouped` reaches under the left panel on the real test
  page, so its first color cannot be clicked there; the contrast test uses a note added with N.
Results: canvas-behavior and canvas e2e 212 passed; `bun run check` clean.
Fully tested, for the adviser to tick: SN-01.1, SN-02.1, SN-03.1 (with the existing tests), and
the Collapse, Lock and Focus items of SE-05.1 and SE-05.4.
Next: part 14 (last part, full suites and the pull request).

Part 12 (groups, the parts #421 left untested) is done, tests only; no product change was needed:
- New behavior tests on both pages (`canvas-behavior.spec.ts`, groups block): `GR-02.1` the
  table menu's No group and New group, one undo step each; `GR-02.1` a table dragged into
  another group's area keeps its group (Accounts follows users); the Inspector Group test now
  also picks No group; `GR-04.1` a selected group has no resize cursor anywhere, Ctrl/Cmd+G on a
  selected group or a note makes no group (the preview's "Select a table first..." toast), a
  note's menu has no Move to group, a note dropped on Catalog's area leaves it the same size,
  moving orders into Catalog takes it out of Sales; `GR-05.1` the group menu's Delete group keeps
  the tables, one undo step; `GR-05.1` Copy its tables (menu) and Ctrl/Cmd+C on a selected group
  copy its tables ("Copied 2 items"), pasted copies land in the group; `GR-09.1` the palette
  toggle keeps its size and sits above the right end of the header at 2 zooms out and 2 in
  (checked it fails without the `1 / zoom` scale). Tables list block: `GR-03.2` the Sales folder
  closes and opens, the canvas still draws the group and its tables, Ctrl+Z does not reopen it,
  and a new page opening the diagram shows it open.
- Found: the real canvas draws only what is in view, and the left Tables list and right Issues
  panel narrow it, so Sales's region can be out of view after a move (order_items is still drawn
  through its line). The tests read group counts from the Tables list folders
  (`expectFolder`, `expectFolderCount`), which first click the Tables tab, since selecting a
  group shows the Inspector.
- Flaky, not from this part: `SE-10.1 Arrange leaves locked tables...` on the preview failed
  once in the full behavior run, then passed 10 of 10 alone (part 9 saw the same).
Results: canvas-behavior e2e 168 passed, 1 flaky (above); `bun run check` clean.
Fully tested, for the adviser to tick: GR-02.1 (with SE-06.2's several-tables Group field),
GR-03.2, GR-04.1, GR-05.1 (its color clause by the GR-05.2, GR-09.2 and GR-09.3 tests),
GR-09.1.
Next: part 13 (notes, the parts #421 left untested; menus check).

Part 11 (first-run tips) is done:
- Shared: the preview's card moved to `canvas-ui/canvas-tips.svelte` (props `onAddTable`,
  `onShowShortcuts`, `onHide`; same markup, `data-empty-canvas-tips`, region named "Start your
  diagram"). The preview renders it as before (no tables, not presenting, not hidden).
- Remembered: `LayoutState.areCanvasTipsHidden` and `hideCanvasTips()`, kept with the layout,
  so both pages share the choice. The preview's own key (`dbtablesketch-preview-tips-dismissed`)
  is no longer read, so someone who hid it there sees it once more.
- Real canvas: `diagram-canvas.svelte` shows the card once the diagram is loaded, when it has
  no tables (notes and groups may remain, as in the preview), is editable
  (`edit.addTable` available; a read-only tab shows nothing) and the tips are not hidden. Table
  runs `edit.addTable`, Keyboard shortcuts runs `help.keyboardShortcuts`. The old one-line hint
  ("This diagram has no tables yet...", `messages.canvas.emptyDiagram`) is gone, as the
  preview has none.
- Found: on an emptied board the preview's Table button adds the table about 68 px left of the
  view's middle (its `viewCenter`, likely stale after the board shrinks); the real one adds it
  in the middle. Not tested or changed here (TB-01.1 covers placement on a full diagram).
- Tests: 2 `CV-24.1` behavior tests on both pages (`canvas-behavior.spec.ts`: no card with
  tables; after deleting every table the card in the canvas's middle with its four tips, Table
  adds a table and the card goes; Keyboard shortcuts opens the sheet; Hide these tips, then the
  page closed and the sample opened and emptied again shows no card). On the real side the
  first page is closed first, since a second tab of the same diagram is read-only. 2 pixel
  comparisons (`design-parity.spec.ts`, the card in both themes; checked it fails when the real
  heading's letter spacing changes).
- Docs: `11-ui-architecture.md` names the shared card; CHANGELOG has an Added line.
Results: web vitest 214 passed; the whole app e2e suite 420 passed; `bun run check` clean.
Fully tested, for the adviser to tick: CV-24.1.
Next: part 12 (groups, the parts #421 left untested).

Part 10 (minimap, moving the view) is done:
- Moving: `ViewportState.jumpTo(diagramX, diagramY)` puts the point in the middle of the view
  at once at the current zoom (the preview's `centerOn(..., false)`); `diagram-canvas.svelte`
  passes it as the shared minimap's `onNavigate`, so click and drag work as in the preview.
- Drawn sizes: the light index gained `keys_h` (a table's height with only its primary and
  foreign key columns, with the same Show comments setting as `h`; `h` when collapsed, 0 for
  groups and notes), in `core-protocol/src/render.ts`, `ts-core/geometry.ts`
  (`keyColumnsHeight`), `09-core-interface.md` and a conformance assertion in
  `viewing-checks.ts` (the Rust core must send it too). The real minimap now does exactly what
  the preview's does: table rects at full size, bounds and group regions from the tables as
  drawn (Keys only: `keys_h`; Table names only: the header), groups through
  `groupRegionFor` (empty groups still use `index.groupRegionOf`).
- Speed: `canvas-speed.spec.ts` checks the minimap is shown with every table on it before
  measuring (it was already on at 1600 by 1000); budgets and measuring code unchanged.
- Tests: 2 `CV-04.2` behavior tests on both pages (a click centers the view on products at
  once, then on reviews; a drag follows the pointer half way and stops on release); 4 pixel
  comparisons (`CV-04.1` minimap under Keys only and Table names only, both themes; checked
  they fail with full table heights).
- Docs: `11-ui-architecture.md` (minimap: drawn sizes, `jumpTo`); CHANGELOG's minimap line
  says click or drag moves the view.
Results: web vitest 214 passed; core-protocol 8 passed; canvas-behavior, design-parity and
canvas e2e 229 passed; `bun run test:performance` passed twice (2,000 tables at 15%: 59 to 60
fps, no long tasks); `bun run check` clean.
Fully tested, for the adviser to tick: CV-04.2. (CV-04.3 still lacks its image export clause.)
Next: part 11 (first-run tips).

Part 9 (minimap, display) is done:
- Shared: the preview's minimap moved to `canvas-ui/canvas-minimap.svelte`; it now takes
  shapes (`MinimapShape`: id, box, CSS color) for groups, tables and notes, and its sizes come
  from `canvas-ui/minimap-geometry.ts` (`contentBoundsOf`, `minimapBoundsAround` with the 60
  margin and the empty diagram's 800 by 600, `minimapViewFrame`). The preview maps its own data
  into shapes (`preview-canvas.svelte`), drawn as before. The wrapper gained `role="img"`,
  `aria-label="Minimap"` (CV-04.3) and `data-minimap`; rects carry `data-minimap-table`,
  `-group`, `-note` and `data-minimap-view`. `onNavigate` is optional now.
- Real canvas: `diagram-canvas.svelte` docks it above the controls (`max-lg:hidden`, as the
  preview), shapes from the light index (`index.tables`, `index.groupRegionOf`, notes, colors
  through `tableColorStyle` and the note tokens), view frame from `ViewportState` x, y, zoom,
  width, height. No `onNavigate` yet: part 10 wires clicking and dragging (the preview's
  `centerOn(..., false)` jumps without a glide; `ViewportState.centerOn` glides, so part 10
  needs an instant move).
- Toggle: a `view.minimap` command (Alt+M, label Show/Hide the minimap, so View lists it) and
  the Minimap checkbox first in the canvas `...` menu, as in the preview. `LayoutState` already
  remembered `isMinimapOpen` (open by default on screens 768 px and wider).
- Found: the minimap is on by default, so the real canvas's tests now see it at the bottom
  right. `canvas.spec.ts` CV-03.2 skips grid points under it; TB-14.1 (behavior) hides it
  with Alt+M before dragging products, whose header is under it on the real canvas's view.
  The parity style hides `[data-minimap]` on the real side, as the preview's already was.
- Not matched exactly: under Keys only or Table names only the preview sizes its minimap's
  bounds and group regions from the drawn tables; the real one uses the light index's boxes
  (full tables). The default display matches pixel for pixel. Not tested: CV-04.3's "hidden
  in image export" (neither page has image export yet, EX-07).
- Tests: unit `minimap-geometry.test.ts` (3, CV-04.1); behavior (both pages): 2 `CV-04.1`
  (docked above the controls, 17 tables, 6 groups, 3 notes, users at 40, 70 in blue, the
  frame shrinks on zoom in; Alt+M, View and the menu, remembered in a second page) and 1
  `CV-04.3` (accessible name, colors change with the dark theme); pixel comparison
  (`design-parity.spec.ts`, the minimap in both themes; checked it fails when the real users
  rect shifts 30 px).
- Docs: `11-ui-architecture.md` names the shared minimap; CHANGELOG has an Added line.
Results: web vitest 214 passed; the whole app e2e suite 405 passed, 1 failed once
(SE-10.1 on the preview, an Arrange step; passed 12 of 12 when rerun alone, the preview's
minimap is unchanged, so likely load); PF-01.4 passed once (60 fps, no long tasks; part 10 checks
whether its view shows the minimap, which is now on by default from 1024 px wide); `bun run check` clean.
Fully tested, for the adviser to tick: CV-04.1. CV-04.3 except its image export clause.
Next: part 10 (minimap, moving the view).

Part 8 (dots grid) is done:
- Found: the real canvas already had the choice (View's "Use a dot grid", the canvas `...`
  menu's Grid: Lines / Dots, remembered in `LayoutState`, which the preview's state extends, so
  both pages share the stored choice) and drew dots with Svelte Flow's `Background`. The preview
  had neither.
- Shared: `canvas-ui/dot-grid.svelte`, an SVG pattern behind the diagram: a dot 1.5 diagram
  units wide every 24, one on the diagram's 0, 0, scaled by the zoom, color `--grid-dot` (both
  themes), its place rounded to device pixels (#424). Each canvas passes the zoom and the
  screen point of the diagram's 0, 0: the real canvas `flowViewport.x/y` (Svelte Flow's
  `Background` and its styles are gone); the preview `-boardOrigin * renderZoom - scroll`
  (new `scrollOffset`, set in `updateViewRectangle`), placed in the section before the
  scroller. The lines are unchanged; the preview's scroller drops `blueprint-grid` under dots.
- Preview: the `view.gridStyle` command (View menu) and Grid: Lines / Dots in the canvas `...`
  menu after Line labels, as on the real canvas.
- Tests: 2 `CV-02.3` behavior tests on both pages (`canvas-behavior.spec.ts`: View and the
  menu, remembered in a second page of the same browser; dots 24 apart and 0.75 radius at 100%
  scaling with the tables' zoom, lines' size unchanged, both change with the dark theme); 4
  pixel comparisons (`design-parity.spec.ts`, dots at 100% and 50%, light and dark: an empty
  strip plus every object with its margin; checked it fails when the real dots shift 6 px).
  `canvas.spec.ts`'s CV-02.3 test now looks for `[data-dot-grid]`; the parity style no longer
  hides `.svelte-flow__background`. `showColumns` in the parity spec became
  `chooseInCanvasMenu`.
- Docs: `11-ui-architecture.md` names the shared dot grid; CHANGELOG has an Added line for the
  grid choice (there was none).
Results: web vitest 211 passed; canvas-behavior, design-parity, canvas and
editor-design-preview e2e 267 passed; PF-01.4 passed (lines, the default); `bun run check`
clean.
Fully tested, for the adviser to tick: CV-02.3.
Next: part 9 (minimap, display).

Part 7b (the Tables list search matches like the preview) is done:
- Core: `search` takes an optional `match`, `"fuzzy"` (the default, unchanged) or `"contains"`
  (only names holding the query, ignoring case; a dot is matched as written, no `table.column`
  split), in `packages/core-protocol/src/requests.ts`, `ts-core/search.ts` (`searchDocument`'s
  `matchRule`) and the request's check in `viewing-requests.ts`; documented in
  `09-core-interface.md` (request table and the search rules). A conformance assertion covers
  `contains` (`viewing-checks.ts`), so the Rust core must support it too.
- UI: `CoreSession.search` takes the match rule; only `TableSearch` (the Tables list and the
  canvas dimming, `diagram-editor.svelte`) asks for `contains`. The link column dialog keeps
  fuzzy; there is no command palette yet.
- NV-07.2 reworded to say how it matches (the preview's rule), still unticked.
- Tests: 2 new `NV-07.2` behavior tests (both pages, Tables list block of
  `canvas-behavior.spec.ts`): "COD" lists only coupons and warehouses (fuzzy would add
  archived_orders, payments, products, audit_events; checked it fails with fuzzy, 6 rows not
  2) and dims payments and products; "Price_C" keeps products and order_items with their
  price_cents rows highlighted. The real canvas culls coupons and warehouses at the test's
  view, so canvas checks use tables in view.
- CHANGELOG: the search dimming line now says how the search matches.
Results: web vitest 211 passed; core-protocol 8 passed; canvas-behavior, tables-list, tables,
columns, selection, design-parity, relationships, indexes and editor-design-preview e2e
315 passed; `bun run check` clean.
Fully tested, for the adviser to tick: NV-07.2 (as reworded).
Next: part 8 (dots grid).

Part 7 (search dimming and one open table) is done:
- Search: the Tables list search moved into a shared state, `TableSearch`
  (`lib/state/table-search.svelte.ts`, provided in `diagram-editor.svelte`, which reruns the
  core's `search` when the text or the index changes). The list reads it as before; the canvas
  (`canvas-view.svelte`) adds every table not in its matches to the dimmed tables (with focus
  mode's, so lines to them dim too) and its column matches to the highlighted rows, as the
  preview does. The text stays when the left panel's tab changes, as in the preview.
- Found: the real list and canvas match with the core's fuzzy search (letters in order count),
  the preview with plain substrings; for the sample the tests' term ("categor") gives the same
  tables and columns on both. Not changed here (the list already worked this way); the owner
  may want the core's search narrowed, or NV-07.2 left as is.
- One open table: `ExpandedTables` now holds one open table id, not saved (the old per-diagram
  storage key is no longer read). Clicking an open table's name closes it and clears the
  selection (the preview's `selectTable(null)`); as in the preview, the open table also closes
  when the selection empties or holds several objects (`tables-panel.svelte`'s selection effect).
- Tests: 2 `TB-10.1` and 2 `NV-07.2` behavior tests (both pages, `canvas-behavior.spec.ts`,
  Tables list block); 2 pixel comparisons (`design-parity.spec.ts`, users dimmed, products
  with its highlighted column, categories plain, both themes; checked it fails when the real
  side's users is undimmed). `tables.spec.ts`'s TB-10.1 now checks the open table is not
  remembered after a reload; `columns.spec.ts`'s CO-13.3 helper opened two tables at once, it
  now opens posts only and checks the dragged row against users' closed row.
- CHANGELOG: an Added line for the search dimming; the old Tables list line no longer says it
  remembers opened tables.
Results: web vitest 211 passed; columns, editor-design-preview, canvas-behavior, indexes,
tables, relationships, tables-list and design-parity e2e all passed; `bun run check` clean.
Fully tested, for the adviser to tick: TB-10.1, NV-07.2.
Next: part 8 (dots grid).

Part 6 (issue badges) is done, tests only:
- Found: the real canvas already had the badge (`table-card.svelte`, counts from the core's
  issues in `diagram-editor.svelte`, click opens the right panel) since #85. The preview's
  click only opens the Issues panel (no scroll or highlight), so CV-23.1 was reworded: the
  click opens the Issues panel, which lists that table's issues with a link to it. Unticked.
- The two pages count issues by different rules (the sample shows 6 badged tables in the
  preview, none on the real canvas), so the tests type an unknown type (`geopoint`) into
  users.email and users.phone in the Tables list, which both pages report once each.
- Tests: 2 `CV-23.1` behavior tests (both pages: no badge, then 1, then 2 with its title, a
  click opens the Issues panel listing both); 2 pixel comparisons (`design-parity.spec.ts`,
  users with one badge, both themes; the comparison still hides every other badge). Checked
  that the comparison fails when the real side's badge is hidden.
- CHANGELOG: an Added line for the badge (it had none for the real canvas).
Results: CV-23.1 e2e 4 passed; `bun run check` clean.
Fully tested, for the adviser to tick: CV-23.1 (as reworded).
Next: part 7 (search dimming and one open table).

Part 5 (column display) is done:
- State: `LayoutState.columnDisplay` (`"all" | "keys" | "names"`, type
  `ColumnDisplay`) and `setColumnDisplay()`, not remembered, as in the
  preview. No command: the preview has it only in the canvas menu and its
  palette, and the real app has no palette yet.
- Menu: a separator, "Columns" label and Every column / Keys only / Table
  names only radio items after Focus in the canvas `...` menu
  (`canvas-controls.svelte`), as in the preview.
- Drawing (`flow-elements.ts`, option `columnDisplay`, passed from
  `canvas-view.svelte`): no new core request. Keys only at the full zoom
  level draws the full `table` node (dots, resize, comments) with only the
  key columns and a height from those rows (`shownTableFor`, cached per
  render data object so nodes are still reused); Table names only draws
  every table as `table-collapsed` (header with its column count). The
  zoom's keys and compact levels are unchanged.
- Found: the preview puts a line to a hidden column on the table's first
  row's middle, not on the header (`columnRowMiddle`'s fallback). The real
  canvas now does the same (`hiddenColumnRowMiddles`), also at the zoom's
  keys level; collapsed and compact tables still take lines at the header.
  CV-22.1 was reworded to match the preview and stays unticked.
- Tests: unit `CV-22.1` in `flow-elements.test.ts`; 2 `CV-22.1` behavior
  tests on both pages (one draws a line orders.status to users.email); 4
  pixel comparisons (`design-parity.spec.ts`: every object under Keys only
  and Table names only, both themes; helper `showColumns` turns the
  comparison style off while it uses the menu).
- CHANGELOG: an Added line for the column display.
Results: web vitest 211 passed; canvas-behavior, design-parity, canvas and
relationships e2e files 209 passed; `bun run check` clean.
Fully tested, for the adviser to tick: CV-22.1 (as reworded).
Not done here: the minimap (part 9) should size tables as drawn under the
column display, as the preview's `contentBounds` does.
Next: part 6 (issue badges).

Part 4 (focus mode) fully tested CV-21.1 and the Focus item of SE-05.1
(with part 3's Lock and part 1's Collapse, every SE-05.1 table item is now
compared with the preview). Part 3's lock on the canvas has no changelog
line yet; the last part should add one (and check the other parts'
features have theirs).

Part 3 (TB-14) left TB-14.1's "Reset all positions" clause untested (the
real canvas has no Reset all positions yet, CV-05); fully tested: SE-10.1's
"locked tables stay", the Lock items of SE-05.1 and SE-05.4's lock.

Part 1 (TB-13) fully tested TB-13.1 (for the adviser to tick); also
covered, not yet tickable: the Collapse item of SE-05.1; SE-05.4's
collapse on several tables was not tested.

Background: groups and notes (#421) and the groups pan speed fix (#424)
are on develop. Every part lists the criteria it fully tested in Handoff,
for the adviser to tick after the merge.

## Log

- 2026-12-04 Adviser: task file written, 14 parts.
- 2026-12-04 Part 1: TB-13.1 tests on both pages, saved layout and pixel comparison; no product change needed.
- 2026-12-04 Part 2: locked in the file (format version 3) and the core (`layout.lock`, index and render data, copies unlocked); TB-14.1 core and file tests.
- 2026-12-04 Part 3: lock on the canvas (icon, menus, Inspector), locked tables stay on drags, arrow keys, group drags and Arrange; TB-14.1 and SE-10.1 tests on both pages, pixel comparison.
- 2026-12-04 Part 4: focus mode on the real canvas (F, the canvas menu, the table menu), dimmed tables and lines; CV-21.1 tests on both pages, pixel comparison.
- 2026-12-04 Part 5: column display on the real canvas (canvas menu: every column, keys only, names only); lines to a hidden column meet the first row as in the preview, CV-22.1 reworded; tests on both pages, pixel comparison.
- 2026-12-04 Part 6: issue badges were already on the real canvas; CV-23.1 reworded to the preview (the click opens the Issues panel), tests on both pages and a pixel comparison.
- 2026-12-04 Part 7: Tables list search dims non-matching tables and highlights matching columns on the real canvas (shared `TableSearch`); one open table in the list, not remembered; TB-10.1 and NV-07.2 tests on both pages, pixel comparison.
- 2026-12-04 Part 7b: the Tables list search and canvas dimming match names holding the typed text, as the preview (core `search` gains `match: "contains"`); NV-07.2 reworded, tests on both pages.
- 2026-12-04 Part 8: the grid choice (lines or dots) on both pages, dots drawn by a shared `canvas-ui/dot-grid.svelte`; CV-02.3 tests on both pages, pixel comparison in light and dark, PF-01.4 passed.
- 2026-12-04 Part 9: the minimap on the real canvas, shared from `canvas-ui/` (Alt+M, View and the canvas menu, remembered); CV-04.1 and CV-04.3 tests on both pages, pixel comparison.
- 2026-12-04 Part 10: minimap click and drag move the view at once (`ViewportState.jumpTo`); the index's `keys_h` sizes the minimap's bounds and groups as drawn under Keys only and Table names only; CV-04.2 tests on both pages, pixel comparison, speed checks with the minimap passed twice.
- 2026-12-04 Part 11: first-run tips on the real canvas, shared from `canvas-ui/canvas-tips.svelte`, hiding remembered in `LayoutState`; CV-24.1 tests on both pages, pixel comparison in both themes.
- 2026-12-04 Part 12: tests on both pages for the group clauses #421 left untested (GR-02.1, GR-03.2, GR-04.1, GR-05.1, GR-09.1); no product change needed.
- 2026-12-04 Part 13: tests on both pages for the canvas menu's Add a note here, notes yellow by default and readable in both themes, the text size saved, the several-tables menu's Collapse and Lock; new tables on an emptied diagram land where the preview puts them (no change needed).
- 2026-12-04 Part 14: lock changelog line; the locked Arrange test waits for the menu's focus before Escape; every suite passed; pull request opened.
- 2026-12-04 Fix of the checks on #426: the parity spec draws text in grayscale (`--disable-lcd-text`; Chromium on Linux kept LCD text on the preview's resized cards under Table names only); the GR-02.1 drag test drops on the visible part of Sales's area, not past the canvas's edge where the view pans.
- 2026-12-04 Part 15: the preview does scroll at the edge (40 px band, 14 px a frame, every drag); the real canvas now matches it with a shared `canvas-ui/edge-scroll.ts` in place of Svelte Flow's speeding-up auto-pan, also for groups, the lasso, resizes and bends; dragged objects stay drawn far from their saved place; CV-01.4 added, tests on both pages.
- 2026-12-04 Second fix of the checks on #426: one pixel of group fulfillment's dashed corner (dark, x86 Linux) came from the preview's board getting its own layer once LCD text was off; the parity spec keeps the LCD-text layers (`--disable-prefer-compositing-to-lcd-text`) with text still grayscale; no product change.
