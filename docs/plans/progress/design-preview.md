# Design preview features (CV-19)

Worktree progress for the owner's new design preview features (issue #384,
CV-19 design preview parity). The owner designs features in the preview
first (`/d/online-shop`, `apps/web/src/lib/features/design-preview/`); the
real canvas then builds each one and the CV-19 comparison covers it. Each
feature below has a proposed feature entry and criteria for the real canvas
(ID left blank) for the adviser to add to the plan when folding.

- **Branch:** `feat/design-preview` (from `develop` at `32abb2e`; develop
  merged in at `15971bb`); pushed (owner approved, 2026-12-02)
- **Pull request:** #386 into `develop`
  (https://github.com/shibbirweb/dbtablesketch/pull/386); the adviser merges
- **CI:** running on #386. Locally before the push: `bun run check`, `bun run
  test` (scripts 119, website 19, core-protocol 8, file-format 34, web 188),
  `bun scripts/acceptance.ts`, `bun scripts/ci/links.ts`, the app's
  Playwright suite (193 passed, `E2E_PORT=4186`, 2 workers) and the
  website's (14 passed) all pass

## The owner's feature list

1. Group name and color (done, shown to the owner 2026-12-02)
2. Select several tables and group them (done, 2026-12-02)
3. Line handles on every segment and corner, and Tidy line (done,
   2026-12-02)
4. Enum columns with their values, for MySQL and PostgreSQL, and a
   dialect switch (done, 2026-12-02)
5. Presentation mode with drawing tools (done, 2026-12-02)
6. Reset all table positions to a tidy layout, after a confirmation
   (done, 2026-12-02)
7. The popup's arrow reverses the line's flow direction (done, 2026-12-02)
8. A selected table's corners resize its width (done, 2026-12-02)
9. Groups in the Tables list: drag to reorder, and a target icon that
   focuses the group on the canvas (done, 2026-12-02)
10. The online shop sample grows to cover every case, for the CV-19
    comparison (done, 2026-12-02)
11. Collapse all and expand all, for groups and for tables, in the Tables
    list (done, 2026-12-02)
12. A text tool in presentation mode, with tooltips on the bar, the laser
    as the default tool and the laser following color and size (done,
    2026-12-02)
13. A second sample diagram for MySQL with every MySQL case (the Blog),
    column attributes (default, auto increment, unsigned) in both samples,
    the same components for both (done, 2026-12-02)
14. A full screen button in the presentation bar (done, 2026-12-02)
15. Double-clicking a table on the canvas opens its collapsed group and the
    table in the Tables list (done, 2026-12-02)
16. to 24. The UI/UX batch the owner asked for after asking what was
    missing ("add all", 2026-12-02): copy, cut, paste and duplicate (16);
    right-click menus (17); align, distribute and snap guides (18); arrow
    keys nudge (19); a keyboard shortcuts sheet (20); undo feedback (21);
    zoom to selection (22); hover a line (23); collapse a table on the
    canvas (24) (all done, 2026-12-02)
25. An eye-soothing dark theme: tables and the background are hard to tell
    apart (done, 2026-12-02)
26. to 35. The second UI/UX batch ("add all", 2026-12-02): command palette
    (26), focus mode (27), column display modes (28), issue badges (29),
    column templates (30), locked tables (31), line labels (32), search
    highlight on the canvas (33), a zoom menu (34), first-run tips (35)
    (all done, 2026-12-02)

### 1. Group name and color

Owner's answers (2026-12-02): edit in both places, a toolbar on the canvas
and the Inspector; the 12 table colors; a new group takes the next color in
turn.

Built:

- Selecting a group (click its header) shows a palette toggle above the
  header's right end, like a note's. It opens a toolbar to its left with
  the 12 colors (the table color tokens, in the palette's order), Rename
  (opens the header's name field) and Delete (keeps the tables). The toggle
  and toolbar keep their screen size at any zoom.
- Selecting a group with the left panel open shows the Inspector tab with
  Group settings: name field, the 12 color swatches, the group's tables
  (each locates its table) and Delete group.
- A new group takes the color after the last group's, skipping colors
  other groups use while any is free (the sample's next is orange).
- Each change is one undo step (`setGroupColor`, `renameGroup`,
  `deleteGroup` in `preview-diagram.svelte.ts`).
- Bug fix the owner found: double-clicking a group header did not rename
  it and added a table instead (a note's double-click did not open it for
  writing either). Moving a table, note or group captured the pointer at
  pointer down, which sent the click and double-click to the canvas. The
  capture now starts once the drag passes the threshold.

Proposed for the real canvas (area GR; extends GR-05.2, which already has
rename and color in a context menu and the inspector):

- Feature: Group toolbar and settings. A selected group shows a toolbar
  toggle above its header's right end; the toolbar and the inspector both
  rename the group and set its color from the 12 table colors.
- [ ] GR-?.1 Selecting a group shows a palette toggle above the right end
  of its header, 28px on screen at every zoom; it opens a toolbar beside it
  with the 12 table colors (the current one marked), Rename and Delete, and
  closes it again.
- [ ] GR-?.2 Choosing a color in the toolbar or the inspector recolors the
  group's border, tint, header and folder icon at once, as one undo step.
- [ ] GR-?.3 Rename in the toolbar opens the header's name field with the
  name selected; double-clicking the header or F2 does the same; Enter
  saves, Escape cancels, an empty name keeps the old one.
- [ ] GR-?.4 Selecting a group with the left panel open shows its settings
  in the inspector: name, the 12 colors, its tables (clicking one selects
  and locates it) and Delete group, which keeps the tables.
- [ ] GR-?.5 A new group takes the next of the 12 colors after the last
  group's, skipping colors other groups use while one is free, so two new
  groups never look the same.
- [ ] CV-19.? The comparison covers a selected group with its toolbar open,
  light and dark.

### 2. Select several tables and group them

Owner's answers (2026-12-02): Shift-click, the lasso and Ctrl/Cmd+A select;
the Group button and Ctrl/Cmd+G make a group from the selection, and the
Inspector moves a multi-selection into an existing group; dragging moves
the selection together and Delete removes it, one undo step each. A plain
drag on empty canvas keeps panning; only Shift+drag draws the lasso.

Built:

- Shift-click a table adds it to the selection or takes it out. Shift-drag
  on empty canvas draws a lasso (a dashed blueprint box); the tables it
  touches show as selected while dragging and are selected on release. A
  plain drag on empty canvas still pans. Ctrl/Cmd+A selects every table
  (a shortcut only: the shared Edit menu has no Select all item, and this
  worktree does not change `features/shell/`).
- Dragging one of several selected tables moves them all (one undo step);
  clicking one without moving selects only it.
- The Group button and Ctrl/Cmd+G make a new group from every selected
  table, moving them out of their old groups (a table is in one group).
- With several tables selected and the left panel open, the Inspector
  shows "N tables selected": a Group field that moves them all into an
  existing group or out of any group (one undo step), the tables (each
  locates its table) and Delete N tables.
- Delete or Backspace deletes every selected table and their
  relationships, one undo step. Escape clears the selection. The export
  dialog's Selection scope takes every selected table.
- Commands: `deleteTables`, `setTablesGroup` (`preview-diagram.svelte.ts`);
  state: `multipleTableIds`, `selectedTableIds`, `selectTables`,
  `toggleTableSelection` (`editor-preview-state.svelte.ts`).

Proposed for the real canvas (areas SE and GR; SE-01 in
`11-ui-architecture.md` already plans Shift-click and the lasso, GR-01.2
and GR-07.1 grouping the selection):

- Feature: Select several tables. Shift-click, a Shift-drag lasso and
  Ctrl/Cmd+A select several tables, which move, group and delete together.
- [ ] SE-?.1 Shift-click on a table adds it to the selection or removes it;
  a plain click selects only that table.
- [ ] SE-?.2 Shift-drag on empty canvas draws a dashed box; tables it
  touches show as selected while dragging and are selected on release; a
  plain drag on empty canvas still pans.
- [ ] SE-?.3 Ctrl/Cmd+A selects every table (not while typing); Escape
  clears the selection.
- [ ] SE-?.4 Dragging one of several selected tables moves them all as one
  undo step; clicking one without moving selects only it.
- [ ] SE-?.5 Delete removes every selected table with its relationships as
  one undo step.
- [ ] SE-?.6 With several tables selected, the inspector shows "N tables
  selected", their list, a Group field that moves all of them into a group
  or out of any group (one undo step) and Delete.
- [ ] GR-?.6 The Group button and Ctrl/Cmd+G make one new group from every
  selected table, moving them out of their old groups.
- [ ] CV-19.? The comparison covers several selected tables and the lasso
  box while it is drawn.

### 3. Line handles and Tidy line

Owner's answers (2026-12-02): both segment and corner handles; a Tidy line
button (fewest corners that avoid tables, near where the line is).

Built:

- A selected line shows a pill on every segment long enough to grab (36px
  on screen) and a dot on every corner, both a fixed size on screen.
  Dragging a vertical segment slides it left or right, a horizontal one up
  or down; a corner moves both of its segments. The runs on the column
  rows cannot leave their rows, so dragging them (or their corner) adds a
  step just past the table. Right angles always hold, and the route
  follows its tables when they move. One undo step per drag; runs that
  line up are merged when the drag ends.
- While a line is automatic its free grip (RL-09.2) stays as before;
  handles under the grip are hidden. Once shaped by its handles the grip
  goes and pressing the line only selects it. Reset line (popup, or
  double-click the line) clears the shape.
- Tidy line in the popup's options, shown when a hand-shaped line has more
  than 2 corners: of the routes with no, one or two vertical runs (through
  the user's own runs, just past each table, halfway, or round above or
  below both tables) it takes the one that crosses the fewest tables, then
  has the fewest corners, then stays nearest, then is shortest. One undo
  step. The preview has no line context menu, so Tidy is in the popup only.
- Code: `canvas/manual-route.ts` (with `manual-route.test.ts`), the
  `route` on `SampleRelationship`, `placeRelationshipRoute` and
  `tidyRelationshipLine` in `preview-diagram.svelte.ts`.
- Fixed on the way: a gesture whose button release the canvas missed kept
  going on the next mouse move; any gesture now ends on a mouse move with
  no button held.

Proposed for the real canvas (area RL; extends RL-09.2):

- Feature: Shape a relationship line by hand. Handles on every segment
  and corner of a selected line, and Tidy line.
- [ ] RL-?.1 A selected line shows a handle on each segment and each
  corner, the same size on screen at every zoom (segments shorter than
  about 36px on screen have none).
- [ ] RL-?.2 Dragging a segment's handle slides that segment sideways and
  dragging a corner moves both of its segments, keeping right angles; one
  undo step per drag.
- [ ] RL-?.3 Dragging the segment that leaves a column row, or its corner,
  adds a step just past the table instead of moving the line off the row.
- [ ] RL-?.4 A hand-shaped line follows its tables when they move: the
  segments on the column rows move with the rows, the others stay.
- [ ] RL-?.5 A hand-shaped line with more than 2 corners offers Tidy line,
  which redraws it with the fewest corners that cross no table, near where
  it was, as one undo step.
- [ ] RL-?.6 Reset line puts a hand-shaped line back on its automatic
  route.
- [ ] CV-19.? The comparison covers a selected line with its handles, and
  a hand-shaped line.

### 4. Enum columns (option A)

Owner's choice (2026-12-02), as explained to the owner:

1. The PostgreSQL badge in the status bar becomes a menu: PostgreSQL /
   MySQL. Switching changes the type picker's list and how types show.
2. MySQL: picking `enum` (or `set`) opens a values row under the column in
   the Tables list: chips, Enter or comma adds, x removes, drag reorders,
   Backspace on the empty field removes the last. The canvas shows
   `enum('draft','paid')`, shortened, with a tooltip. Values belong to the
   column.
3. PostgreSQL: picking `enum` opens the same values row plus a name field
   (default `<table>_<column>`), which creates a named enum type. The type
   picker lists named enums in an Enums group for any column; editing the
   values from any column changes it for all. The canvas shows the name
   with the values in a tooltip.
4. Each change is one undo step.
5. Switching MySQL to PostgreSQL turns each column's values into its own
   named type; PostgreSQL to MySQL copies a named type's values into each
   column using it.

Built:

- Dialect switch: the status bar's dialect badge is a menu (PostgreSQL,
  MySQL) through a new optional `dialectControl` slot on the shared
  `features/shell/editor-status-bar.svelte` (owner approved; the real
  editor passes nothing and is unchanged). `setDialect` maps the types to
  the other dialect's nearest (`preview-dialects.ts`: uuid and char(36),
  timestamptz and datetime, integer and int, jsonb and json, boolean and
  tinyint(1), ...; unknown types are kept) and converts enums as above;
  one undo step. The type picker, Issues ("not a MySQL type") and the JSON
  export follow the dialect. `mysql-types.ts` is the MySQL list (with
  `enum` and `set`); the PostgreSQL list gained `enum`.
- PostgreSQL: picking `enum` makes a named enum `<table>_<column>` (a
  number added if taken) and links the column; the picker lists the
  diagram's enums in an Enums group (description: their values), so other
  columns can pick one. The values row shows the type name (rename checks
  for a taken name and renames every column's type) and "shared by N
  columns". The canvas shows the enum's name; its tooltip lists the values.
- MySQL: `enum` and `set` keep their values on the column; the canvas
  shows `enum('draft','paid')`, cut short at half the row with the full
  list in the tooltip.
- Values row (`tables-panel/enum-values-row.svelte`) under an enum column
  in the Tables list: chips, Enter or a comma adds (pasting "a, b" adds
  both), a repeated value is skipped with a toast, x removes, Backspace in
  the empty field removes the last, drag or Alt+Left/Right moves a chip,
  Escape clears and leaves the field. After picking enum, Enter moves into
  the values field.
- Issues: an enum with no values yet is a warning.
- Code: `SampleEnum`, `enumValues` and `enumId` on `SampleColumn`;
  `setColumnType`, `setColumnEnumValues`, `setEnumValues`, `renameEnum`,
  `setDialect`, `enumValuesOf` in `preview-diagram.svelte.ts`; enums and
  the dialect are in the undo snapshot. A MySQL `set` becomes a plain named
  enum on PostgreSQL (the preview has no enum arrays).

Proposed for the real canvas (areas CO and DM; with CO-03, the type
picker):

- Feature: Enum columns and their values.
- [ ] CO-?.1 Picking enum (or set on MySQL) opens a values row under the
  column in the Tables list: Enter or a comma adds a value, x removes one,
  Backspace in the empty field removes the last, dragging or
  Alt+Left/Right reorders; a repeated value is refused; each change is one
  undo step.
- [ ] CO-?.2 On MySQL the values belong to the column and the canvas shows
  `enum('a','b')`, shortened, with every value in a tooltip.
- [ ] CO-?.3 On PostgreSQL picking enum makes a named enum type
  (`<table>_<column>` by default, renamable, names unique); the type picker
  lists named enums in an Enums group; every column using one shares its
  values; the canvas shows the name with the values in a tooltip.
- [ ] CO-?.4 An enum with no values is flagged in Issues.
- [ ] DM-?.1 Changing the diagram's dialect maps every column type to the
  other dialect's nearest type; MySQL to PostgreSQL turns each column's
  values into a named enum of its own, PostgreSQL to MySQL copies a named
  enum's values into each column using it; one undo step.
- [ ] CV-19.? The comparison covers an enum column on both dialects.

### 5. Presentation mode

Owner's answers (2026-12-02): a Present toggle in the top bar (next to
Canvas, Code, Split), in the window (F11 for full screen). Tools: pen with
colors and sizes, highlighter, laser pointer, arrow and box shapes; a
stroke eraser (removes the whole stroke it touches) and Clear all; drawing
undo separate from diagram undo. Drawings are gone when leaving the mode.
The diagram is read-only while presenting; pan and zoom still work.

Built:

- Present button beside Canvas / Code / Split, through a new optional
  `afterViewSwitch` slot on the shared `features/shell/editor-top-bar.svelte`
  (owner approved; the real editor passes nothing). Presenting hides the
  top bar, both panels, the status bar, the canvas toolbar, the canvas
  controls and the minimap, clears the selection and fits the diagram to
  the bigger view.
- A floating bar at the bottom (`presentation/presentation-bar.svelte`):
  Pan, Pen, Highlighter, Laser pointer, Arrow, Box, Eraser; five colors
  (red, blue, green, amber, ink: the table color tokens and the foreground);
  three sizes (2, 4, 8 px on screen, four times wider for the highlighter);
  Undo drawing, Clear all drawings, Stop presenting.
- Drawings (`presentation/presentation-drawing.svelte.ts`,
  `presentation-layer.svelte`) are SVG in diagram coordinates in the
  diagram layer, so they pan and zoom with the tables; a stroke keeps the
  width it was drawn with relative to the tables. The laser shows a glowing
  dot with a 600 ms fading trail and leaves nothing. The eraser removes
  every whole stroke it touches; one eraser drag is one drawing undo step.
- Read-only: a capture-phase pointer handler on the canvas takes every
  press while presenting (Pan and Laser pan, drawing tools draw), so no
  table, note or line can be selected or moved; double-clicks add nothing.
  Keys: Escape stops, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo
  drawings, the zoom keys zoom, other editor shortcuts do nothing.
- Stopping clears every drawing and its history.

Proposed for the real canvas (areas CV and NV):

- Feature: Presentation mode.
- [ ] CV-?.1 Present (beside Canvas / Code / Split) shows the canvas alone:
  no top bar, panels, status bar or canvas toolbars, the diagram fitted to
  the view; Escape or Stop presenting returns to the editor as it was.
- [ ] CV-?.2 While presenting the diagram cannot be changed: presses pan or
  draw, never select or move objects; pan and zoom work.
- [ ] CV-?.3 Pen and highlighter draw freehand strokes, Arrow and Box draw
  shapes, in five colors and three sizes; drawings move and zoom with the
  diagram.
- [ ] CV-?.4 The laser pointer shows a dot with a short fading trail and
  leaves nothing behind.
- [ ] CV-?.5 The eraser removes each whole stroke it touches; Clear all
  removes every drawing; Ctrl/Cmd+Z undoes drawing steps, separate from the
  diagram's undo.
- [ ] CV-?.6 Drawings are never saved and are gone when presenting stops.

### 6. Reset all positions

Owner (2026-12-02): a button that lays every table out in a tidy layout,
after a confirmation ("Are you sure you want to reset all positions?").
Owner's answers (2026-12-02): in the canvas controls' ... menu (the View
menu is in the shared shell this worktree does not change; the real
editor adds it there); a layered layout by relationships: referenced
tables on the left, tables pointing at them to the right, rows ordered to
keep lines short and uncrossed, groups kept together as blocks, notes moved
beside the tables they were near, hand-shaped lines back to automatic. One
undo step, then fit to view.

Built:

- "Reset all positions..." at the end of the canvas ... menu opens a
  dialog, "Are you sure you want to reset all positions?", with Cancel and
  Reset all positions (`reset-positions-dialog.svelte`).
- `canvas/auto-layout.ts` (`tidyLayout`, with `auto-layout.test.ts`):
  blocks are groups and ungrouped tables; inside a block and between
  blocks, a table that references nothing is in column 0 and any other one
  column after the furthest table it references (cycles and
  self-references cut); each column is ordered by the rows of the items it
  links to (a sweep each way) and centered on the tallest. Groups keep
  their padding and header. The layout starts at the old top-left table,
  on the grid. Each note goes under the column of the table it was nearest
  to, at that table's x (a separate notes column made the sample too wide
  to fit at the 45% fit-to-view floor).
- `resetAllPositions` moves tables and notes and clears every bend and
  hand-shaped route, one undo step; the view then fits the diagram.

Proposed for the real canvas (area CV):

- Feature: Reset all positions.
- [ ] CV-?.1 Reset all positions (canvas ... menu and View menu) asks "Are
  you sure you want to reset all positions?"; Cancel changes nothing.
- [ ] CV-?.2 Confirming lays every table out by relationships: a
  referenced table left of the tables that point at it, no two tables
  overlapping, each group's tables together in their region with no other
  table inside it, notes placed under the tables without overlapping them,
  every position on the grid; every line goes back to its automatic route;
  the view fits the diagram.
- [ ] CV-?.3 The whole reset is one undo step.

### 7. Flow direction arrow

Owner (2026-12-02): the arrow between the two ends in the relationship
popup toggles which way the selected line's dashes flow.

Built:

- The arrow shows the way the dashes flow: from the foreign key to the
  referenced column by default (as the dashes always flowed), so on
  users.id and orders.user_id it now points from orders to users. It is a
  button; clicking reverses the flow (`isFlowReversed` on the
  relationship, `reverseRelationshipFlow`, one undo step) and the arrow
  turns. Its name says the direction ("The line flows from orders.user_id
  to users.id. Click to reverse it."). Reduced motion still stops the
  dashes.

Proposed for the real canvas (area RL; with RL-04, the flowing dash):

- [ ] RL-?.1 The arrow between the two ends in the relationship popup
  points the way the selected line's dashes flow (foreign key to
  referenced column by default); clicking it reverses the flow and the
  arrow, as one undo step, saved with the diagram.

### 8. Table width from the corners

Owner (2026-12-02): the selected table's corner marks were decoration
only (as on `develop`); dragging one now changes the width, with a minimum
that fits the name; the height follows the columns. Snaps to the grid, one
undo step. Double-clicking a corner fits the width to the content.

Built:

- The four corner marks keep their look (CV-19.2) and get resize cursors
  and a slightly larger hit area; the left and right edges of the header
  resize too (the rows' edges hold the connection dots, so they do not).
  The left side moves the table's x and keeps its right edge.
- Minimum width: 120, or the header padding plus the name (and comment
  icon); fit width: the widest column row (key icon, name, comment icon,
  type and `?`), rounded up to 4 (`tableMinimumWidthFor`,
  `tableContentWidth` in `table-geometry.ts`, estimated from the 12px
  monospace character width).
- `sizeTable` (during the drag) and `fitTableWidth` (one undo step).

Proposed for the real canvas (area TB):

- Feature: Resize a table's width.
- [ ] TB-?.1 A selected table's corner marks and the side edges of its
  header resize its width from that side, snapped to the grid, as one undo
  step; the height always follows the columns.
- [ ] TB-?.2 A table cannot be made narrower than its name needs (at least
  120); double-clicking a corner fits the width to the widest column row.
- [ ] TB-?.3 The width is saved with the layout and relationship lines
  follow the new edges.

### 9. Groups in the Tables list

Owner (2026-12-02): drag a group in the Tables list to reorder the groups,
and a target icon on each group that focuses it on the canvas, like a
table's.

Built:

- Each group header in the Tables list has a grip (shown on hover) to
  drag it up or down; a line shows where it lands, Escape cancels, the drop
  is one undo step (`placeGroup`). Alt+arrow keys on the header move it one
  place (the keyboard way). Search turns dragging off. The column drag
  helper became `row-reorder-drag.svelte.ts`, shared by columns and groups
  (columns behave as before).
- A target (crosshair) button on each group header, shown on hover and
  focus, selects the group and centers its region on the canvas
  (`locateGroup`, `locateGroupRequest`).

Proposed for the real canvas (areas GR and NV):

- [ ] GR-?.7 Dragging a group's grip in the Tables list (or Alt+arrow keys
  on its header) reorders the groups as one undo step; Escape cancels a
  drag.
- [ ] NV-?.1 A group's target button in the Tables list selects the group
  and scrolls the canvas to center it, like a table's.

### 10. The sample covers every case

Owner (2026-12-02): grow the online shop (not a second sample) so the real
canvas can be compared against every case: every relationship kind
(one-to-one, one-to-many, many-to-many through a junction, a
self-reference, optional ends, two lines between the same tables, a
hand-shaped line, a reversed flow), every column case (primary, composite
primary key, unique, index, nullable, defaults, comments, named and shared
enums, long names cut short, a wide table, many columns), every canvas
object (groups of one and of many tables, ungrouped tables, notes in
several colors and sizes, a table with no columns, every table color), and
any other state that is possible. The start page card's count and
thumbnail (`features/diagrams/sample-diagrams.ts`, outside the preview
folder) change with it; the owner approved that.

Built (`sample-schema.ts`): the six tables, three groups, five lines and
the note stay exactly where they were; around them:

- 17 tables, 14 relationships, 6 groups, 3 enums, 3 notes. New tables:
  `user_profiles` (one-to-one to users, required on the users side),
  `payments` (to orders; `coupon_id` optional on both ends; `method` is the
  `payment_method` enum), `coupons` (group Marketing, one table; `kind` is
  `coupon_kind`, an enum with no values yet), `shipments`, `warehouses`,
  `shipment_events` (group Fulfillment; two lines from shipments to
  warehouses, the second bent; `status` on shipments and shipment_events
  shares the `fulfillment_status` enum), `supplier_warehouses` and
  `suppliers` (group Supply; a many-to-many junction with a composite
  primary key of two key columns; the supplier line's flow is reversed),
  `audit_events` (13 columns, 340 wide), `customer_loyalty_program_memberships`
  (a name too long for its 220 width, and a long column name, both cut
  short), `archived_orders` (no columns). `shipments.order_id` has a
  hand-shaped route round the products table through the gaps between the
  groups. Every table color is used; group colors include pink, lime and
  cyan. Notes: yellow small (as before), blue medium, green large.
- Issues now also show archived_orders without a primary key, the enum
  without values, and customer_loyalty_program_memberships.user_id as a
  likely foreign key.
- The start page card says 17 tables with a new thumbnail
  (`features/diagrams/sample-diagrams.ts`).
- Preview tests updated for the counts (17 tables, users with 2
  relationships, Group 7, Green as the next group color, six groups in the
  list); the note test uses a 1600 by 1000 window so the note is not by the
  canvas edge.
- The preview cannot edit a composite primary key (choosing Primary key on
  one column clears the other); the sample just has two key columns.
  Column defaults are not modeled in the preview, so the sample has none.

For the adviser: CV-19.3's fixture ("the preview's online-shop diagram")
must be built from this grown sample.

### 11. Collapse and expand all in the Tables list

Owner's answers (2026-12-02): two icon buttons right of the search field,
one for groups (collapse all / expand all, toggling) and one for tables;
expanding all tables shows each table's columns as a compact read-only
list (name, type, key icons); clicking a table still opens it for editing.

Built (`tables-panel/tables-panel.svelte`, `table-list-item.svelte`):

- Right of the search field: a groups button (Collapse all groups while any
  group is open, else Expand all groups; folder-closed and folder-open
  icons) and a tables button (Expand all tables, showing their columns /
  Collapse all tables; list chevron icons). Search still opens every group
  while it has text.
- Expanded, every closed table lists its columns read-only (key or foreign
  key icon, name, type with `?` for nullable); a table with no columns
  lists none; clicking a table still opens it for editing; Collapse all
  tables also closes the open table.
- Fixed: the group grip in the list was not centered on its header (its
  `h-full` overrode the stretch); a test now checks it.

Proposed for the real canvas (area NV, the Tables list):

- [ ] NV-?.2 Buttons beside the Tables list search collapse or expand every
  group at once, and show or hide every table's columns (read-only) at
  once; collapsing all tables closes the open one.

### 12. Text in presentation mode

Owner's answers (2026-12-02): a Text tool; click the canvas and type, Enter
or clicking away finishes (Shift+Enter for a new line), Escape cancels; the
chosen color, the size buttons pick small, medium or large text; text moves
and zooms with the diagram, the eraser removes it, it is gone when
presenting stops; double-click a text to edit it. Later the same day: a
tooltip on every bar button on hover, the laser pointer as the tool
presenting starts with, and the laser following the chosen color and size.

Built:

- Text tool (after Box): a click on the canvas opens a field there in the
  chosen color and size (small, medium, large: 16, 24, 36 px on screen; the
  size tooltips say "Small text" and so on while Text is picked); Enter or
  a click elsewhere saves, Shift+Enter adds a line, Escape cancels without
  leaving presenting. A click with Text on a text, or a double-click on a
  text with any tool, edits it; emptied, it is removed. The text is SVG in
  diagram coordinates, so it pans and zooms; the eraser removes it; each
  save is one drawing undo step (`saveText`, `textAt` in
  `presentation-drawing.svelte.ts`).
- Every bar button has a tooltip (the shared Tooltip, rendered in the bar,
  `presentation/bar-tooltip.svelte`), replacing the native titles.
- The laser pointer is selected when presenting starts and again after it
  stops. Its dot (4, 6, 10 px) and trail (2, 4, 8 px) follow the size, and
  both follow the color.

Proposed for the real canvas (area CV):

- [ ] CV-?.7 The presentation Text tool writes text in the chosen color and
  size where the canvas is clicked (Enter saves, Shift+Enter adds a line,
  Escape cancels); double-clicking a text edits it; text moves and zooms
  with the diagram and the eraser removes it.
- [ ] CV-?.8 Every presentation bar button shows its name in a tooltip on
  hover and keyboard focus; the laser pointer is the tool presenting starts
  with, and follows the chosen color and size.

### 13. The MySQL sample and column attributes

Owner's answers (2026-12-02): a different domain (a blog) built for MySQL;
column attributes UNSIGNED, AUTO_INCREMENT and DEFAULT added to the
preview in both samples, edited in the Tables list and shown on the
canvas; the dialect switch stays in both. Both samples must use the same
components, so one design change affects both (owner). Later: the
attributes in the ... menu were hard to find, so each column row has a
toggle for them.

Built:

- One preview editor for both samples: `preview-samples.ts` maps the
  diagram id to its data (`onlineShopSample` in `sample-schema.ts`,
  `blogSample` in `sample-blog.ts`); `PreviewDiagram` is built from it
  (`providePreviewDiagram(diagramId)`). The start page lists "Blog"
  (MySQL, 14 tables) after the online shop
  (`features/diagrams/sample-diagrams.ts`, outside the preview folder,
  which the owner approved with feature 10); `/d/blog` opens it.
- The Blog (MySQL, 14 tables, 14 relationships, 5 groups, 3 notes):
  unsigned auto-increment ids, `enum` and `set` columns with defaults,
  `tinyint(1)` flags, `datetime` defaults of CURRENT_TIMESTAMP, `json`,
  `longtext`; a one-to-one (author_profiles), two self-references
  (categories, comments), two lines from posts to users (the editor's bent
  and optional), a line optional on both ends (posts.category_id), two
  junctions with composite primary keys (post_tags with a reversed flow,
  post_media), a hand-shaped line along the top (comments.author_id), a
  13-column wide table (page_views), a name too long for its table
  (newsletter_subscriptions_with_double_opt_in), a table with no columns
  (legacy_imports), an enum with no values (site_settings.theme), groups of
  one (Discussion) and of several, and tables in no group. Its starting
  positions came from Reset all positions' layout, then the hand-shaped
  line and the notes were placed.
- Column attributes (`isUnsigned`, `isAutoIncrement`, `defaultValue` on
  `SampleColumn`; `setColumnAttributes`, one undo step): an attributes row
  under the column in the Tables list (Default, Auto increment, called
  Identity on PostgreSQL, and Unsigned on MySQL for number types), opened
  by a toggle on the column row (lit while the column has attributes, its
  tooltip lists them) or from the ... menu. On the canvas: an "AI" badge,
  an "=" badge whose tooltip has the default (the value inline squeezed
  the column names), and `unsigned` after the type on MySQL. Switching the
  dialect maps now() and CURRENT_TIMESTAMP. The online shop's newer tables
  have some (audit_events.id identity, defaults on occurred_at,
  percent_off, happened_at and shipments.status); the original six tables
  are unchanged.

Proposed for the real canvas (areas CO, CV and PG):

- [ ] CO-?.5 A toggle on each column row in the Tables list opens its
  attributes: default value, auto increment (identity on PostgreSQL) and,
  on MySQL for number types, unsigned; the toggle is highlighted while the
  column has any; each change is one undo step.
- [ ] CO-?.6 The canvas marks an auto-increment column with "AI", a column
  with a default with "=" (the value in its tooltip), and writes
  `unsigned` after a MySQL number type; the column name keeps its room.
- [ ] PG-?.1 The start page offers two samples, the online shop
  (PostgreSQL) and the blog (MySQL), opening in the same editor.
- [ ] CV-19.? The comparison covers the blog sample too (its own fixture),
  and attribute badges.

### 14. Full screen in presentation mode

Owner (2026-12-02): a full screen button in the presentation bar.
Built: a Full screen / Exit full screen toggle before Stop presenting (the
browser's full screen, so Escape and F11 also leave it); stopping
presenting leaves full screen too.

- [ ] CV-?.9 The presentation bar has a full screen toggle; stopping
  presenting leaves full screen.

### 15. Reveal a table in the Tables list

Owner (2026-12-02): with the groups collapsed, double-clicking a table on
the canvas opens its group and the table in the list, so it is easy to
get there.

Built: double-clicking a table node (or a column row, which already opened
the column for editing) calls `revealTableInList`: the table is selected,
the Tables tab shows, its group's folder opens if it was collapsed (other
groups stay as they are), the table opens and scrolls into view. A single
click is unchanged.

- [ ] NV-?.3 Double-clicking a table on the canvas opens it in the Tables
  list, expanding its group if collapsed and scrolling to it; other groups
  keep their state.

### 16 to 24. UI/UX batch

Built as I proposed them to the owner (the owner said "add all"):

- 16 Copy, cut, paste, duplicate: Ctrl/Cmd+C, X, V, D and the Edit menu
  (now enabled). Copies take the selected tables (or a group's tables) with
  the lines between them, or a note; they are kept in the page. Paste adds
  copies 24 units further each time, named `users_copy`, `users_copy_2`,
  in their group if it still exists, and selects them; a hand-shaped route
  or bend is not copied. One undo step each (`pasteCopies`).
  The table's ... menu in the Tables list has Duplicate table too (owner,
  2026-12-02).
- 17 Right-click menus (`canvas/canvas-context-menu.svelte`, the shared
  dropdown opened at the pointer, rendered in the canvas so it stays in a
  landmark): a table (rename, color, move to group, collapse, show in the
  Tables list, zoom to it, copy, duplicate, delete), several tables (group
  them, arrange, collapse, zoom, copy, duplicate, delete), a group (rename,
  color, zoom, copy its tables, delete), a note (color, write in it,
  duplicate, delete), a line (Tidy line, Reset line, reverse the flow,
  zoom, delete) and empty canvas (add a table or note there, paste, select
  every table, fit to view). A right-click on one of several selected
  tables keeps them selected; right-clicks start no drag or pan.
- 18 Arrange in the Inspector's several-tables view and the right-click
  menu: align left edges, centers, right edges, tops, middles, bottoms, and
  equal gaps across or down (three or more); one undo step
  (`arrange-tables.ts`, `placeTablesAt`). Snap guides: dragging one table,
  an edge or center within 6 px on screen of another table's lines up with
  it (before the grid snap) and a dashed guide shows.
- 19 Arrow keys move the selected tables, note or group one grid step (12),
  Shift four; presses on the same objects less than 0.8 s apart are one
  undo step.
- 20 Help > Keyboard shortcuts and Ctrl/Cmd+/ open a sheet of every
  shortcut by area (`shortcuts-dialog.svelte`). F2 now also renames a
  selected group.
- 21 Undo and redo show a toast ("Undone: Table users moved") with the
  opposite action as its button (`historyEvent` on the diagram).
- 22 Zoom to selection: Shift+2, the canvas ... menu and the right-click
  menus fit the selected tables, group, note or line in view, like fit to
  view (`fitBounds`).
- 23 Hovering a line highlights it and its two columns and shows a tooltip
  by the pointer: `orders.user_id → users.id (N:1)`.
- 24 Collapse a table on the canvas: a chevron in the header (on hover and
  when selected), the Inspector's "Collapsed on the canvas" checkbox (the
  keyboard way), the right-click menu, and Collapse every table / Expand
  every table in the canvas ... menu. A collapsed table shows its header
  and column count; its lines meet the header (`isCollapsed`,
  `setTablesCollapsed`).

Proposed for the real canvas (areas SE, CV, TB, RL):

- [ ] SE-?.7 Ctrl/Cmd+C, X, V, D copy, cut, paste and duplicate the selected
  tables with the lines between them (and notes); copies get free names,
  paste a little further each time and are selected; one undo step.
- [ ] CV-?.10 Right-clicking a table, several tables, a group, a note, a
  line or empty canvas opens a menu of its actions with their shortcuts,
  usable by keyboard.
- [ ] SE-?.8 With several tables selected, Arrange aligns their edges,
  centers, tops, middles or bottoms, or spreads three or more evenly; one
  undo step.
- [ ] CV-?.11 Dragging a table shows a guide and lines it up when an edge
  or center comes near another table's.
- [ ] SE-?.9 Arrow keys move the selection one grid step (Shift: four); a
  quick burst is one undo step.
- [ ] NV-?.4 Help > Keyboard shortcuts and Ctrl/Cmd+/ list every shortcut.
- [ ] CV-?.12 Undo and redo show what they changed, with the opposite action.
- [ ] CV-?.13 Shift+2 zooms to the selection.
- [ ] RL-?.2 Hovering a line highlights it and its columns and names both
  ends and its kind.
- [ ] TB-?.4 A table collapses to its header on the canvas (chevron,
  inspector, menu, collapse every table); lines meet the header; saved
  with the layout.

### 25. A neutral dark theme

Owner (2026-12-02): in dark mode the tables and the background were hard to
tell apart. The owner chose to change the shared theme (so the real editor
and the website follow), looked at ten palettes rendered on the preview
(local screenshots, no published pages), then asked for the feel of a
reference screenshot: a neutral near-black canvas, dark grey cards with
clearly visible borders and row lines, soft white text, grey lines.

Built (only colors; no other product's UI copied):

- `packages/ui/src/theme.css` `.dark`: background `#141518`, canvas
  `#16171a`, card `#242528`, popover `#26272b`, muted and secondary
  `#2b2c30`, accent `#303136`, border and input `#3d3e44`, row stripe
  `#28292d`, text `#e8e8eb`, muted text `#a2a3aa`, blueprint soft
  `#22314b`, grid lines and dots a neutral grey. The blue (`#6ea8ff`), the
  key amber, the table colors and the note colors stay.
- `website/app/global.css` `.dark`: the same values for the docs
  framework's colors, so the site matches the app (its own copy of the
  palette; comments updated from "navy").
- Outside the preview folder (owner approved the shared theme); it changes
  the real editor's dark look too, which CV-19 compares in dark mode.

Proposed for the plan (area TH): the dark theme's tokens are the values
above; TB-04.2 (header text contrast at least 4.5:1 in both themes) keeps
covering the table colors on the new card color.

### 26 to 35. Second UI/UX batch

Built as proposed (the owner said "add all"):

- 26 Command palette, Ctrl/Cmd+K (`command-palette.svelte`): one search
  over actions (the menus' available commands and the preview's own:
  present, focus, column display, line labels, zoom to selection, reset
  positions, collapse or expand every table), tables and columns (columns
  only while searching). Up and Down, Enter runs or goes there (a table
  opens in the Tables list and the canvas scrolls to it; a column also
  takes the cursor), Escape closes.
- 27 Focus mode: F, the canvas ... menu and the table right-click menu.
  With tables selected, every table not linked to them is dimmed, and so
  are lines to dimmed tables.
- 28 Column display in the canvas ... menu: every column, keys only
  (primary keys and foreign keys) or table names only. Only the drawing
  changes; lines to a hidden column meet the table's header.
- 29 Issue badges: a warning badge with a count in a table's header when
  Issues lists it; clicking it opens the Issues panel.
- 30 Column templates: a Templates menu next to Add column in the Tables
  list: Id primary key (`uuid` with gen_random_uuid() on PostgreSQL, `int`
  unsigned auto increment on MySQL; it becomes the primary key), Timestamps
  (created_at and updated_at with now() or CURRENT_TIMESTAMP), Soft delete
  (deleted_at, nullable). Columns the table has already are skipped (a
  toast says so); one undo step.
- 31 Locked tables: right-click menus (a table, several tables, a group's
  tables) and the Inspector's "Locked in place". A locked table shows a
  lock icon (click to unlock), has no resize handles, and drags, arrow
  keys, arrange and Reset all positions leave it where it is. Copies are
  not locked.
- 32 Line labels in the canvas ... menu: none, the kind (1:1, N:1) or the
  constraint name (`orders_user_id_fkey` on PostgreSQL,
  `fk_orders_user_id` on MySQL; the preview has no constraint names of its
  own, so these follow each dialect's default naming).
- 33 The Tables list search also highlights on the canvas: tables whose
  name or a column matches stay, the rest are dimmed, matching columns are
  highlighted (`tableSearchText` moved to the editor state).
- 34 The zoom level in the canvas controls opens a zoom menu: 50, 75, 100,
  150 and 200%, fit to view, zoom to selection (it used to reset to 100%
  on a click; Ctrl/Cmd+0 still does). Two older preview tests now find it
  by `data-zoom-level`.
- 35 First-run tips: an empty canvas shows a "Start your diagram" card
  (add a table, link columns, select several, Ctrl/Cmd+K) with Table and
  Keyboard shortcuts buttons; it can be hidden (remembered in this
  browser when storage works).

Proposed for the real canvas (areas NV, CV, TB, CO, RL):

- [ ] NV-?.5 Ctrl/Cmd+K opens a command palette that finds actions, tables
  and columns and runs or goes to the chosen one by keyboard.
- [ ] CV-?.14 Focus mode (F) dims every table not linked to the selected
  ones.
- [ ] CV-?.15 The canvas can show every column, key columns only or table
  names only; lines to hidden columns meet the header.
- [ ] CV-?.16 A table with issues shows a badge with their count; clicking
  it opens the Issues panel.
- [ ] CO-?.7 Column templates add an id primary key, timestamps or a
  soft-delete column in the dialect's types, skipping columns that exist;
  one undo step.
- [ ] TB-?.5 A locked table cannot be moved or resized by drags, arrow
  keys, arrange or reset positions, and shows a lock icon.
- [ ] RL-?.3 Lines can be labelled with their kind or constraint name.
- [ ] NV-?.6 The Tables list search dims tables on the canvas that do not
  match and highlights matching columns.
- [ ] CV-?.17 The zoom level opens a menu of zoom steps, fit to view and
  zoom to selection.
- [ ] CV-?.18 An empty diagram shows first-run tips that can be hidden.

## Decisions

- Group colors are the 12 table color tokens (`groupColorNames` in
  `sample-schema.ts`); the preview's table palette stays at its 6.
- Selecting several tables shows the Inspector (when the left panel is
  open), since the Tables list edits one table at a time; selecting one
  table still shows the Tables list, as before.
- Shell slots (owner, 2026-12-02): `dialectControl` on
  `editor-status-bar.svelte` and `afterViewSwitch` on
  `editor-top-bar.svelte`, both optional; the real editor passes neither,
  so its markup is unchanged. The adviser should know in case the canvas
  worktree edits those files.
- The group toolbar's open state is not remembered across reloads (the
  note toolbar's is, through `LayoutState`, which this worktree does not
  change).

## Left

- Whatever else the owner adds; then the pre-push checks, the CHANGELOG
  line, the first commit and push (the owner asked to wait), and the pull
  request.
- Before pushing: `bun run check`, `bun run test`,
  `bun scripts/acceptance.ts`, `bun scripts/ci/links.ts` and the app's
  Playwright suite (`E2E_PORT=4186`, at most 2 workers).
- CHANGELOG lines (Added and Fixed under Unreleased) are in the first
  commit; update them if later features change what the sample shows.

## Update log

- 2026-12-02: feature 1 built (group toolbar, Inspector group settings,
  next color in turn) with the double-click fix; preview spec 26 / 26,
  vitest 178 / 178. Feature 2 specified.
- 2026-12-02: feature 2 built (Shift-click, lasso, Ctrl/Cmd+A, move,
  group, Inspector and delete for several tables); preview spec 30 / 30.
  Features 3 and 4 added to the list.
- 2026-12-02: features 3 (line handles, Tidy line) and 7 (flow arrow)
  built; gestures end on a buttonless mouse move; preview spec 32 / 32,
  route unit tests 6 / 6. Features 4 to 9 specified or queued.
- 2026-12-02: features 8 (table width) and 9 (group order and locate)
  built; preview spec 34 / 34. Feature 10 specified.
- 2026-12-02: feature 6 (Reset all positions) built; layout unit tests
  4 / 4, preview spec 35 / 35.
- 2026-12-02: feature 4 (enums, dialect switch) built, with the shell
  slots; preview spec 37 / 37.
- 2026-12-02: feature 5 (presentation mode) built; preview spec 38 / 38,
  app vitest 188 / 188.
- 2026-12-02: feature 10 (the sample covers every case) built; preview
  spec 38 / 38. Features 11 and 12 specified.
- 2026-12-02: features 11 (collapse and expand all) and 12 (presentation
  text, tooltips, laser default, laser color and size) built; group grip
  centered; preview spec 40 / 40. Feature 13 queued.
- 2026-12-02: features 13 (Blog sample, column attributes with a row
  toggle) and 14 (presentation full screen) built; preview spec 42 / 42.
- 2026-12-02: feature 15 (reveal a table in the list) built; `bun run
  check` passes after lint fixes (unused svelte-ignore comments, plain
  arrays for local lookups); app vitest 188 / 188, preview spec 43 / 43.
- 2026-12-02: CHANGELOG lines added; first commit on the branch (owner
  approved), not pushed.
- 2026-12-02: features 16 to 24 (UI/UX batch) built; `bun run check`
  passes; app vitest 188 / 188, preview spec 49 / 49. Feature 25 queued.
- 2026-12-02: feature 25 (neutral dark theme in the shared theme and the
  website) built.
- 2026-12-02: Duplicate table in the Tables list's table menu (owner).
- 2026-12-02: "No group" first (then a separator and the groups) in Move to
  group, in the Tables list's table menu and the right-click menu (owner).
  The Inspector's Group fields keep their order (an existing feature).
- 2026-12-02: second commit (UI/UX batch, neutral dark theme, menu tweaks;
  owner approved), not pushed.
- 2026-12-02: features 26 to 35 (second UI/UX batch) built; `bun run
  check` passes; app vitest 188 / 188, preview spec 54 / 54.
- 2026-12-02: third commit (second UI/UX batch; owner approved), not pushed.
- 2026-12-02: develop merged in; every pre-push check passes; pushing and
  opening the pull request (owner approved through the adviser). No more
  features on this branch.
- 2026-12-02: pushed; pull request #386 opened into develop; the adviser
  was told.
