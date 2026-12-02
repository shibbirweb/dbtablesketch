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

## Left

- Shared: context menus (view written, `canvas-context-menu-view.svelte`,
  not wired), several-tables inspector, lasso, snap guides
- Selection features SE-01 to SE-11, CV-14.3, NV-11 on the shared pieces
- Behavior tests on both pages; touch and small-screen checks; CV-19.4 and
  PF-01.5 additions; docs and changelog

## Criteria

Complete: none yet. Partial: none yet.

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
- Double-clicking a table header: the preview opens the table in the Tables
  list (NV-02.3, slice 3); the real canvas renames it in place (CV-13.1,
  ticked). Open: to ask the owner

## Speed numbers

None yet.

## Shared and own parts

- Shared (`features/canvas-ui/`): table card, width rules, card geometry,
  relationship line and ends, relationship popup, shortcuts sheet, undo
  message, Arrange math
- The preview's own: its sample data, scroll-based viewport and gestures,
  popup, menus, inspector, sheet, lasso and guides (until moved)
- The real canvas's own: render data mapping, Svelte Flow viewport, node
  drag, handles (passed into the card as snippets), resize wiring

## Branch, pull request and CI

Branch `feat/canvas-selection`, local commits only (owner approved local
work-in-progress commits, 2026-12-02), not pushed. No pull request yet.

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
