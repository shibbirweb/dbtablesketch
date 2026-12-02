# Progress: groups and notes on the real canvas

Worktree `worktrees/canvas-groups-notes`, branch `feat/canvas-groups-notes`
(from `develop` at 8e96525, not pushed yet). Slice 3 of the canvas slices (Next
up 1 in `PROGRESS.md`). Issues: GR-01 #72, GR-02 #73, GR-03 #74, GR-04 #75,
GR-05 #76, GR-06 #77, GR-07 #78, GR-08 #79, GR-09 #397, GR-10 #398, SN-01 #80,
SN-02 #81, SN-03 #82, SN-04 #83, SN-05 #84, TB-08 #26, TB-10 #28, CO-12 #42,
NV-02 #95, CV-13 #13, PF-01 #256, SE-01 #85, SE-03 #87, SE-04 #88, SE-05 #89,
SE-06 #90, SE-08 #92, SE-09 #93, SE-11 #400. Nothing is ticked here; the
adviser ticks after the merge.

**Last updated:** 2026-12-02

## Decisions

- Owner, 2026-12-02 (asked at the start of this slice): where a criterion
  describes something the design preview does not do, the real canvas follows
  the preview and the criterion is reworded to it and unticked. In the
  preview a group's area always hugs its tables (it has no stored size), and
  membership changes only through Create group (the toolbar's Group, Ctrl/Cmd+G,
  the several-tables menu), Move to group (a table's menu), the table's Group
  field and the several-tables Group field. Dragging a table never changes its
  group; the area grows to follow it. Groups are not collapsed on the canvas
  (only their folders in the Tables list, not saved), have no comment, no
  Delete all and no Duplicate; notes never join a group; N adds a note in the
  middle of the view, open for writing; Shift-click on a group or note selects
  it alone. The core keeps its group fields (`comment`, `layout.groups`,
  `note.group_id`) for later.

## Criteria reworded to the preview (to tell the adviser)

Owner decision 2026-12-02 (see Decisions). In `acceptance/01-canvas-editor.md`:
- Reworded (still unticked): GR-01.1 (the area wraps its tables, never drawn
  out), GR-02.1 (membership through Move to group and the Group fields, never
  by dragging), GR-03.2 (folders close in the Tables list, not on the
  canvas), GR-04.1 (no resizing by hand, notes never join), GR-05.1 (Delete
  keeps the tables, Copy its tables; no Delete all or Duplicate), GR-07.1
  (tables only, the new group selected), SN-01.1 (N adds in the middle of
  the view, open for writing), SE-01.1 (Shift-click on a group or note
  selects it alone), CV-13.2 (a note's text saves when left or closed with
  Escape, as in the preview, where Escape keeps the text).
- Dropped (struck through, README table 0 criteria, Dropped): TB-08.1 (drop
  onto a group) and GR-08.1 (group comment and collapsed state). Criteria
  334 to 332. The roadmap issues #26 (TB-08) and #79 (GR-08) need the
  adviser's sync; PROGRESS.md's count changes with the merge.

## Plan

1. Selection of a group or a note (SelectionState holds its id; the kind comes
   from the light index).
2. Shared components moved from the preview into `features/canvas-ui/`: the
   group region with its toolbar and name field, the note with its toolbar,
   text field and resize handles, the note resize math.
3. Real canvas: group header drag moves its tables (one undo step), click
   selects, double-click and F2 rename, the toolbar (color, Rename, Delete);
   notes drag, resize, write, color, font size, delete; the region follows its
   tables while they are dragged.
4. Commands: Delete and Backspace, nudge, zoom to selection, copy, rename for
   groups and notes; context menus for a group and a note; Move to group.
5. Inspector: group settings, the table's Group field, the several-tables
   Group field.
6. Tables list: group folders as in the preview (collapse, locate, order by
   drag and Alt+arrows), collapse and expand all, the closed row as in the
   preview, virtualized (PF-01.3).
7. Tests: behavior tests on both pages, parity states, speed scenarios.
8. Docs: wiki, CHANGELOG, criteria rewordings.

## Done

- Shared from the preview into `features/canvas-ui/`: `group-region.svelte` (header
  gestures, name field, palette toggle and toolbar), `sticky-note.svelte` (text
  field, resize handles, toggle and toolbar), `note-styles.ts` (note colors, text
  sizes, `resizedNoteBounds`), `group-colors.ts`. The preview renders them; its
  `group-region.svelte` and `note-node.svelte` are gone. Preview spec green.
- Core: `group.move` (reorder groups) with a conformance check and the
  `09-core-interface.md` row.
- Real canvas: group regions come from the light index and hug all their tables
  (drawn or not), follow a dragged table live, and a group with no tables is not
  drawn (the preview's rule); header press selects (Inspector tab when the left
  panel is open), drag moves every table (one undo step, "Group moved"),
  double-click and F2 rename, toolbar color, Rename, Delete. Notes: press
  selects, Svelte Flow drags (one undo step, "Note moved"), double-click or
  Enter writes, resize handles, toolbar colors, text sizes, Delete.
- `NoteAndGroupActions` (context `useNoteAndGroupActions`): add note, text,
  color, size, resize, move, delete; group add (next free color, GR-09.4),
  rename, color, delete keeping tables, `placeGroup`, `setTablesGroup`.
- Commands: N adds a note open for writing; Ctrl/Cmd+G selects the new group;
  Delete and Backspace delete a group (keeping tables) or a note; F2 renames a
  selected group; arrows nudge a note or a group's tables; copy, cut and
  duplicate take a group's tables or a note (the preview's); zoom to a group or
  note uses the group's hugging region.
- Context menus: group (Rename, Color, Zoom, Copy its tables, Delete group) and
  note (Color, Write in it, Duplicate, Delete note); the table menu gained Move
  to group, New group and Show in the Tables list.
- Tests (`canvas-behavior.spec.ts`, both pages): GR-09.1, GR-09.2, GR-03.1,
  GR-01.1, GR-05.1, GR-01.2, GR-07.1, GR-02.1, SN-01.1, CV-13.1, SN-02.1,
  SN-03.1, SN-04.1, SE-04.2 (note drag), SE-11.1 (note and group), SE-08.2
  (group and note); SE-05.1 menus now cover the group and note menus.
- Inspector: `canvas-ui/group-settings.svelte` (moved from the preview, both
  render it): name, 12 colors, its tables (locate), Delete group; the table's
  Group field; the several-tables Group field. Tests GR-09.3, SE-06.2, GR-02.1
  (Inspector field) on both pages.
- Tables list rebuilt as the preview's: folders by group (header with grip,
  chevron, folder icon, name, count, target button), the tables in no group
  after them, the closed row with its color bar, name, column count and
  crosshair; buttons close or open every folder and show or hide every
  table's columns (read-only). Virtualized (`table-list-rows.ts`): only rows in
  view plus 8 each side are drawn, regrouped into folder sections so the page
  looks the same; a folder whose header scrolled above the drawn rows still
  draws it, pinned. Group order by grip drag (line indicator, Escape cancels,
  off while searching) and Alt+Up/Down (`group-reorder-drag.svelte.ts`,
  `group.move`). A table selected alone opens and scrolls into view from the
  list (not per row); a canvas double-click reveals it, opening its folder.
- Index: `column_count` on every entry (for the closed rows); the core lists
  changed group entries in the order of groups and `group.move` touches every
  group, so a reorder reaches the UI (`DiagramIndex` keeps that order).
- Tests: `table-list-rows.test.ts` (GR-10.1, TB-10.2, PF-01.3),
  `diagram-index` GR-10.1, `canvas-behavior.spec.ts` the Tables list on both
  pages (TB-10.2, GR-10.1, NV-02.2, NV-02.3, NV-02.1), `tables-list.spec.ts`
  PF-01.3 with 5,000 tables (real editor).
- Differences kept: the real list keeps several tables open at once (TB-10.1,
  now reworded to one at a time and unticked, later slice); the read-only
  columns show the key icon but not
  the foreign key link icon (the list has no relationships per table yet).
- Tests: SE-01.1 (Shift-click on a group or note selects it alone), SE-03.1
  (paste into the copied table's group), SE-09.1 (Backspace, a note, not in a
  field), SE-04.2 (a text field edit is one step), CO-12.3 (group areas follow
  comment-taller tables) on both pages; SE-04.1 gained an edit (real);
  GR-06.1 and SN-05.1 SQL export checks in the core.
- Parity (CV-19.4, `design-parity.spec.ts`, both themes): a selected group
  with its toolbar, a group being renamed, the group settings, a selected note
  with its toolbar in four colors and the four text sizes, a note being
  written, the group and note menus; the several-tables Inspector now with its
  Group field and the table menu with Move to group and Show in the Tables
  list. Fixed for it: the real group region's root is positioned (the toolbar
  was 2 px left) and the real group toggle and toolbar are drawn in Svelte
  Flow's front layer (lines crossed them; the preview draws them above lines);
  the parity pages no longer hide the group and note toolbars. Not compared: a
  collapsed group (the preview has none on the canvas).
- Test note: the real canvas culls what lies under the right panel (Svelte
  Flow's pane ends there); the preview keeps every element in its DOM, so tests
  check objects in view on both pages.

## Left

- Full suites before pushing.
- User docs: none (owner, 2026-12-03, through the adviser: no docs/wiki changes
  until the first stable release; the wiki edits made here were reverted). SE-04.1's import part waits for the import dialog
  (IM-01): the real editor has no import yet.

## Owner answers (2026-12-03)

- Delete or Backspace on a focused group header: match the preview (nothing
  happens). Done: the shared header stops those keys; GR-05.1 reworded and
  tested. A selected group is still deleted from its toolbar, menu and
  Inspector, and by the keys when the focus is elsewhere, as in the preview.
- The Tables list opens one table at a time, as the preview does: TB-10.1
  reworded and unticked (177 / 332), the change itself is for a later slice
  (Next up for the adviser). Today the real list still keeps several open.
- Push approved; pull request opened (below).
- Cut (Ctrl/Cmd+X) with a group selected copies its tables and deletes the
  group, keeping the tables: intended (owner, 2026-12-03); both canvases do it.

## Preview behaviors checked

## Criteria

Complete (a test names it and covers every part of its wording):
- GR-01.1 (`canvas-behavior.spec.ts`, both pages: the area follows a table
  dragged out and stays its group; a group with no tables is not drawn,
  GR-01.2 test), GR-01.2, GR-02.1 (menu, Inspector field; several-tables
  field in SE-06.2), GR-03.1, GR-03.2 (TB-10.2 test closes folders; nothing
  on the canvas), GR-05.1 (toolbar Delete keeps tables; Copy its tables in
  the menu test and SE-03 code; color in GR-09.2), GR-05.2 (rename by
  double-click, menu item present, Inspector; color from toolbar, Inspector;
  the menu's Color submenu items are compared in SE-05.1 but not clicked),
  GR-06.1, GR-07.1, GR-09.1, GR-09.2, GR-09.3, GR-09.4 (GR-01.2 test: the
  next free color), GR-10.1.
- SN-01.1, SN-02.1, SN-03.1, SN-04.1 (corner resize; the size is saved
  through `layout.resize`, undo tested), CV-13.1, CV-13.2.
- TB-10.2, NV-02.1, NV-02.2, NV-02.3, CO-12.3.
- SE-01.1, SE-03.1, SE-04.2 (text field, drag, nudges), SE-06.2, SE-08.2
  (Shift+2, the zoom menu and the group menu; tables, group, note, line),
  SE-09.1, SE-11.1. GR-09.4 also has a unit test
  (`note-and-group-actions.test.ts`); SN-04.1 covers a corner and an edge.

Partial (left, and which slice brings it):
- GR-04.1: a table in at most one group and no nesting follow from the core
  and the UI (no test of a second group or nesting; the core's `group.add`
  moves members out of other groups, covered by GR-01.2's Accounts losing
  users). Ask the adviser whether that is enough.
- SN-05.1: SQL part tested; image and SVG export do not exist yet (EX-07).
- SE-04.1: move, edit, add, paste, delete tested; import waits for the import
  dialog (IM-01).
- SE-05.1 and SE-05.4: group and note menus done; lock items stay with TB-14,
  Tidy line with RL-12, focus with CV-21.
- PF-01.3: the Tables list done (5,000 tables, fewer than 100 rows); search
  results and the issue list are later (not virtualized yet).
- PF-01.5: groups and notes added; hand-shaped lines, enum and attribute
  badges and presentation drawings come with their slices.
- CV-19.4: group and note states added; hand-shaped lines, line labels,
  locked tables, issue badges and presentation mode come with their slices.

## Speed

Local, Apple M3, headless Chromium, `bun run test:performance` (tracing off).
PF-01.5 now opens its diagrams with every row of 25 tables in a group and a
note beside every 40th table (groups are never collapsed on the canvas, as in
the preview). The report gained the longest gap between frames (which shows
tasks under 50 ms) and the lasso's own longest frame.

- First run with groups: one 80 to 104 ms task at 2,000 tables (50 to 67 ms at
  500), even at 100%. Cause: the lasso switches the left panel to the
  Inspector; the hidden Tables list measured its rows as 0 high, so its window
  grew and mounted ever more rows (with their icons) in the hidden list. Fixed:
  a hidden list keeps its last heights and view height.
- After the fix, groups and notes: 500 and 2,000 tables at 100%, 35%, 15%: no
  long task, 0 to 1.4% dropped, lasso release within one frame (17 ms).
- Lasso release and pan, before (develop's list, all items in the page) and
  after (virtualized), no groups, 2,000 tables: at normal speed both within one
  frame (the measure's resolution). At 4x CPU slowdown (CANVAS_CPU_SLOWDOWN=4),
  15%: before 13.8% dropped, 4 long tasks up to 68 ms, lasso frame 50 ms;
  after 7.4% dropped, no long task, lasso frame 33 ms. 35%: before 5.8%
  dropped, after 1.5%.
- Left for later in PF-01.3 (recorded): search results and the issue list are
  not virtualized yet.

## Branch, pull request and CI

Branch `feat/canvas-groups-notes`, pushed. Pull request #421 into develop
(https://github.com/shibbirweb/dbtablesketch/pull/421); CI running.

## Update log

- 2026-12-02: worktree started; scope decision taken with the owner.
- 2026-12-02: shared group and note components, group and note editing on the
  real canvas, menus, commands, `group.move`; 32 group and note behavior tests
  green on both pages; first commit (owner approved local WIP commits; ask before
  the first push).
- 2026-12-02: Inspector group settings and Group fields; tests green.
- 2026-12-02: Tables list folders, group order, locate, virtualized; tests
  green on both pages.
- 2026-12-02: SE, CO-12.3, GR-06.1 and SN-05.1 tests.
- 2026-12-02: PF-01.5 with groups and notes (hidden list fix); group and note
  parity states.
- 2026-12-03: parity green in Playwright's Linux image (v1.65.1-noble, 24
  tests); wiki page Groups and notes, Tables list and editing pages,
  CHANGELOG; criteria reworded and two dropped; CV-13.2 test.
- 2026-12-03: wiki edits reverted (owner decision through the adviser); tests
  for GR-05.2's menu, SE-08.2's menus and a line, SN-04.1's edge, GR-09.4.
- 2026-12-03: owner answers applied (Delete on a focused group header does
  nothing; TB-10.1 reworded and unticked); pushing.
- 2026-12-03: pushed, pull request #421 opened.
- 2026-12-03: owner confirmed the group cut behavior is intended.
