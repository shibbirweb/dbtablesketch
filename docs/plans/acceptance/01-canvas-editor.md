# Acceptance: Canvas editor (CV, TB, CO, DB, IX, RL, GR, SN, SE, NV)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), UI:
[11-ui-architecture.md](../11-ui-architecture.md), data:
[06-data-model.md](../06-data-model.md). Rules for IDs, ticking and tests:
[README.md](README.md).

Phase 1 dialects are MySQL and PostgreSQL; Phase 2 adds SQL Server (DB-15,
CO-07), MariaDB (DB-02, DB-11), SQLite (DB-10) and schemas (DB-09).

CHECK constraints (CO-20) and sample data records get their editing UI in
Phase 2, but the core keeps them from Phase 1: they import, duplicate,
delete, undo and export with their table, so criteria here mention them.

## Canvas

## CV-01 Infinite canvas with pan and zoom

Phase 1.

- [x] CV-01.1 Dragging empty canvas with the pan tool, or with the mouse while holding Space, moves the view; there is no edge to the canvas. (#364)
- [x] CV-01.2 Mouse wheel and trackpad pinch zoom around the pointer, between 10% and 200%. (#364)
- [x] CV-01.3 Two-finger trackpad scroll pans the view instead of zooming. (#364)
- [x] CV-01.4 While a table, a note, a group, a new line from a column dot, a line's bend, a table's width or a note's size, or the lasso is dragged within 40 px of an edge of the view (or past it), the view scrolls that way 14 px a frame, the same speed anywhere in that band, and the dragged object stays under the pointer, as in the design preview. (#426)

## CV-02 Grid background

Phase 1.

- [x] CV-02.1 The canvas shows the design preview's blueprint grid by default: a line every 24 px on screen and a stronger one every 120, moving with the view and keeping its size when zooming, as the preview draws it, in the theme's colors (reworded and unticked, owner 2026-12-02: it was a dot grid that scaled with zoom). (#404)
- [x] CV-02.2 Image export in the print style has no grid (with EX-07).
- [x] CV-02.3 The grid style is a per-user choice between the design preview's blueprint lines and dots, from View and the canvas `...` menu; the choice is remembered, dots scale with zoom and both follow the theme (owner request 2026-12-01; the lines keep the preview's size on screen, owner 2026-12-02). (#426)

## CV-03 Viewport culling

Phase 1.

- [x] CV-03.1 With 500 tables loaded, only tables intersecting the view (plus a margin) exist in the DOM. (#364)
- [x] CV-03.2 Panning brings tables into view without visible pop-in at normal pan speed. (#364)
- [x] CV-03.3 A relationship whose line crosses the view stays drawn, selected or not, whether one, both or neither of its tables is in view, at every zoom and level of detail (owner, 2026-12-18: a selected line zoomed in vanished once both its tables left the view). (#832)

## CV-04 Minimap

Phase 1 (moved from Phase 2, owner 2026-12-01).

- [x] CV-04.1 A minimap docked above the bottom-right canvas controls shows the whole diagram (every table, group and note in its color, from the light index) and the current view as a rectangle; Alt/Option+M or the canvas `...` menu shows or hides it, and the choice is remembered. (#426)
- [x] CV-04.2 Clicking or dragging in the minimap moves the view there; with 2,000 tables it stays within the PF-01.4 budgets. (#426)
- [x] CV-04.3 The minimap follows the app's theme and has an accessible name; it is hidden in image export.

## CV-05 Auto layout and Reset all positions

Phase 1 (moved from Phase 2, owner, 2026-12-02, from the design preview; the preview's Reset all positions).

- [x] CV-05.1 Reset all positions in the canvas `...` menu asks "Are you sure you want to reset all positions?"; Cancel or Escape changes nothing. As in the design preview, there is no View menu item and no shortcut; the command palette offers it with NV-03. (#429)
- [x] CV-05.2 Confirming lays every table out by relationships: a referenced table left of the tables that point at it, no two tables overlapping, each group's tables together in their region with no other table inside it, notes under the tables they were nearest to without overlapping them, every position on the grid, locked tables (TB-14) left where they are (as in the design preview, the others are laid out as if a locked table had moved, so one may overlap it); every line goes back to its automatic route and the view fits the diagram. (#429)
- [x] CV-05.3 The whole reset is one undo step, and laying out 200 tables stays within the PF-03.1 auto layout budget. (#429)

## CV-06 Imported tables land as one block

Phase 2, static and server mode, every import source (SQL, DBML, Rails, our JSON, GitHub). Plan: [02-feature-inventory.md](../02-feature-inventory.md#1-canvas). Phase 1 places SQL imports right of the existing tables (IM-05.6); this feature places every import beside the tables it links to (IM-13).

- [x] CV-06.1 An import whose tables link to tables already on the canvas is placed as one block beside those tables: the block's bounding box sits at the layout gap from the linked tables' bounding box, on the first side of right, below, left and above where it overlaps no existing table, group or sticky note; a test checks the bounding boxes on fixtures linking to one and to three existing tables. (#901)
- [x] CV-06.2 An import that links to no existing table is placed right of the whole diagram, top aligned with it, and into an empty diagram it is laid out from the origin and the view fits it; no import is ever stacked at the origin of a diagram that has objects. (#901)
- [x] CV-06.3 Inside the block, tables without positions (SQL, DBML, Rails) are laid out by relationships as Reset all positions does (CV-05.2), and our JSON keeps its own positions (IM-11.3); every position is on the grid, and no imported table overlaps an existing table, group or sticky note (fixtures of 1, 10 and 200 imported tables). (#901)

Later: tables from the AI assistant and from its suggestions are placed the same way (Phase 4, AI-03 and AI-04).

## CV-07 Hover outline

Phase 1.

- [x] CV-07.1 Hovering a table, group or note shows it as the design preview does (a table: a stronger shadow and its connection dots, no outline; owner, 2026-12-02, until then an outline); moving away removes it. (#402)

## CV-08 Locate highlight

Phase 1.

- [x] CV-08.1 Locating a table (from the Tables list, its search, the Issues panel or the command palette) selects it, which highlights it, and moves it to the middle of the view. (Reworded 2026-12-11 to the design preview, which has no pulse.) (#570)
- [x] CV-08.2 With reduced motion on, the view moves at once instead of gliding. (#570)

## CV-09 Highlight attached relationships

Phase 1.

- [x] CV-09.1 Selecting a table highlights all relationships attached to it and dims none of the others. (#380)

## CV-10 Selection survives panning

Phase 1.

- [x] CV-10.1 Panning or zooming never clears the current selection. (#364)

## CV-11 Add new toolbar

Phase 1.

- [x] CV-11.1 The toolbar has Table, Note and Group, as the design preview does: Table adds a table and Note a note in the middle of the view, Group groups the selected tables (reworded, owner 2026-12-02: it placed the object under the pointer with a click). (#404)
- ~~CV-11.2 Escape cancels placement without creating anything. (#364)~~ Dropped (owner, 2026-12-02): objects are added in the middle of the view, as in the design preview, so there is no placement to cancel.

## CV-12 Collapse all tables

Phase 1.

- [x] CV-12.1 One action collapses every expanded table on the canvas to its header, saved in `layout.tables[id].collapsed`, as one undo step; Expand all reverses it. (#364)
- [x] CV-12.2 While a table is collapsed, its relationships attach to its header and stay drawn; expanding it attaches them to their columns again. (#364)

## CV-13 Double-click to rename

Phase 1.

- [x] CV-13.1 Double-clicking a group header or note opens an inline name editor with the text selected; double-clicking a table opens it in the Tables list (NV-02.3), as the design preview does (reworded and unticked, owner 2026-12-02: it renamed a table in place on the canvas). (#421)
- [x] CV-13.2 Enter or leaving a name field (a group header on the canvas, a table's name in the Tables list) saves the new name as one undo step and Escape cancels; a note's text is saved as one undo step when it is left or closed with Escape (Enter adds a line), as the design preview does (reworded and unticked with CV-13.1, owner 2026-12-02; reworded again 2026-12-02 for notes, owner 2026-12-02: the canvas follows the design preview). (#421)

## CV-14 Snap to grid

Phase 1.

- [x] CV-14.1 Moving or resizing objects snaps their position and size to the grid. (#364)
- [x] CV-14.2 Snapping can be turned off in View, and the choice is remembered. (#364)
- [x] CV-14.3 Dragging a table shows a dashed guide and lines it up when one of its edges or its center comes within 6 px on screen of another table's (before the grid snap). (#404)

## CV-15 Fullscreen toggle

Phase 1.

- [x] CV-15.1 View > Fullscreen puts the editor in fullscreen and back. (#364)
- [x] CV-15.2 In a browser without the Fullscreen API the action is hidden and nothing throws. (#364)

## CV-16 Batched loading

Phase 1.

- [x] CV-16.1 Opening a 1,000-table diagram renders in batches; the page responds to scrolling and clicks while the rest loads. (#364)
- [x] CV-16.2 A progress indicator shows until every visible table is rendered. (#369)

## CV-17 Fit, zoom keys and Space to pan

Phase 1.

- [x] CV-17.1 Fit to view shows every object with the design preview's margins (40 px at each side, 64 above and below, the diagram centred 24 units high), zooming out no further than 45%, as in the design preview: a larger diagram is shown in the middle and the rest is a pan away. Opening a diagram without a saved view and zoom to selection (SE-08.2) stop at the same zoom. (#429)
- [x] CV-17.2 `=` zooms in and `-` zooms out by fixed steps (for example 25%, 50%, 75%, 100%, 150%, 200%); the zoom buttons use the same steps. (#364)
- [x] CV-17.3 Holding Space turns the pointer into a hand and dragging pans; releasing returns to the previous tool. (#364)
- [x] CV-17.4 The zoom level in the canvas controls opens a menu of zoom steps (50, 75, 100, 150 and 200%), Fit to view and Zoom to selection; Ctrl/Cmd+0 sets 100%. (#404)

## CV-18 Selected table to the front

Phase 1.

- [x] CV-18.1 Selecting a table draws it above overlapping tables until another table is selected. (#364)

## CV-19 Matches the design preview

Phase 1 (owner, 2026-12-02). The design preview (`/d/online-shop`) is the reference for how the canvas looks and behaves; every feature both have must match it. A difference the owner accepts is recorded in `11-ui-architecture.md` (Design preview parity) and left out of the comparison there, never silently.

- [x] CV-19.1 Column connection points look like the preview's: round dots with a ring in the card color, 10px on screen at every zoom, shown on hover, on the selected table and while drawing a relationship; the table handles beside the header are never shown. (#402)
- [x] CV-19.2 A selected table looks like the preview's: the blue border and soft ring with a small square mark at each corner, and no second hover outline on top; a hovered table shows the preview's hover (CV-07.1: a stronger shadow and its connection dots). (#402)
- [x] CV-19.3 Pixel perfect (owner, 2026-12-02): both design preview samples, the grown 17-table online shop (PostgreSQL) and the Blog (MySQL), each opened in the real editor from a fixture with the same tables, columns, colors, positions, groups, notes and lines, look the same as the preview: element screenshots of each table, group, note and line, taken from both in the same test run in the light and dark themes, differ in no pixel apart from anti-aliased edge pixels. It runs in CI on every pull request, with no stored baseline images. (#614)
- [x] CV-19.4 The same comparison covers the states the preview has: a hovered and a selected table, several selected tables and the lasso while drawn, a selected group with its toolbar, a selected and a hovered line with its handles and popup, a hand-shaped line, enum columns and attribute badges on both dialects, a collapsed and a locked table, issue badges, the context menus, the 50% and 25% levels of detail, and presentation mode with drawings; each preview feature added later gets its comparison when the real canvas builds it. The open table's index rows are a recorded difference: the real rows (kind, columns, name, grip; IX-02 to IX-05) stay richer than the preview's (D7 of the archived `canvas-pixel-parity` plan, the adviser's choice, the owner may change it). (#625)

## CV-20 Presentation mode

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CV-20.1 Present (beside Canvas, Code and Split) shows the canvas alone: no top bar, panels, status bar or canvas toolbars, the selection cleared and the diagram fitted to the view; Escape or Stop presenting returns to the editor as it was. (#445)
- [x] CV-20.2 While presenting the diagram cannot be changed: presses pan or draw, never select or move objects; pan and zoom work, and editor shortcuts other than zoom and drawing undo do nothing. (#445)
- [x] CV-20.3 Pen and highlighter draw freehand strokes, Arrow and Box draw shapes, in five colors and three sizes; drawings move and zoom with the diagram. (#445)
- [x] CV-20.4 The laser pointer is the tool presenting starts with; it shows a dot with a short fading trail in the chosen color and size and leaves nothing behind. (#445)
- [x] CV-20.5 The Text tool writes text in the chosen color and size where the canvas is clicked (Enter saves, Shift+Enter adds a line, Escape cancels); double-clicking a text edits it. (#445)
- [x] CV-20.6 The eraser removes each whole stroke or text it touches; Clear all removes every drawing; Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawing steps, separate from the diagram's undo. (#445)
- [x] CV-20.7 Drawings are never saved and are gone when presenting stops. (#445)
- [x] CV-20.8 Every presentation bar button shows its name in a tooltip on hover and keyboard focus. (#445)
- [x] CV-20.9 The presentation bar has a full screen toggle; stopping presenting leaves full screen. (#445)

## CV-21 Focus mode

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CV-21.1 Focus mode (F, the canvas `...` menu and a table's context menu) dims every table not linked to the selected ones, and the lines to dimmed tables; turning it off restores them. (#426)

## CV-22 Column display

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CV-22.1 The canvas `...` menu shows every column, key columns only (primary and foreign keys) or table names only; only the drawing changes. A line to a hidden column meets its table's first drawn row, as in the design preview, and under table names only every line meets the headers. (#426)

## CV-23 Issue badges on tables

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CV-23.1 A table that the Issues panel lists shows a warning badge with the count in its header; clicking it opens the Issues panel, which lists that table's issues with a link to it, as in the design preview. (#426)

## CV-24 First-run tips

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CV-24.1 An empty diagram shows a "Start your diagram" card (add a table, link columns, select several, Ctrl/Cmd+K) with Table and Keyboard shortcuts buttons; it can be hidden, and stays hidden in that browser. (#426)


## CV-25 Optimized view

Phase 1 (owner, 2026-12-18).

- [x] CV-25.1 Preferences has a View section with an Optimized view switch, off by default and remembered in this browser; it shows on the design preview and the real editor, in static and server mode (the server build's Preferences shows only this section). (#832)
- [x] CV-25.2 With Optimized view off, tables keep every row at every zoom: no levels of detail (PF-01.2) and no rectangles (PF-01.6), on both canvases. (#832)
- [x] CV-25.3 With Optimized view on, the canvas uses the levels of detail (PF-01.2) and the rectangles (PF-01.6); switching it changes the canvas at once, without a reload. (#832)
- [x] CV-25.4 With Optimized view off, a scripted pan of 500 tables at 100%, 35% and 15% stays within its own budgets in the budgets file, set from CI measurements as #694's were. (#832)
## Tables

## TB-01 Add a table

Phase 1.

- [x] TB-01.1 Pressing `T` (or Table in the toolbar) adds a table in the middle of the view, as the design preview does (reworded and unticked, owner 2026-12-02: it was placed with a click); the canvas menu's Add a table here adds it where you right-clicked. (#404)
- [x] TB-01.2 The new table is selected and appears in the tables panel. (#364)
- [x] TB-01.3 Double-clicking empty canvas adds a table there, as the design preview does: its top left corner 120 left of and 20 above the pointer, snapped, selected and ready to name in the Tables list; a double-click on a table, a line, a note, a group's header or a canvas control keeps its own meaning (added, owner 2026-12-02: follow the preview for double-click). (#404)

## TB-02 New table defaults

Phase 1.

- [x] TB-02.1 A new table gets a unique name (`table_1`, `table_2`, ...) and one `id` column of the diagram's default column type set as primary key; on MySQL and MariaDB it is `int unsigned` until another default type is chosen in Diagram settings (DM-05.4; reworded, owner 2026-12-24: it was `bigint`). (#364)
- [x] TB-02.2 Focus moves to the table name input with the name selected. (#364)

## TB-03 Rename a table

Phase 1.

- [x] TB-03.1 The table can be renamed from the inspector name field and the pencil icon; a header double-click opens the table in the Tables list instead (NV-02.3), as the design preview does (reworded, owner 2026-12-02: it renamed the table). (#364)
- [x] TB-03.2 Renaming to a name already used in the same schema shows an error and keeps the old name. (#364)

## TB-04 Table colors

Phase 1.

- [x] TB-04.1 The inspector offers 12 colors; the chosen color shows on the table header and is saved. (#364)
- [x] TB-04.2 Every color keeps readable header text in both light and dark themes (contrast at least 4.5:1). (#364)
- [x] TB-04.3 A new table takes the diagram's default table color (DM-05): with `auto` (the default) each new table gets the next of the 12 colors in turn, so new tables are never grey; with a chosen color every new table gets that color (owner, 2026-12-02). (#402)

## TB-05 Table comment

Phase 1.

- [x] TB-05.1 A table comment can be added, edited and removed in the inspector; the table header shows a comment icon when one is set. (#364)
- [x] TB-05.2 SQL export writes the comment for MySQL (`COMMENT`) and PostgreSQL (`COMMENT ON TABLE`). (#364)

## TB-06 Duplicate a table

Phase 1.

- [x] TB-06.1 Duplicate creates a copy beside the original with every column, index, check and attribute, a unique name and new ids. (#364)
- [x] TB-06.2 Relationships are not copied for a single duplicated table. (#369)

## TB-07 Delete a table

Phase 1.

- [x] TB-07.1 Deleting a table removes its columns, indexes, checks, records and every relationship attached to it, as one undo step. (#364)
- [x] TB-07.2 Undo restores the table and all of those exactly. (#369)

## TB-08 Drop onto a group

Phase 1.

- ~~TB-08.1 Dropping a table inside a group's area makes it a member of that group; dropping it outside removes it.~~ Dropped (owner, 2026-12-02): in the design preview a drop never changes a table's group (the area follows the table); membership changes as in GR-02.1.

## TB-09 Rename keeps relationships

Phase 1.

- [x] TB-09.1 Renaming a table keeps every relationship pointing to it, and SQL export uses the new name in `REFERENCES`. (#364)

## TB-10 Expand and collapse in the panel

Phase 1.

- [x] TB-10.1 Clicking a table in the Tables list opens it to show its columns and closes the table open before, so one table is open at a time, as the design preview does; clicking its name closes it (reworded and unticked, owner 2026-12-03: several tables stayed open, remembered per diagram). (#426)
- [x] TB-10.2 Buttons beside the Tables list search collapse or expand every group at once, and show or hide every table's columns (read-only) at once; collapsing all tables also closes the open one. (#421)

## TB-11 Resize a table

Phase 1.

- [x] TB-11.1 Dragging a selected table's corner marks or its header's side edges changes its width, as in the design preview (reworded and unticked, owner 2026-12-02: it was the whole left or right edge); the width is saved in `layout.tables[id].width` and restored on reload. (#404)
- ~~TB-11.2 Width never goes below the space the longest column name and type need. (#364)~~ Dropped (owner, 2026-12-02): the design preview lets a table narrow to its name (TB-11.4), cutting long rows short, and the canvas follows the preview.
- [x] TB-11.3 A selected table's corner marks and the side edges of its header resize its width from that side (the column rows' edges keep the connection dots), snapped to the grid, as one undo step; the height always follows the columns. (#404)
- [x] TB-11.4 A table cannot be made narrower than its name needs (at least 120); double-clicking a corner fits the width to the widest column row. (#404)

## TB-12 Default name for an empty name

Phase 1.

- [x] TB-12.1 Saving an empty table name restores a generated unique name instead of leaving it blank. (#364)

## TB-13 Collapse a table on the canvas

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] TB-13.1 A chevron in a table's header (on hover and when selected), the inspector's "Collapsed on the canvas" and the table's context menu collapse that table to its header with its column count, as one undo step; its lines meet the header and the state is saved in the layout. (#426)

## TB-14 Locked tables

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] TB-14.1 A table locked from its context menu or the inspector ("Locked in place") shows a lock icon (clicking it unlocks), has no resize handles, and drags, arrow keys, Arrange and Reset all positions leave it where it is; copies are not locked; the state is saved. (#429)

## Columns

## CO-01 Add a column

Phase 1.

- [x] CO-01.1 Add column in the inspector, or Ctrl/Cmd+Enter, adds a column at the bottom of the selected table and focuses its name. (#369)
- [x] CO-01.2 With no table selected, Ctrl/Cmd+Enter adds the column to the most recently edited table. (#369)

## CO-02 Inline column controls

Phase 1.

- [x] CO-02.1 Each column row has name, data type, a nullable toggle and a key type (Primary key, Unique, Index, None). (#369)
- [x] CO-02.2 A nullable column shows `?` after its type on the canvas. (#369)
- [x] CO-02.3 Key types follow the canonical rule in the data model (single-column primary key and unique are column flags; Index adds a one-column index entry). (#369)

## CO-03 Data type picker

Phase 1.

- [x] CO-03.1 The picker lists only the diagram dialect's types, filtered as the user types, aliases included (typing `int8` finds `bigint` in PostgreSQL). (#369)
- [x] CO-03.2 Params can be typed with the type (`varchar(255)`, `decimal(8,2)`) and are stored as `params`. (#369)
- [x] CO-03.3 Unknown type names are accepted as custom types and flagged by a warning (EX-12). (#369)

## CO-04 Attributes panel

Phase 1.

- [x] CO-04.1 Attributes in the column's `...` menu opens the column's attributes row (CO-04.2), showing only attributes the type and dialect support; the comment opens its own field under the row and enum values have their own row (CO-09.3), as in the design preview. (#369) (#431)
- [x] CO-04.2 A toggle on each column row in the Tables list opens its attributes row (default value, auto increment, called identity on PostgreSQL, and unsigned for MySQL number types); the toggle is highlighted while the column has any, and its tooltip lists them; each change is one undo step. (#431)
- [x] CO-04.3 The canvas marks an auto-increment column with an "AI" badge and a column with a default with an "=" badge whose tooltip shows the value, and writes `unsigned` after a MySQL number type; the column name keeps its room. (#431)

## CO-05 Default value with inferred kind

Phase 1.

- [x] CO-05.1 A known function typed as the default (`now()`, `CURRENT_TIMESTAMP`, `uuid_generate_v4()` in PostgreSQL) is kept as a function and exports unquoted; the field shows no kind badge, as in the design preview. (#369) (#431)
- [x] CO-05.2 A number on a numeric column is kept as a number and exports unquoted; other text exports as a quoted string. (#369) (#431)
- [x] CO-05.3 Wrapping the value in single quotes forces a string (`'now()'` exports as `'now()'`). (#369)

## CO-06 Auto increment

Phase 1.

- [x] CO-06.1 Auto increment is offered for MySQL integer types and exports `AUTO_INCREMENT`. (#369)
- [x] CO-06.2 In PostgreSQL the same flag exports as `GENERATED BY DEFAULT AS IDENTITY`; importing `SERIAL`, `BIGSERIAL` or an identity column sets the flag. (#369)

## CO-07 Identity

Phase 2, static and server mode, SQL Server diagrams (DB-15). Plan: [02-feature-inventory.md](../02-feature-inventory.md#3-columns).

- [ ] CO-07.1 On a SQL Server diagram the attributes row (CO-04.2) offers Identity, in place of auto increment, for `tinyint`, `smallint`, `int`, `bigint` and `decimal` or `numeric` with scale 0, and for no other type; turning it on stores `identity: { "seed": 1, "increment": 1 }` and turning it off stores `null`; each is one undo step.
- [ ] CO-07.2 An identity column shows its seed and increment as `(1,1)` in its attributes row; clicking them opens a seed field and an increment field that take whole numbers, refuse an increment of 0 with a message, and commit as one undo step. The design preview gets this control first for the owner's look.
- [ ] CO-07.3 The canvas marks an identity column with the auto increment badge (CO-04.3), whose tooltip shows `IDENTITY(seed, increment)`, for example `IDENTITY(100,5)`.
- [ ] CO-07.4 A table takes one identity column: turning Identity on for a second column is refused with a message, and an imported or opened diagram with two is listed in the Issues panel as an error.
- [ ] CO-07.5 SQL Server export writes `IDENTITY(seed, increment)` after the type (`[id] int IDENTITY(100,5) NOT NULL`), and the SQL Server import reads it back with the same seed and increment (a round trip test on a fixture).
- [ ] CO-07.6 Changing the dialect (DB-14) from SQL Server turns an identity column into an auto increment one, and lists it in the Issues panel when its seed or increment was not 1; changing to SQL Server turns auto increment on an integer column into `IDENTITY(1,1)`.

## CO-08 Unsigned

Phase 1.

- [x] CO-08.1 Unsigned is offered only for MySQL integer, decimal and float types and exports `UNSIGNED`; auto increment is offered only for integer types. (#369) (#431)

## CO-09 Enum values

Phase 1.

- [x] CO-09.1 An enum column accepts a comma-separated list of values, shown in its values row (CO-09.3). (#369) (#431)
- [x] CO-09.2 SQL export writes MySQL `ENUM(...)` inline and a PostgreSQL `CREATE TYPE ... AS ENUM` used by the column. (#369)
- [x] CO-09.3 Picking enum (or set on MySQL) opens a values row under the column in the Tables list: Enter or a comma adds a value (pasting "a, b" adds both), x removes one, Backspace in the empty field removes the last, dragging or Alt+Left/Right reorders; a repeated value is refused with a message; each change is one undo step. (#431)
- [x] CO-09.4 On MySQL the values belong to the column and the canvas shows `enum('a','b')`, cut short at half the row, with every value in a tooltip. (#431)
- [x] CO-09.5 On PostgreSQL picking enum makes a named enum type (`<table>_<column>` by default, renamable, names unique); the type picker lists the diagram's enums in an Enums group; every column using one shares its values; the canvas shows the name with the values in a tooltip. (#431)
- [x] CO-09.6 An enum with no values is listed in the Issues panel. (#431)

## CO-10 Set values

Phase 1.

- [x] CO-10.1 MySQL `SET` columns accept a comma-separated list of values and export `SET(...)`. (#369)

## CO-11 Array types

Phase 1.

- [x] CO-11.1 PostgreSQL columns accept array types (`text[]`, `int[][]`), stored as `array_dims`, shown and exported with their brackets. (#369)

## CO-12 Column comment

Phase 1.

- [x] CO-12.1 A column comment shows a comment icon on the canvas row and its text on hover or focus. (#369)
- [x] CO-12.2 SQL export writes column comments for MySQL and PostgreSQL. (#369)
- [x] CO-12.3 A canvas control and View > Show comments show every column comment under its row and the table comment under its header on the canvas (owner request 2026-11-30); lines and group regions follow the taller tables, and the choice is remembered. (#421)
- [x] CO-12.4 The open table's header in the Tables list has Show comment fields, which shows a comment field under every column, as the design preview; the choice is remembered (added 2026-12-11, CV-19 Q1). (#614)

## CO-13 Reorder columns

Phase 1.

- [x] CO-13.1 Dragging a column's handle (shown on hover) in the inspector reorders it; the order is saved and used by exports. Canvas rows are not reorder targets, since their drag draws relationships. (#369)
- [x] CO-13.2 Columns can also be moved with the keyboard (move up and move down actions). (#369)
- [x] CO-13.3 While a column is dragged by its grip, it stays inside its own table's column list and the other rows move aside to show where it will land, with no empty gap left behind; the drop is one undo step and Escape puts every row back (owner request 2026-12-01). (#380)

## CO-14 Delete a column

Phase 1.

- [x] CO-14.1 Deleting a column removes its relationships and its parts in indexes; an index left with no parts is removed. (#369)
- [x] CO-14.2 Undo restores the column, its relationships and index parts. (#369)

## CO-15 Type change clears attributes

Phase 1.

- [x] CO-15.1 Changing a column to a type that does not support an attribute (for example auto increment on `varchar`) clears that attribute. (#369)

## CO-16 Copy a link to a column

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#3-columns). The link is the docs view's column link (DC-04); the design preview gets the menu item and the docs view's Show on canvas first for the owner's look.

- [ ] CO-16.1 A column's More actions menu in the Tables list (CO-02) has Copy link to column, which copies the same link DC-04.1 copies for that column and says "Link copied".
- [ ] CO-16.2 Each column row in the docs view has Show on canvas, which opens the editor with the column selected: its table located (CV-08's highlight) and the row highlighted on the canvas and in the Tables list (CO-17.1).

## CO-17 Selected column highlight

Phase 1.

- [x] CO-17.1 Selecting a column in the inspector highlights the same row on the canvas, and the other way round. (#369)

## CO-18 Default lengths and default column type

Phase 1.

- [x] CO-18.1 New `varchar` and `char` columns get a default length (255 and 1) unless one is given. (#369)
- [x] CO-18.2 New columns use the diagram's default column type setting (`bigint` unless changed), including its params. (#369)

## CO-19 Clipboard in text fields

Phase 1.

- [x] CO-19.1 Cut, copy, paste, undo and select all inside a text field act on the text only, never on canvas objects. (#369)

## CO-20 CHECK constraints

Phase 2, static and server mode, every dialect. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions). The core keeps checks since Phase 1 (`column.checks`, `table.checks`, `06-data-model.md`, Check); this feature adds their editing, display, SQL and validation.

- [x] CO-20.1 The column's attributes row (CO-04.2) has a Check field: an expression entered there (`price > 0`) adds a column check with an optional name, a column can have several, and each can be edited or removed; each change is one undo step; the attributes toggle is highlighted while the column has a check and its tooltip lists the expressions. The design preview gets this field first for the owner's look. (#994)
- [x] CO-20.2 Under a table's indexes in the Tables list, a Checks section (hidden when the table has none, like the index section, IX-03) lists the table's checks with a name (empty means none) and an expression; Add check opens a draft row, Delete removes a check; each change is one undo step. The design preview gets this section first for the owner's look. (#994)
- [x] CO-20.3 The canvas marks a column that has a check with a check badge whose tooltip lists its expressions; table checks are shown in the Tables list only, like indexes. (#994)
- [x] CO-20.4 SQL export writes a column check inline after the column (`CHECK (price > 0)`) and a table check inside `CREATE TABLE` (`CONSTRAINT positive_total CHECK (total >= 0)`), a named one with `CONSTRAINT <name>`, for MySQL, MariaDB, PostgreSQL, SQL Server and SQLite; the CI `sql` job runs a fixture with both kinds on every one of these databases, and an `INSERT` that breaks a check is refused there (MySQL enforces checks from 8.0.16). (#994)
- [x] CO-20.5 SQL import reads inline column checks, `CONSTRAINT ... CHECK` table checks and `ALTER TABLE ... ADD CONSTRAINT ... CHECK`, keeping each name and the expression text, in a fixture per dialect; a check written on a column stays a column check. (#994)
- [x] CO-20.6 Renaming a column rewrites its name in the table's check expressions (whole identifiers only, never inside quoted strings) in the same undo step; deleting a column deletes its column checks, and a table check that still names it is listed in the Issues panel. (#994)
- [x] CO-20.7 An empty check expression, or two checks of one table with the same name, is listed in the Issues panel as an error. (#994)

Code mode reads and writes checks as DBML `check:` and `checks { }` (`05-code-mode.md`); its criteria are in `04-code-mode.md`.

## CO-21 Column templates

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] CO-21.1 A Templates menu beside Add column adds an id primary key (`uuid` with `gen_random_uuid()` on PostgreSQL, unsigned auto-increment `int` on MySQL), timestamps (`created_at` and `updated_at` defaulting to now) or a nullable `deleted_at`, in the dialect's types; columns the table has already are skipped with a message; one undo step. (#431)

## Databases and types

## DB-01 Diagram dialect

Phase 1 (MySQL and PostgreSQL).

- [x] DB-01.1 A new diagram asks for its dialect, MySQL by default; the dialect is stored in the document and shown in the status bar. (#355)

## DB-02 MariaDB listed as supported

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#4-databases-and-data-types). This feature lists MariaDB and finds it; DB-11 gives it its own types and SQL.

- [x] DB-02.1 The new diagram's dialect choice (DB-01.1) and the status bar's dialect menu (DB-14.1) list MariaDB; a MariaDB diagram stores `"dialect": "mariadb"` and the status bar shows MariaDB. (#864)
- [x] DB-02.2 Opening `/app/?driver=mariadb` starts a new MariaDB diagram. (#864)
- [x] DB-02.3 SQL from `mariadb-dump` (a fixture: its `-- MariaDB dump` header, `/*M!` version comments or a `-MariaDB` server version) is detected as MariaDB; other MySQL style SQL is still detected as MySQL (DB-08.1). (#864)
- [x] DB-02.4 Changing a MySQL diagram to MariaDB and back keeps every column's type and attributes and lists nothing in the Issues panel. (#864)

## DB-03 Hosted database variants

Phase 1.

- [x] DB-03.1 SQL dumps from Supabase, Neon and RDS (PostgreSQL) and PlanetScale and RDS (MySQL) import with the matching dialect (fixtures in the test suite). (#556)

## DB-04 Dialect drives types and parsing

Phase 1.

- [x] DB-04.1 The type picker, attributes and import parser all follow the diagram dialect; switching the fixture dialect changes all three. (#540)

## DB-05 Dialect from the URL or the SQL

Phase 1.

- [x] DB-05.1 Opening `/app/?driver=pgsql` starts a new PostgreSQL diagram and `driver=mysql` a MySQL one; an unknown value falls back to MySQL with a notice. (With `#ddl=` links in Phase 2, PG-04, the same parameter sets the import dialect.) (#540)
- [x] DB-05.2 When SQL is imported or opened without a chosen dialect, the dialect is detected from the SQL (DB-08) and defaults to MySQL. (#540)

## DB-06 Type catalog

Phase 1.

- [x] DB-06.1 The core holds a type catalog per dialect: name, aliases, params with defaults, family and supported attributes. (#540)
- [x] DB-06.2 The catalog covers every type PostgreSQL and MySQL document as built in (tested against a list per dialect). (#540)

## DB-07 Explicit types

Phase 1.

- [x] DB-07.1 `geometry` and `geography` (PostgreSQL), `SET`, `YEAR` and `DATE` (MySQL) and PostgreSQL arrays work in the picker, import and export. (#540)

## DB-08 Dialect detection hints

Phase 1.

- [x] DB-08.1 SQL using `SERIAL`, `JSONB` or `::` casts is detected as PostgreSQL; backtick-quoted names, `AUTO_INCREMENT` or `ENGINE=` as MySQL. (#540)

## DB-09 Schemas

Phase 2, static and server mode, PostgreSQL and SQL Server diagrams. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions). The file format has schemas since format version 1 (`schema.schemas`, `schema_id` on tables and enums, `06-data-model.md`); a table with `schema_id: null` is in the dialect's default schema, `public` or `dbo`.

- [x] DB-09.1 The selected table's settings (`11-ui-architecture.md`, Inspector) have a Schema field listing the default schema and the diagram's schemas, with New schema to add one; picking one sets the table's `schema_id` as one undo step. The design preview gets this field first for the owner's look. (#994)
- [x] DB-09.2 Schemas can be renamed and deleted from the same field; deleting a schema that has tables asks first and moves them to the default schema, one undo step; two schemas of one diagram never share a name (refused with a message). (#994)
- [x] DB-09.3 A table outside the default schema shows its schema as a prefix on the canvas header and in the Tables list (`core.users`); a table in the default schema shows no prefix; the Tables list search matches `core.` and `core.users`. (#994)
- [x] DB-09.4 Two tables with the same name in different schemas are allowed; the same name twice in one schema is still a duplicate name error in the Issues panel. (#994)
- [x] DB-09.5 SQL import keeps schema qualified names (`CREATE TABLE core.users`, `[sales].[orders]`) and `CREATE SCHEMA` statements, creating each schema once; `public.users` (PostgreSQL) and `dbo.users` (SQL Server) land in the default schema; a foreign key to `core.users` links to that table, not to a `users` table in another schema. (#994)
- [x] DB-09.6 SQL export writes `CREATE SCHEMA` for every schema before its tables and qualifies every table, foreign key reference, index and PostgreSQL named enum outside the default schema; the CI `sql` job runs a fixture with two schemas and a table name used in both on PostgreSQL and SQL Server. (#994)
- [x] DB-09.7 Changing the dialect to MySQL, MariaDB or SQLite keeps each table's schema in the file but hides the Schema field and the prefix; their export writes names without a schema, and each table outside the default schema is listed in the Issues panel, with two tables of the same name listed as a duplicate name error; changing back to PostgreSQL or SQL Server shows the schemas again. (#994)

## DB-10 SQLite

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions). The file format has the `sqlite` dialect since format version 1, so no format change is needed.

- [x] DB-10.1 The new diagram's dialect choice and the status bar's dialect menu list SQLite; a SQLite diagram stores `"dialect": "sqlite"`, and opening `/app/?driver=sqlite` starts one. (#873)
- [x] DB-10.2 The SQLite type catalog lists one type per storage class (`integer`, `real`, `text`, `blob`, `numeric`) and the common names SQLite accepts (`int`, `bigint`, `varchar(n)`, `boolean`, `date`, `datetime`, `decimal(p,s)`, `double`, `float`), each with its type affinity in the picker's description. (#873)
- [x] DB-10.3 Any other type name is kept as typed and gets the affinity SQLite's rules give it (a name containing `INT` is integer; `CHAR`, `CLOB` or `TEXT` is text; `BLOB` or no type is blob; `REAL`, `FLOA` or `DOUB` is real; anything else numeric), shown in its tooltip, and is not flagged as an unknown type. (#873)
- [x] DB-10.4 Auto increment is offered only on a single-column `integer` primary key and exports `INTEGER PRIMARY KEY AUTOINCREMENT`; without it such a column exports `INTEGER PRIMARY KEY` (the rowid alias); importing either keeps the flag as it was. (#873)
- [x] DB-10.5 SQLite export writes primary keys, unique keys, foreign keys with their actions and checks inside `CREATE TABLE`, never `ALTER TABLE ... ADD CONSTRAINT` (SQLite has none), indexes as `CREATE INDEX`, and comments as `--` lines; the CI `sql` job runs the export of a fixture holding every object kind in `sqlite3` with `PRAGMA foreign_keys = ON`, and a row breaking a foreign key is refused there. (#873)
- [x] DB-10.6 SQLite import reads the `.schema` output of the `sqlite3` shell (a fixture): `CREATE TABLE IF NOT EXISTS`, names quoted with `"`, `[]` or backticks, inline and table foreign keys and `CREATE INDEX`; `sqlite_sequence` and other `sqlite_` tables are skipped, and `WITHOUT ROWID` and `STRICT` are read without an error and listed as not kept (IM-04.1). (#873)
- [x] DB-10.7 SQL using `AUTOINCREMENT` (one word), `WITHOUT ROWID`, a `STRICT` table or `sqlite_sequence` is detected as SQLite. (#873)
- [x] DB-10.8 Changing the dialect to SQLite (DB-14) keeps type names SQLite reads by affinity (`varchar(255)`, `decimal(8,2)`, `datetime`), maps the rest through their family (`jsonb` and `uuid` to `text`), turns an enum column into `text` with a check `IN (...)` of its values, drops unsigned, and lists every column changed that way in the Issues panel. (#873)

## DB-11 MariaDB as its own dialect

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions). DB-02 lists and detects MariaDB.

- [x] DB-11.1 MariaDB has its own type catalog: the MySQL types MariaDB has plus its own, `uuid`, `inet4` and `inet6`, and it covers every type MariaDB documents as built in (tested against a list, as DB-06.2). (#864)
- [x] DB-11.2 MariaDB has its own SQL writer: its own types export as written (`uuid`, `inet6`), a default of `uuid()` exports unquoted, and the CI `sql` job runs the export of a fixture on the current MariaDB long-term release (12.3). (#864)
- [x] DB-11.3 MariaDB import reads a `mariadb-dump` fixture with `uuid` and `inet6` columns, `/*M!` version comments and `DEFAULT uuid()` without errors, keeping those types and the default. (#864)
- [x] DB-11.4 Changing the dialect (DB-14) from MariaDB to MySQL maps `uuid` to `char(36)`, `inet4` to `varchar(15)` and `inet6` to `varchar(39)`, each listed in the Issues panel; to PostgreSQL `uuid` stays `uuid` and `inet4` and `inet6` become `inet`; from MySQL to MariaDB nothing changes (DB-02.4). (#864)

## DB-14 Change the diagram's dialect

Phase 1 (moved from Phase 2, owner, 2026-12-02, from the design preview).

- [x] DB-14.1 The dialect badge in the status bar is a menu (PostgreSQL, MySQL, and MariaDB in the real editor, DB-02.1); switching the diagram's dialect maps every column type to the other dialect's nearest type (unknown types kept) and known default functions (`now()`, `CURRENT_TIMESTAMP`); MySQL to PostgreSQL turns each column's enum values into a named enum of its own, PostgreSQL to MySQL copies a named enum's values into each column using it; one undo step. (#431)
- [x] DB-14.2 After a switch, every column whose type had no exact match in the other dialect is listed in the Issues panel with its old and new type, and the core's `dialect.change` does the conversion (with a conformance check). (#431)

## DB-15 SQL Server as a diagram dialect

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions). DB-01 brought MySQL and PostgreSQL in Phase 1; SQL Server is this feature, Azure SQL its hosted variant (DB-03), identity columns CO-07 and schemas DB-09.

- [x] DB-15.1 The new diagram's dialect choice and the status bar's dialect menu list SQL Server; a SQL Server diagram stores `"dialect": "sqlserver"` and the status bar shows SQL Server; opening `/app/?driver=sqlsrv` starts one. (#913)
- [x] DB-15.2 The SQL Server type catalog covers every type SQL Server documents as built in (tested against a list, as DB-06.2), among them `bit`, `nvarchar`, `datetime2`, `datetimeoffset`, `uniqueidentifier`, `rowversion`, `xml`, `geometry` and `geography`; `max` is taken as a length (`nvarchar(max)`, `varbinary(max)`) and stored as the param `"max"`. (#913)
- [x] DB-15.3 SQL Server default functions (`getdate()`, `sysdatetime()`, `newid()`, `newsequentialid()`, `CURRENT_TIMESTAMP`) are kept as functions (CO-05.1); the column templates (CO-21) give an `int` identity primary key and `datetime2` timestamps defaulting to `sysdatetime()`. (#913)
- [x] DB-15.4 SQL Server import reads a script fixture as SQL Server Management Studio's Generate Scripts and `sqlcmd` write it: bracket quoted names, `GO` lines, `SET` and `USE` statements skipped, `CONSTRAINT [PK_users] PRIMARY KEY CLUSTERED`, `ALTER TABLE ... WITH CHECK ADD CONSTRAINT ... FOREIGN KEY`, `ALTER TABLE ... ADD DEFAULT ... FOR [column]`, `CREATE NONCLUSTERED INDEX`, and `sp_addextendedproperty` `MS_Description` values as table and column comments. (#913)
- [x] DB-15.5 An Azure SQL script fixture imports as SQL Server (the hosted variant DB-03 lists). (#913)
- [x] DB-15.6 SQL using `NVARCHAR`, `IDENTITY(`, bracket quoted names or `GO` lines is detected as SQL Server. (#913)
- [x] DB-15.7 SQL Server export writes bracket quoted names, primary and unique keys, foreign keys with their actions (`RESTRICT` written as `NO ACTION`), indexes, defaults and comments as `sp_addextendedproperty`; the CI `sql` job runs the export of a fixture holding every object kind on a SQL Server 2022 container (verify the image). (#913, run on a server in #982)
- [x] DB-15.8 Two cascading foreign key paths that reach one table, which SQL Server refuses, are listed in the Issues panel as an error on a SQL Server diagram. (#913)
- [x] DB-15.9 Changing the dialect (DB-14) to and from SQL Server maps types through their family (`boolean` and `bit`, `uuid` and `uniqueidentifier`, `text` and `nvarchar(max)`, `timestamp` and `datetime2`, `json` and `jsonb` to `nvarchar(max)`) and default functions (`now()` and `sysdatetime()`), turns enum columns into `nvarchar` with a check `IN (...)` of their values, and lists every column that did not map exactly in the Issues panel (DB-14.2). (#913)

Later: the type catalog over the REST API, `GET /data-types?driver=sqlsrv` (Phase 4, AP-08).

## Indexes

## IX-01 Single-column index from the key type

Phase 1.

- [x] IX-01.1 Setting a column's key type to Primary, Unique or Index shows a key, unique or index icon on the row and updates the document as in CO-02.3. (#380)

## IX-02 Composite index

Phase 1.

- [x] IX-02.1 Add index (Ctrl/Cmd+') opens an index row where 2 or more columns and a type (Primary, Unique, Index) can be picked. (#380)
- [x] IX-02.2 A second primary key definition in the same table is refused with a clear message. (#380)

## IX-03 Index section

Phase 1.

- [x] IX-03.1 Composite indexes show in their own section under the columns, hidden when there are none, and can be reordered by drag. (#380)

## IX-04 Add index to the right table

Phase 1.

- [x] IX-04.1 Ctrl/Cmd+' adds an index to the selected table, or to the most recently edited table when none is selected. (#380)

## IX-05 Long index names

Phase 1.

- [x] IX-05.1 Generated index names longer than the dialect allows (64 in MySQL, 63 in PostgreSQL) are shortened with a stable hash suffix on export. (#380)

## Relationships

## RL-01 Draw a relationship

Phase 1.

- [x] RL-01.1 Dragging from a column's connection point to a column of another table, or another column of the same table (a self-reference such as `parent_id`), creates a relationship between exactly those columns. (#380)
- [x] RL-01.2 Dropping on empty canvas or on the same column creates nothing. (#380)
- [x] RL-01.3 In the Tables list, a column the core reports as looking like a foreign key (EX-12.4) shows the design preview's "Link to `<table>.<column>`?" suggestion under it; a click creates that relationship as one undoable change, and the suggestion goes away (added 2026-12-12, #615). (#630)

## RL-02 Relationship kinds

Phase 1.

- [x] RL-02.1 A relationship can be one-to-one, one-to-many or many-to-one; one-to-many is stored as many-to-one with the ends swapped (data model canonical direction). (#380)

## RL-03 Relationship popup

Phase 1.

- [x] RL-03.1 Clicking a relationship opens a popup to change its kind, optional sides, on delete and on update, swap ends and delete it. (#380)
- [x] RL-03.2 The popup is placed so it does not cover the two tables when there is room. (#380)

## RL-04 Selected relationship

Phase 1.

- [x] RL-04.1 A selected relationship shows its direction (animated, or static with reduced motion) and highlights its source and target columns. (#380)
- [x] RL-04.2 The arrow between the two ends in the relationship popup points the way the selected line's dashes flow (foreign key to referenced column by default); clicking it reverses the flow and the arrow as one undo step, saved with the diagram. (#404)
- [x] RL-04.3 Hovering a line highlights it and its two columns and shows a tooltip by the pointer naming both ends and the kind (`orders.user_id → users.id (N:1)`). (#429)

## RL-05 Delete from the context menu

Phase 1.

- [x] RL-05.1 Right-clicking a relationship offers Delete, which removes it as one undo step. (#380)

## RL-06 Foreign keys import as relationships

Phase 1.

- [x] RL-06.1 Imported foreign keys become relationships; the kind is many-to-one, or one-to-one when the foreign key columns are unique or the primary key. (#380)

## RL-07 On delete and on update

Phase 1.

- [x] RL-07.1 On delete and on update can be set to cascade, restrict, set null, set default or no action, and are saved. (#380)
- [x] RL-07.2 SQL export writes `ON DELETE` and `ON UPDATE`, and import reads them. (#380)

## RL-08 Several relationships on one column

Phase 1.

- [x] RL-08.1 Several relationships on one column meet at the middle of its row, as the design preview draws them (owner, 2026-12-02; until then their ends fanned out), and each line keeps a part of its own that a click selects. (#402)
- [x] RL-08.2 The open table's header in the Tables list shows its link count, and Show link details shows under each column the links it is an end of (direction, the other end, the kind, optional, on delete and on update), as the design preview; a click opens the relationship, and the choice is remembered (added 2026-12-11, CV-19 Q1). (#614)

## RL-09 Automatic routing

Phase 1.

- [x] RL-09.1 Lines route at right angles with rounded corners and update live while tables move; no route points are stored, only the optional bend point of RL-09.2. (#380)
- [x] RL-09.2 Dragging a line (or its grip) moves its bend point in any direction (snapped to the grid, one undo step): the line reroutes at right angles through the point, leaving each table from the side facing it, and the point is saved as `layout.relationships[id].bend`; double-clicking the line resets it to the automatic route. (#380)

## RL-10 Line notation

Phase 1.

- [x] RL-10.1 A diagram setting switches relationship ends between labels (`1`, `0..1`, `0..*`, `1..*`) and crow's foot markers. (#380)
- [x] RL-10.2 Optional sides (`from_optional`, `to_optional`) show as `0..` labels or the matching crow's foot circle. (#380)
- [x] RL-10.3 The canvas `...` menu labels lines with nothing, their kind (`1:1`, `N:1`) or their constraint name (the dialect's default naming when the relationship has none). (#429)

## RL-12 Shape a line by hand

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] RL-12.1 A selected line shows a handle on each segment and each corner, the same size on screen at every zoom; segments shorter than about 36 px on screen have none. (#429)
- [x] RL-12.2 Dragging a segment's handle slides that segment sideways and dragging a corner moves both of its segments, keeping right angles; runs that line up merge when the drag ends; one undo step per drag. (#429)
- [x] RL-12.3 Dragging the segment that leaves a column row, or its corner, adds a step just past the table instead of moving the line off the row. (#429)
- [x] RL-12.4 A hand-shaped line follows its tables when they move: the segments on the column rows move with the rows, the others stay; the shape is saved with the layout. (#429)
- [x] RL-12.5 A hand-shaped line offers Tidy line in its context menu, and in its popup when it has more than 2 corners (as in the design preview, 2026-12-04), which redraws it with the fewest corners that cross no table, near where it was, as one undo step. (#429)
- [x] RL-12.6 Reset line (popup, context menu or double-clicking the line) puts a hand-shaped line back on its automatic route. (#429)

## RL-13 Line colors

Phase 1 (owner, 2026-12-18).

- [x] RL-13.1 The relationship popup's expanded options offer a Line color choice, Default and the 12 table colors, as the design preview; choosing one recolors the line at once as one undo step and is saved with the diagram as `relationship.color` (the palette's hex, as tables store theirs); Default clears it. (#840)
- [x] RL-13.2 A colored line draws its line, its ends (labels or crow's foot markers) and its label in its color's theme token, in light and dark themes, also when hovered or selected (it keeps the wider stroke and the moving dashes), on both canvases; a line with no color looks as before, and a color from elsewhere (an imported file) is drawn as it is. (#840)
- [x] RL-13.3 Image export (PNG and SVG, Online docs and Print) draws each line, its ends and its label in its color. (#840)

## Groups

## GR-01 Create a group

Phase 1.

- [x] GR-01.1 A group's area always wraps its tables, as the design preview draws it: its tables' box with padding and a header strip, following a table while it is dragged (also out of the area, which never changes the group); a group with no tables is not drawn (reworded, owner 2026-12-02: the canvas follows the design preview; it drew out an area that took in the tables and notes inside). (#421)
- [x] GR-01.2 With tables selected, Create group wraps them in a new group sized to fit. (#421)

## GR-02 Add and remove members

Phase 1.

- [x] GR-02.1 A table's menu (Move to group, New group), its Inspector Group field and the several-tables Group field (SE-06.2) move tables into a group or out of any group, each as one undo step; dragging a table never changes its group (reworded, owner 2026-12-02: the canvas follows the design preview; dragging in and out changed membership). (#426)

## GR-03 Move and collapse

Phase 1.

- [x] GR-03.1 Moving a group moves all its members as one undo step. (#421)
- [x] GR-03.2 A group's folder in the Tables list closes and opens, hiding and showing its tables there (not saved); groups are not collapsed on the canvas (reworded, owner 2026-12-02: the canvas follows the design preview; a collapsed group hid its tables on the canvas). (#426)

## GR-04 Membership rules

Phase 1.

- [x] GR-04.1 A group is never resized by hand (its area wraps its tables, GR-01.1); a table belongs to at most one group; groups cannot be nested; notes never join a group (reworded, owner 2026-12-02: the canvas follows the design preview). (#426)

## GR-05 Group actions

Phase 1.

- [x] GR-05.1 Deleting a group (its toolbar, menu or Inspector; Delete and Backspace on its focused header do nothing, as in the preview, owner 2026-12-03) keeps its tables, ungrouped, as one undo step; Copy its tables (its menu, Ctrl/Cmd+C) copies them; a group color can be set (reworded, owner 2026-12-02: the canvas follows the design preview; it had Delete all and Duplicate). (#426)
- [x] GR-05.2 A group can be renamed by double-clicking its header, from its context menu (Rename) or in its inspector, and its color can be chosen from the group palette in its context menu (Color) or inspector; each change is one undo step. (#421)

## GR-06 Groups are visual only

Phase 1.

- [x] GR-06.1 Groups never appear in SQL export. (#421)

## GR-07 Create group shortcut

Phase 1.

- [x] GR-07.1 Ctrl/Cmd+G creates a group from the selected tables, selected (reworded, owner 2026-12-02: the canvas follows the design preview; it took notes too). (#421)

## GR-08 Group comment and collapsed state

Phase 1.

- ~~GR-08.1 A group comment can be edited and is saved; the collapsed state is saved in the layout.~~ Dropped (owner, 2026-12-02): the design preview's groups have no comment and are not collapsed on the canvas; the core keeps `comment` and `layout.groups[id].collapsed` for later.

## GR-09 Group toolbar and settings

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] GR-09.1 Selecting a group shows a palette toggle above the right end of its header, the same size on screen at every zoom; it opens a toolbar beside it with the 12 table colors (the current one marked), Rename and Delete, and closes it again. (#426)
- [x] GR-09.2 Choosing a color in the toolbar or the inspector recolors the group's border, tint, header and icon at once, as one undo step; Rename in the toolbar, double-clicking the header or F2 opens the header's name field with the name selected (Enter saves, Escape cancels, an empty name keeps the old one). (#421)
- [x] GR-09.3 Selecting a group with the left panel open shows its settings in the inspector: name, the 12 colors, its tables (clicking one selects and locates it) and Delete group, which keeps the tables. (#421)
- [x] GR-09.4 A new group takes the next of the 12 colors after the last group's, skipping colors other groups use while one is free, so two new groups never look the same. (#421)

## GR-10 Group order in the Tables list

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] GR-10.1 Dragging a group's grip in the Tables list, or Alt+Up/Down on its header, reorders the groups as one undo step; a line shows where it lands and Escape cancels; search turns dragging off. (#421)

## Sticky notes

## SN-01 Add a note

Phase 1.

- [x] SN-01.1 `N` and Note in the toolbar add a note in the middle of the view, and the canvas menu's Add a note here where it was opened, selected and open for writing, as the design preview does; notes never join a group (reworded, owner 2026-12-02: the canvas follows the design preview; it was placed with a click, inside a group as a member). (#426)

## SN-02 Note colors

Phase 1.

- [x] SN-02.1 Notes offer 8 colors, warm yellow by default, readable in both themes. (#426)

## SN-03 Note font sizes

Phase 1.

- [x] SN-03.1 Font size S, M, L or XL (16, 18, 20, 22 px) can be picked and is saved. (#426)

## SN-04 Resize notes

Phase 1.

- [x] SN-04.1 Notes resize from their edges and corners; the size is saved. (#421)

## SN-05 Notes are visual only

Phase 1.

- [x] SN-05.1 Notes appear in image and SVG exports and never in SQL export. (#572)

## Selection, clipboard and history

## SE-01 Multi-select

Phase 1.

- [x] SE-01.1 Shift-click adds a table to the selection or takes it out; Shift-click on a group's header or a note selects it alone, as the design preview does (reworded, owner 2026-12-02: the canvas follows the design preview; it added any object). (#421)
- [x] SE-01.2 Shift-drag on empty canvas draws a lasso; objects it will select are highlighted while dragging. (#404)
- [x] SE-01.3 A plain drag on empty canvas pans; only Shift+drag draws the lasso; a right-click starts neither. (#404)
- [x] SE-01.4 Dragging one of several selected tables moves them all as one undo step; clicking one without moving selects only it. (#404)

## SE-02 Select all

Phase 1.

- [x] SE-02.1 Ctrl/Cmd+A on the canvas selects every table, as the design preview does (owner, 2026-12-02: it said every table, group and note). (#404)

## SE-03 Cut, copy, paste, duplicate

Phase 1.

- [x] SE-03.1 Ctrl/Cmd+C copies the selection; Ctrl/Cmd+V pastes it with new ids and unique names (`users_copy`, `users_copy_2`), 24 units further with each paste, into its group if that still exists, and selects the copies; Ctrl/Cmd+X cuts. (#421)
- [x] SE-03.2 Relationships between copied tables are copied; relationships to tables outside the selection are not. (#404)
- [x] SE-03.3 The clipboard holds DBML text, so pasting into a text editor gives DBML; pasting our own copy back into the app restores it exactly in every supported browser (through our custom clipboard format, or the stored-copy fallback where custom formats are missing). (#404)
- [x] SE-03.4 Ctrl/Cmd+D duplicates the selection in place, offset slightly. (#404)

## SE-04 Undo and redo

Phase 1.

- [x] SE-04.1 Every change (move, edit, add, delete, import, paste) can be undone with Ctrl/Cmd+Z and redone with Ctrl/Cmd+Shift+Z. (#577)
- [x] SE-04.2 An edit in a text field is one undo step when it commits (Enter or leaving the field); a drag is one undo step; a run of arrow-key nudges is one undo step. (#421)
- [x] SE-04.3 The Edit menu shows the next undo and redo by name, in the design preview's wording ("Undo Column email added to users", owner 2026-12-02). (#404)
- [x] SE-04.4 Undo and redo show a message naming what changed ("Undone: Table users moved") with the opposite action as its button. The message stands above the canvas controls, so it never covers their Undo and Redo (owner 2026-12-24). (#404)

## SE-05 Context menus

Phase 1.

- [x] SE-05.1 Right-clicking a table, a group or a note offers the design preview's items for it (owner, 2026-12-02: it named Cut, Add column and Add index, which the preview's menus do not have): a table Rename, Color, Move to group, Collapse, Lock, Focus, Show in the Tables list, Zoom to it, Copy, Duplicate and Delete; a group Rename, Color, Zoom to it, Copy its tables, Lock its tables and Delete group; a note Color, Write in it, Duplicate and Delete note. (#429)
- [x] SE-05.2 Right-clicking empty canvas offers the design preview's items: Add a table here, Add a note here, Paste (disabled until something is copied), Select every table and Fit to view (owner, 2026-12-02: it named Deselect all and Create group). (#404)
- [x] SE-05.3 Every context menu item runs the same command as its shortcut and menu item. (#404)
- [x] SE-05.4 Context menus also open on several selected tables (group them, Arrange, collapse, zoom, copy, duplicate, delete) and on a line (Tidy line, Reset line, reverse the flow, zoom, delete), and a table's menu adds color, move to group, collapse, lock, Show in the Tables list and zoom; each item shows its shortcut, the menu works by keyboard, and a right-click on one of several selected tables keeps them selected. (#429)

## SE-06 Bulk inspector

Phase 1.

- [x] SE-06.1 With several tables selected, the inspector is the design preview's: the count, Arrange, a Group field, the list of the tables and Delete N tables (owner, 2026-12-02: no bulk color or Locate button, which the preview does not have). (#404)
- [x] SE-06.2 With several tables selected, the inspector shows "N tables selected", their list (each locates its table), a Group field that moves them all into a group or out of any group (one undo step), Arrange (SE-10) and Delete N tables. (#421)

## SE-07 Bulk color

Phase 1.

- ~~SE-07.1 A color picked in the bulk inspector applies to every selected table as one undo step; a group's own color (GR-05) never recolors its members.~~ Dropped (owner, 2026-12-02): the design preview's several-tables inspector has no color, and the canvas follows the preview.

## SE-08 Locate selection

Phase 1.

- ~~SE-08.1 Locate in the bulk inspector scrolls and zooms the canvas to fit the selection.~~ Dropped (owner, 2026-12-02): the design preview's several-tables inspector has no Locate button; each table in its list locates that table (SE-06.2), and Shift+2 zooms to the selection (SE-08.2).
- [x] SE-08.2 Shift+2, the canvas `...` menu and the context menus zoom to the selected tables, group, note or line, like Fit to view. (#421)

## SE-09 Escape and delete keys

Phase 1.

- [x] SE-09.1 Escape clears the selection; Delete and Backspace delete it (outside text fields). (#421)

## SE-10 Arrange

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] SE-10.1 With several tables selected, Arrange (inspector and context menu) aligns their left edges, centers, right edges, tops, middles or bottoms, or spaces three or more evenly across or down, as one undo step; locked tables stay. (#577)

## SE-11 Nudge with arrow keys

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] SE-11.1 Arrow keys move the selected tables, note or group one grid step (Shift: four); presses less than 0.8 s apart on the same objects are one undo step. (#421)

## Panels and navigation

## NV-01 Left panel

Phase 1.

- [x] NV-01.1 The left panel has Tables and Inspector tabs, can be resized, and toggles with Ctrl/Cmd+Shift+\; its width and state are remembered. (#571)

## NV-02 Locate from the tables panel

Phase 1.

- [x] NV-02.1 Clicking a table in the tables panel selects and locates it on the canvas (CV-08). (#421)
- [x] NV-02.2 A group's target button in the Tables list (on hover and focus) selects the group and centers its region on the canvas. (#421)
- [x] NV-02.3 Double-clicking a table on the canvas opens it in the Tables list, expanding its group if it is collapsed and scrolling to it; other groups keep their state. (#421)
- [x] NV-02.4 Double-clicking a column on the canvas opens its table in the Tables list with the column's name field focused and its text selected, as the design preview does (added, owner 2026-12-02: follow the preview for double-click). (#404)

## NV-03 Command palette

Phase 1 (moved from Phase 2, owner, 2026-12-02, from the design preview).

- [x] NV-03.1 Ctrl/Cmd+K opens a command palette with one search over actions (every available menu command and the canvas actions), tables and columns (columns while searching); Up, Down and Enter run the action or go to the table or column (opened in the Tables list and located on the canvas), Escape closes. (#445)

## NV-04 Right panel

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#10-panels-and-navigation), layout: [11-ui-architecture.md](../11-ui-architecture.md). Phase 1 ships the right panel with Issues only (EX-12); Phase 2 adds History (VH-02). The design preview gets the tabs first for the owner's look.

- [x] NV-04.1 The right panel has two tabs, Issues and History, one shown at a time; the top bar's toggle and View > Right panel (named "Toggle the right panel", in place of "Toggle the issues panel") open it at the last tab used, and its open state and tab are remembered in browser storage as the left panel's are (NV-01.1) (Playwright on both builds, with a reload). (#950)
- [x] NV-04.2 File > Version history and the command palette's Version history open the panel at History; the status bar's issue count and a table's warning badge (CV-23.1) open it at Issues. (#950)
- [x] NV-04.3 Below 1024 px wide the panel starts closed and opens over the canvas, as the Issues panel does today, and F6 reaches it among the regions (TH-04.5) on either tab (Playwright at 800 px). (#950)

Later: Discussions (Phase 3, DS-01). Later: Proposals (Phase 4, PR-01). Later: AI chat (Phase 4, AI-01).

## NV-05 Menu bar

Phase 1.

- [x] NV-05.1 The menu bar has File (New, Open, Import, Export, Save, Save to file, Make a copy, Diagram settings), Edit (undo, redo, clipboard, select all, group, search, delete), View (zoom, fit, snap, fullscreen, panels, theme) and Help (shortcuts, docs, about). (#571)
- [x] NV-05.2 Every menu item shows its shortcut and is disabled when not available. (#571)

## NV-06 Click tooltips

Phase 1.

- [x] NV-06.1 Info icons open their tooltip on click and keyboard activation, not only on hover. (#572)

## NV-07 Search

Phase 1.

- [x] NV-07.1 Ctrl/Cmd+F opens the Tables list and focuses its search over table and column names (a name holding the typed text, ignoring case, as in NV-07.2); choosing a table in the results locates it. (Reworded 2026-12-11 to the design preview, which does not match fuzzily.) (#570)
- [x] NV-07.2 Typing in the Tables list search also dims the tables on the canvas that do not match by name or column, and highlights the matching columns; clearing it restores them. As in the design preview, a table or column matches when its name holds the typed text, ignoring case (letters only in order do not match). (#426)

## NV-08 Switch between diagrams

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#10-panels-and-navigation), decision: [D23](../04-decisions.md#d23-version-history). The design preview gets the submenu first for the owner's look.

- [ ] NV-08.1 File > Switch diagram lists up to 10 other diagrams, newest edited first, with their name and dialect (browser storage in static mode and on `/draw`, the user's diagrams from SV-06.6 in server mode), and All diagrams, which goes to the diagram list; choosing one opens it in the same tab at `/d/<id>`, and the browser's Back returns to the diagram before (Playwright on both builds).
- [ ] NV-08.2 The command palette (NV-03) also lists diagrams whose name holds the typed text, ignoring case as NV-07.2, in a Diagrams group, and Enter opens the chosen one as NV-08.1 does.
- [ ] NV-08.3 Switching with unsaved changes does what leaving the editor does: static mode asks Save, Don't save or Cancel (PG-08.7); server mode saves first with autosave on and asks with it off (DM-03.6); Cancel stays on the diagram.
- [ ] NV-08.4 Switching to a diagram open in another tab opens it read-only with PG-08.6's banner, as opening it from the list does (Playwright, two pages on the static build).

Later: help docs search in the command palette, over the user docs written for the first stable release (Phase 4b, NV-08).

## NV-09 Shortcut scopes

Phase 1.

- [x] NV-09.1 Canvas shortcuts (`T`, `N`, Delete, Ctrl/Cmd+A and others) do nothing while focus is in a text input, the inspector fields or a dialog. (#404)
- [x] NV-09.2 Every shortcut works on the US, UK, German and French keyboard layouts, including Alt/Option shortcuts on macOS and character shortcuts such as `/`, `\`, `=` and `-`. (#585)

## NV-11 Keyboard shortcuts sheet

Phase 1 (owner, 2026-12-02, from the design preview).

- [x] NV-11.1 Help > Keyboard shortcuts and Ctrl/Cmd+/ open a sheet listing every shortcut by area, the design preview's list exactly (owner, 2026-12-02: it said the list matches the shortcuts the editor has; the preview's list leaves out a few, such as Ctrl/Cmd+O and F11). (#404)
