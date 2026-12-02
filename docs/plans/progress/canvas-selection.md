# Progress: selection and editing on the real canvas (slice 2)

Worktree `worktrees/canvas-selection`, branch `feat/canvas-selection` (from
`develop` at 6ec3cea). Next up 1 in `PROGRESS.md`. Issues: SE-01 #85, SE-02
#86, SE-03 #87, SE-04 #88, SE-05 #89, SE-06 #90, SE-07 #91, SE-08 #92, SE-09
#93, SE-10 #399, SE-11 #400, CV-14 #14, NV-11 #401, TB-11 #29, RL-04 #66.

**Last updated:** 2026-12-02

## Scope

- SE-01 to SE-11, CV-14.3 snap guides, NV-11 the shortcuts sheet, for tables
  and lines (groups and notes come with their slice)
- Added by the owner after the start (2026-12-02, "i want all exactly like
  the preview"): TB-11.3 and TB-11.4 corner and header-edge resize (TB-11.1
  reworded and unticked), RL-04.2 the flow arrow in the expanded popup (a new
  relationship field in the file format, the core and
  `09-core-interface.md`), and a behavior comparison of what already exists
  against the preview (drag targets, cursors, hover areas, double-click
  actions), every difference listed below and fixed or asked about
- Shared components (owner, 2026-12-02, through the adviser, confirmed to
  this session): the real canvas is built from the design preview's own code.
  The preview's presentational pieces move into a shared folder that both
  canvases render with plain props and callbacks (table card, line ends and
  path styling, popup, context menus, several-tables inspector, shortcuts
  sheet, undo message, lasso, snap guides); gesture math in shared pure
  modules. Svelte Flow stays for the viewport and device input (pan, pinch,
  wheel, touch, node drag, culling). The preview's look and behavior stay
  exactly the same: CV-19 green, `editor-design-preview.spec.ts` green
  unchanged, plus behavior tests that run the same steps on both pages.
  Touch and small-screen Playwright checks for new gestures. Order: move the
  existing pieces and switch both canvases first, commit, then build selection
- CV-19.4 comparison: several selected tables, the lasso, the context menus,
  the several-tables inspector, snap guides, the shortcuts sheet, the undo
  message, the expanded popup. PF-01.5: several selected tables and a lasso
  drag in the speed check

## Decisions (owner, 2026-12-02)

The preview wins where a criterion differs; the criterion is reworded and
unticked:
- Context menus take the preview's items (SE-05.1, SE-05.2 reworded); items
  whose feature is a later slice are left out and hidden on the preview side
  of the comparison
- The several-tables inspector is the preview's: count, Arrange, Group field,
  the list that locates each table, Delete N tables. No bulk color and no
  Locate button there: SE-07.1 and SE-08.1 are struck, SE-06.1 reworded
- The shortcuts sheet is the preview's fixed list (NV-11.1 reworded)
- Build from the preview's own components, refactor first (see Scope)
- Undo labels take the preview's wording ("Table users moved"); the undo
  message reads "Undone: Table users moved", the Edit menu "Undo Table users
  moved"

## Done

- Read the plan, criteria, the real canvas and the preview; owner decisions
  above
- Criteria reworded to the preview (SE-02.1, SE-04.3, SE-05.1, SE-05.2,
  SE-06.1, NV-11.1, TB-11.1 unticked); SE-07.1, SE-08.1 and TB-11.2 dropped;
  README counts 158 / 333
- Shared components, step 1 (`features/canvas-ui/`): the table card
  (`table-card/table-card.svelte` with `table-card-model.ts`), the width
  rules (`table-card/table-width.ts`), the card geometry
  (`table-geometry.ts`), the line and its ends (`relationship-line.svelte`,
  `relationship-ends.ts`), the undo message (`undo-message.ts`) and Arrange
  (`arrange-tables.ts`). Both canvases render the card and the line; the
  preview's `table-node.svelte` maps its sample table onto the card, the real
  canvas maps the core's render data (`canvas/table-card-values.ts`)
- TB-11.3, TB-11.4: the real canvas resizes from the corner marks and header
  edges (`canvas/table-resize.ts`), NodeResizeControl removed; double-click
  fits the width; tests rewritten (TB-11.1, TB-11.3, TB-11.4, CV-14.1)
- Undo labels in the preview's wording for every table, column, index and
  relationship action; the Edit menu names the next undo and redo; undo and
  redo show the shared undo message with the opposite action
- `_copy_2` naming in the core (SE-03.1); TableActions gained nudge,
  Arrange, fit width and merge keys (not wired to the canvas yet)
- Shared, step 2: the relationship popup (`relationship-popup-view.svelte`)
  in both canvases, and the shortcuts sheet (`shortcuts-sheet.svelte`; the
  real editor has Help > Keyboard shortcuts and Ctrl/Cmd+/, not tested yet)
- RL-04.2: the popup's flow arrow reverses the line's flow, one undo step,
  saved. File format version 2 (`layout.relationships[id].flow_reversed`,
  `bend` optional, upgrade step 1 to 2, fixtures moved: newer ones are now
  version 3, `upgrade/blog-version-1`), the core's `layout.flow` with
  conformance checks, `flow_reversed` in relationship render data, the parity
  fixtures carry the preview's reversed lines, and the expanded popup is in
  the CV-19.4 comparison. Docs: `06-data-model.md`, `09-core-interface.md`.
  PROGRESS.md still says format_version 1 (adviser's file)
- NV-11.1 reworded to the preview's exact list
- Shared, step 3: the context menu (`canvas-context-menu-view.svelte`, items
  left out when a canvas passes no action), the several-tables Inspector
  (`several-tables-inspector.svelte`), snap guides and lasso math
  (`alignment-guides.ts`, `lasso.ts`) with their overlay
  (`selection-overlays.svelte`) and Arrange; the preview uses all of them
  (its own `arrange-tables.ts` removed)
- The real canvas: Shift-click, the Shift-drag lasso over the light index
  (a plain drag pans, a right-click starts neither; group regions let the
  pointer through, as in the preview), moving several as one undo step,
  Select all, Escape and Delete, arrow-key nudge with 0.8 s merge keys,
  cut, copy, paste (the browser's paste event; our copy recognized by its
  DBML through the stored copy; a paste waits for a copy in progress) and
  duplicate through the core, Arrange, zoom to selection (Shift+2, Edit and
  View menus), snap guides while dragging one table, the right-click menus
  for a table, several tables, a line and the canvas through the
  CommandRegistry, the several-tables Inspector (shown when several are
  selected, as in the preview), the shortcuts sheet. The light index carries
  each object's color (`IndexEntry.color`, `09-core-interface.md`)
- `tests/e2e/canvas-behavior.spec.ts`: the same steps on the preview and the
  real editor (online shop at 100%), 29 tests, all passing
- Audit (owner, 2026-12-02): groups (`canvas-ui/group-region-view.svelte`:
  header strip, folder icon, count, regions hugging their tables), notes
  (`canvas-ui/note-view.svelte`, the tape), the preview's square line grid
  (`.blueprint-grid`, anchored as the preview anchors it; a Lines/Dots choice
  in the controls menu), issue badges on the card and toolbar Note and Group
  buttons, shared by both canvases. Groups and notes are now part of the
  CV-19.3/19.4 comparison. Whole-canvas audit diff went from about 100k
  pixels to about 7k (100%) and 5k (25%); the rest is hand-shaped lines
  (RL-12) and issue badge counts (the preview counts by its own rules)
- Lasso parity: a press on empty canvas (lasso or pan) takes the focus off a
  clicked table, as in the preview; the lasso and Svelte Flow's pan cancel
  the press, so the table kept the focus and showed the browser's focus
  outline after the next key. A table reached with the keyboard shows the
  preview's focus ring (`ring-3 ring-ring/50`) instead. Tables the lasso
  touches are drawn selected but their lines are not highlighted until it is
  released, as in the preview. Snap guides and the lasso are drawn in Svelte
  Flow's own front layer (`ViewportPortal`) instead of a mirrored one. Tests:
  SE-01.2 focus (both pages), the SE-01.2 unit test, a focused table in the
  CV-19.4 several-tables comparison; the lasso comparison passes

## Left

- Accepted difference (owner, 2026-12-02): at the 50% level, each corner of
  a group's dashed border and the folder icon in its header may differ by
  up to 2 pixels each (preview: board rasterized in its scroller's layer;
  real: Svelte Flow's viewport painted scaled into the page's layer).
  Recorded in `11-ui-architecture.md`, applied only there by
  `acceptedGroupPixels` in `design-parity-pages.ts`. Tried first and
  rejected: layering groups, their icons or headers, notes or the whole
  viewport, left/top placement, a board offset, a whole-pixel layer origin
  (each adds 5 to 740 pixels elsewhere). All 22 parity tests pass
- Touch and small-screen checks; CV-19.4 additions (several selected, lasso,
  menus, inspector, guides, sheet, undo message); PF-01.5 scenarios
  (several selected, lasso drag); docs and changelog
- Owner (2026-12-02, after this task): audit the preview against the real
  canvas one by one, pixel by pixel and feature by feature, and make the
  real canvas match the preview's design wherever it differs
- Settled by the owner (2026-12-02): double-click opens the Tables list,
  12 colors stay, pastes are always named as copies
- Double-click left for later: a group header renames the group and a note
  opens for writing (groups and notes slices, GR-05.2, CV-13.1);
  presentation-mode text (no presentation mode yet, CV-20.5)

## Criteria

Nothing is ticked in the pull request: the adviser ticks after the merge
(adviser, 2026-12-02). README stays at develop's counts less the reworded
and dropped criteria: 153 / 332 ticked.

Complete, for the adviser to tick (34): SE-01.1 to SE-01.4, SE-02.1,
SE-03.1 to SE-03.4, SE-04.1 to SE-04.4, SE-05.1 to SE-05.4, SE-06.1,
SE-06.2, SE-08.2, SE-09.1, SE-10.1, SE-11.1, CV-02.1, CV-11.1, CV-14.3,
CV-17.4, NV-09.1, NV-11.1, RL-04.2, TB-01.1, TB-11.1, TB-11.3, TB-11.4.

Features complete with that list (with what develop already ticks): SE-01,
SE-02, SE-03, SE-04, SE-05, SE-06, SE-08, SE-09, SE-10, SE-11, NV-11, TB-11,
CV-14. Partial, left unticked:
- TB-13.1: chevron, menu and Inspector tested; saving the state in the
  layout is not
- CV-02.3: switching and remembering tested; dots scaling with zoom is not
- NV-02.3: opening and scrolling tested; expanding a collapsed group is not
- CV-13.1, CV-13.2: the Tables list part only; groups and notes come with
  the groups slice
- PF-01.5: several selected tables and a lasso; groups, hand-shaped lines,
  badges and presentation drawings are not in the scenario yet
- CV-19.3, CV-19.4: hand-shaped lines, line labels, locked tables, issue
  badges and a selected group's toolbar are still hidden from the comparison
- RL-04.3: not in this task

## Preview behaviors checked

- Table width resize: the preview resizes a selected table only from its
  corner marks and the header's 6px side edges (ew, nwse and nesw cursors,
  no hover line); the real canvas used Svelte Flow's NodeResizeControl on the
  whole side with a blue hover line, covering the rows' connection dots.
  Fixed: both draw the shared card's corners and edges (TB-11.3)
- Narrowest width: the preview stops at the name's width (at least 120); the
  real canvas stopped at the widest row. Fixed, TB-11.2 dropped (TB-11.4)
- Double-click a corner fits the width to the widest row (TB-11.4): matched
  (shared `tableContentWidth`)
- A selected collapsed table resizes in the preview; now in the real canvas
  too. Fixed
- Double-clicking a table: the preview opens it in the Tables list; the real
  canvas renamed it in place. Fixed (owner, 2026-12-02: the preview's):
  NV-02.3 for tables, CV-13.1 and CV-13.2 reworded and unticked (their group
  and note parts come with the groups and notes slice)
- Dragging one table: the preview's undo label is "Table moved" (a nudge
  says "Table users moved"). Fixed, same labels
- The lasso is drawn above the tables, their tint showing through, in the
  preview; the real canvas drew the lifted, highlighted tables above it.
  Fixed (CV-19.4 lasso comparison)
- A group's region lets drags and the lasso through to the canvas in the
  preview; the real canvas caught them on the group node. Fixed
- Several selected tables switch the left panel to the Inspector in the
  preview. Fixed
- The control bar: the preview has a Show comments button, and its `...`
  menu has Snap to grid, Collapse and Expand every table and Zoom to
  selection (plus later slices' items); the zoom level opens a zoom menu
  (CV-17.4). The real bar had comments inside `...` and the zoom level
  reset to 100%. Fixed
- Cut, then paste: the preview names the paste `reviews_copy`; the core kept
  a free name. Fixed (owner: the preview's): `objects.paste` takes
  `name_copies`, which the editor's paste and duplicate send; imports keep
  their names
- Table colors: the preview offers 6, the real canvas 12 (TB-04). Accepted
  difference (owner, 2026-12-02: keep 12), recorded in
  `11-ui-architecture.md`
- Quick nudges lost presses (each computed from a position the previous one
  had not saved yet) and Ctrl/Cmd+Z right after a nudge undid the step
  before. Fixed: nudges chain, undo and redo wait for edits on their way
- New diagrams drew labels (`1..*`); the preview draws crow's foot.
  Fixed (owner, 2026-12-02): `relationship_style` defaults to `crows_foot`
- The Table button and T: the preview adds a table in the middle of the
  view; the real canvas placed it with a click. Fixed (owner): TB-01.1 and
  CV-11.1 reworded (TB-01.1 unticked), CV-11.2 dropped
- The header chevron (TB-13.1) was missing, so the header's comment icon sat
  further right than the preview's. Fixed: chevron, menu item and Inspector
  checkbox; the light index carries `collapsed`
- Open: under the lasso, the second highlighted table's ring is a little
  darker on the real canvas than in the preview (40 pixels of one corner,
  CV-19.4 lasso comparison); both compute the same styles and the overlay is
  above both tables, cause not found yet

- Double-click, every target (owner, 2026-12-02: "follow the preview for
  double-click"):
  - Empty canvas: the preview adds a table, its top left 120 left of and 20
    above the pointer, snapped, selected and ready to name; the real canvas
    did nothing. Fixed through the same action as the Table button (TB-01.3,
    added). The right-click menu's Add a table here uses 20 / 20 in both:
    matched
  - Column: the preview opens the table in the Tables list with the
    column's name field focused and selected; the real canvas selected the
    column only. Fixed (NV-02.4, added)
  - Table, collapsed table, corner marks, header edges: matched (NV-02.3,
    TB-11.4); TB-03.1 reworded (the header double-click opens the list)
  - Line and its grip: both canvases reset the bend (RL-09.2). The preview
    captured the pointer on its scroller as soon as a line or grip was
    pressed, so the double-click reached the canvas and added a table
    under the line; fixed in the preview (owner, 2026-12-02: "fix the
    preview's line double-click bug"): it now captures once the drag
    starts, like its other gestures. The behavior test runs on both pages
  - Group header (rename in place) and note (open for writing): the real
    canvas cannot edit them yet; a double-click there does nothing (no
    table is added). With the groups and notes slices

- Linux CI (adviser, 2026-12-02, f441b4d: 12 parity tests failed on
  Linux only; reproduced in mcr.microsoft.com/playwright:v1.65.1-noble):
  - The preview reaches a zoom level by zooming out from 100%, and the
    layer the comparison gives each table kept text hinted for 100% until
    repainted; the comparison now repaints every diagram object on both
    pages once its styles are in (no visible change)
  - The preview's fully transparent connection dots make the text of a row
    with an attribute badge rasterize half a pixel softer on Linux; zoomed
    out, transparent dots (table not hovered or selected) are left out on
    both pages, shown dots are still compared
  - Notes: the comparison's line layers squash a real note into Svelte
    Flow's edge-label layer (grayscale text) while the preview's stays in
    its board (LCD text); notes now get their own layer on both pages, as
    tables do
  - Group headers zoomed out: the preview's scaled board draws text without
    LCD antialiasing, Svelte Flow's viewport with; a filter that changes no
    pixel draws both without. Layering headers instead moved the online
    shop's lines by half a pixel
  - Product note for the owner: on Linux below 100%, all real canvas text
    gets LCD antialiasing and the preview's does not; matching that in the
    product needs the viewport in its own layer, which moves lines by half
    a pixel (tried, rejected)

- PF-01.5 on CI (f441b4d: one 50 to 60 ms task at 2,000 tables): a lasso
  made its first table the selection's primary one, so the hidden Tables
  list opened it and scrolled to it (a 2,000-item layout, `scrollIntoView`
  33 to 46 ms with a 4x slower CPU). The list now opens a table only when
  exactly one is selected, as the preview does. The lasso's tables are now
  canvas state read by the mounted table nodes, so a lasso step no longer
  rebuilds all 2,000 nodes (one rebuild on release), and the table boxes are
  read once per lasso. Local timings on this machine are noisy (load 13 to
  18 from other apps; the Linux container fails even PF-01.4 at 500 tables,
  which CI passes), so CI is the judge

## Speed numbers

`bun run test:performance`, local (Apple silicon), 2026-12-02, all within
budget. PF-01.5 (a lasso selecting several tables, then panning with them
selected): 500 tables 60 / 60 / 59 fps at 100% / 35% / 15%, at most 0.5%
frames dropped; 2,000 tables 60 / 60 / 59 fps, at most 1.5% dropped; no long
tasks. PF-01.4 (panning, for comparison): 500 tables 60 / 60 / 59 fps, 2,000
tables 60 / 60 / 59 fps, at most 0.9% dropped, no long tasks.

## Shared and own parts

- Shared (`features/canvas-ui/`): table card, width rules, card geometry,
  relationship line and ends, relationship popup, context menu, several-tables
  Inspector, shortcuts sheet, undo message, snap guides, lasso and their
  overlay, Arrange math
- The preview's own: its sample data and diagram model, its scroll-based
  viewport, pointer gestures and their wiring, the single-table and group
  Inspector, groups, notes and presentation
- The real canvas's own: render data mapping, Svelte Flow viewport, node
  drag, handles (passed into the card as snippets), resize wiring

## Branch, pull request and CI

Branch `feat/canvas-selection`, pushed (owner approved, 2026-12-02).
Pull request #404 into `develop`: "feat:[#85] selection and editing on the
real canvas, matching the design preview". CI runs on every push; the
adviser merges once every check is green, then ticks the criteria.

## Update log

- 2026-12-02: started; owner decisions on menus, inspector, sheet and undo
  wording; scope grew by TB-11.3, TB-11.4, RL-04.2 and the behavior check
- 2026-12-02: shared table card and line in both canvases, preview resize
  in the real canvas, preview undo labels and message; unit tests (192) and
  the parity, preview, tables, canvas, relationships and columns specs (163)
  pass locally
- 2026-12-02: shared popup and shortcuts sheet, RL-04.2 with file format
  version 2; unit tests and the parity, preview, relationships, open and
  save, and tables specs (113) pass locally; dev server shown to the owner
- 2026-12-02: shared menus, inspector, lasso and guides; every selection
  feature on the real canvas; behavior spec passes on both pages
- 2026-12-02: real-editor selection spec, CV-19.4 comparisons for the new
  states (all match but 40 lasso pixels), PF-01.5 scenario written (not run
  yet), zoom menu (CV-17.4) and the preview's control bar, owner decisions
  applied (double-click opens the Tables list, copies always named as
  copies, 12 colors kept), docs and changelog; nudge and undo races fixed
- 2026-12-02: audit started (whole-canvas screenshots of both, every zoom
  and theme); crow's foot by default, Table and T add in the middle of the
  view, the collapse chevron (TB-13.1); hints and docs follow. Note: in the
  dev server, hot-swapping the editor can leave the tab read-only for a
  moment (the old copy still holds the tab lock); a reload fixes it, real
  builds are not affected
- 2026-12-02: audit fixes for groups, notes, grid, badges and toolbar; every
  feature spec (199 tests), check and unit tests pass; CV-19.4 at 50% and
  the lasso differ by a few pixels, waiting on the owner
- 2026-12-02: lasso matches the preview (focus fix, line highlight rule,
  overlays in Svelte Flow's front layer, keyboard focus ring); 220 of 223
  feature, behavior and parity tests pass; the 3 left are the 50% group
  corner pixels, still open
- 2026-12-02: group corner difference accepted and recorded (owner); one
  folder icon pixel left, asked the owner
- 2026-12-02: the group folder icon pixel accepted too (owner); all 22
  parity tests and 201 feature and behavior tests pass, checks pass
- 2026-12-02: pre-push checks pass: check, unit tests, acceptance (202 /
  332), links, the whole app Playwright suite, the speed tests (PF-01.4,
  PF-01.5); waiting for the owner's side-by-side check before the first push
- 2026-12-02: pushed, pull request #404 opened; 34 criteria ticked with
  (#404), statuses set; CV-14.3 test now checks the table lines up
- 2026-12-02: ticks taken back out at the adviser's request (a worktree's
  pull request ticks nothing); the 34 complete criteria are listed for the
  adviser; the CV-14.3 test change stays
- 2026-12-02: double-click follows the preview (owner): empty canvas adds a
  table (TB-01.3), a column opens its name in the Tables list (NV-02.4),
  TB-03.1 reworded; the preview's line double-click bug reported
- 2026-12-02: Linux parity fixed (21 of 22 in the Linux image, the last a
  toast timeout under load that passes on CI); PF-01.5 work proportional to
  the selection; check, unit, acceptance and 284 app tests pass locally
- 2026-12-02: the preview's line and grip double-click resets the line
  instead of adding a table (owner); RL-09.2 behavior test on both pages
