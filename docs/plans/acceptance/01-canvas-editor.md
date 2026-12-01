# Acceptance: Canvas editor (CV, TB, CO, DB, IX, RL, GR, SN, SE, NV)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), UI:
[11-ui-architecture.md](../11-ui-architecture.md), data:
[06-data-model.md](../06-data-model.md). Rules for IDs, ticking and tests:
[README.md](README.md).

Phase 1 dialects are MySQL and PostgreSQL; SQL Server, MariaDB and SQLite
criteria are added in Phase 2.

CHECK constraints (CO-20) and sample data records get their editing UI in
Phase 2, but the core keeps them from Phase 1: they import, duplicate,
delete, undo and export with their table, so criteria here mention them.

## Canvas

## CV-01 Infinite canvas with pan and zoom

Phase 1.

- [x] CV-01.1 Dragging empty canvas with the pan tool, or with the mouse while holding Space, moves the view; there is no edge to the canvas. (#364)
- [x] CV-01.2 Mouse wheel and trackpad pinch zoom around the pointer, between 10% and 200%. (#364)
- [x] CV-01.3 Two-finger trackpad scroll pans the view instead of zooming. (#364)

## CV-02 Grid background

Phase 1.

- [x] CV-02.1 The canvas shows a dot grid that scales with zoom and follows the theme colors. (#364)
- [ ] CV-02.2 Image export in the print style has no grid (with EX-07).
- [ ] CV-02.3 The grid style is a per-user choice between dots and lines (the blueprint grid of the design preview), from View > Grid and the canvas `...` menu; the choice is remembered, and both styles scale with zoom and follow the theme (owner request 2026-12-01).

## CV-03 Viewport culling

Phase 1.

- [x] CV-03.1 With 500 tables loaded, only tables intersecting the view (plus a margin) exist in the DOM. (#364)
- [x] CV-03.2 Panning brings tables into view without visible pop-in at normal pan speed. (#364)
- [x] CV-03.3 A relationship between a table in view and a table outside it stays drawn, at every level of detail. (#364)

## CV-04 Minimap

Phase 1 (moved from Phase 2, owner 2026-12-01).

- [ ] CV-04.1 A minimap docked above the bottom-right canvas controls shows the whole diagram (every table, group and note in its color, from the light index) and the current view as a rectangle; Alt/Option+M or the canvas `...` menu shows or hides it, and the choice is remembered.
- [ ] CV-04.2 Clicking or dragging in the minimap moves the view there; with 2,000 tables it stays within the PF-01.4 budgets.
- [ ] CV-04.3 The minimap follows the app's theme and has an accessible name; it is hidden in image export.

## CV-07 Hover outline

Phase 1.

- [x] CV-07.1 Hovering a table, group or note shows an outline; moving away removes it. (#364)

## CV-08 Locate highlight

Phase 1.

- [ ] CV-08.1 Locating an object (from the tables panel, search or the Issues panel) centers it in view and pulses a highlight for about one second; the command palette joins in Phase 2.
- [ ] CV-08.2 With reduced motion on, the highlight shows without animation.

## CV-09 Highlight attached relationships

Phase 1.

- [x] CV-09.1 Selecting a table highlights all relationships attached to it and dims none of the others. (#380)

## CV-10 Selection survives panning

Phase 1.

- [x] CV-10.1 Panning or zooming never clears the current selection. (#364)

## CV-11 Add new toolbar

Phase 1.

- [ ] CV-11.1 The toolbar has Add table, Add note and Add group; choosing one shows a placement preview under the pointer, and a click places the object there.
- [x] CV-11.2 Escape cancels placement without creating anything. (#364)

## CV-12 Collapse all tables

Phase 1.

- [x] CV-12.1 One action collapses every expanded table on the canvas to its header, saved in `layout.tables[id].collapsed`, as one undo step; Expand all reverses it. (#364)
- [x] CV-12.2 While a table is collapsed, its relationships attach to its header and stay drawn; expanding it attaches them to their columns again. (#364)

## CV-13 Double-click to rename

Phase 1.

- [x] CV-13.1 Double-clicking a table header, group header or note opens an inline name editor with the text selected. (#364)
- [x] CV-13.2 Enter or leaving the field saves the new name as one undo step; Escape cancels. (#364)

## CV-14 Snap to grid

Phase 1.

- [x] CV-14.1 Moving or resizing objects snaps their position and size to the grid. (#364)
- [x] CV-14.2 Snapping can be turned off in View, and the choice is remembered. (#364)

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

- [x] CV-17.1 Fit to view shows every object with a margin. (#364)
- [x] CV-17.2 `=` zooms in and `-` zooms out by fixed steps (for example 25%, 50%, 75%, 100%, 150%, 200%); the zoom buttons use the same steps. (#364)
- [x] CV-17.3 Holding Space turns the pointer into a hand and dragging pans; releasing returns to the previous tool. (#364)

## CV-18 Selected table to the front

Phase 1.

- [x] CV-18.1 Selecting a table draws it above overlapping tables until another table is selected. (#364)

## CV-19 Matches the design preview

Phase 1 (owner, 2026-12-02). The design preview (`/d/online-shop`) is the reference for how the canvas looks and behaves; every feature both have must match it. A difference the owner accepts is recorded in `11-ui-architecture.md` (Design preview parity) and left out of the comparison there, never silently.

- [ ] CV-19.1 Column connection points look like the preview's: round dots with a ring in the card color, 10px on screen at every zoom, shown on hover, on the selected table and while drawing a relationship; the table handles beside the header are never shown.
- [ ] CV-19.2 A selected table looks like the preview's: the blue border and soft ring with a small square mark at each corner, and no second hover outline on top; the hover outline (CV-07) shows on tables that are not selected.
- [ ] CV-19.3 The preview's online-shop diagram opened in the real editor (same tables, columns, colors, positions and relationships, from a test fixture) matches the preview: each table node and each relationship line, screenshotted in the same test run, differs from the preview's by at most a small pixel tolerance, in the light and dark themes. It runs in CI on every pull request, with no stored baseline images.
- [ ] CV-19.4 The same comparison covers a selected table, a hovered table, a selected relationship with its popup, and the 50% and 25% levels of detail where the preview has them; every feature added to the preview later gets a comparison here when the real canvas builds it.

## Tables

## TB-01 Add a table

Phase 1.

- [x] TB-01.1 Pressing `T` (or Add table) and clicking the canvas creates a table at the click position. (#364)
- [x] TB-01.2 The new table is selected and appears in the tables panel. (#364)

## TB-02 New table defaults

Phase 1.

- [x] TB-02.1 A new table gets a unique name (`table_1`, `table_2`, ...) and one `id` column of the diagram's default column type set as primary key. (#364)
- [x] TB-02.2 Focus moves to the table name input with the name selected. (#364)

## TB-03 Rename a table

Phase 1.

- [x] TB-03.1 The table can be renamed from the inspector name field, the pencil icon and a header double-click. (#364)
- [x] TB-03.2 Renaming to a name already used in the same schema shows an error and keeps the old name. (#364)

## TB-04 Table colors

Phase 1.

- [x] TB-04.1 The inspector offers 12 colors; the chosen color shows on the table header and is saved. (#364)
- [x] TB-04.2 Every color keeps readable header text in both light and dark themes (contrast at least 4.5:1). (#364)
- [ ] TB-04.3 A new table takes the diagram's default table color (DM-05): with `auto` (the default) each new table gets the next of the 12 colors in turn, so new tables are never grey; with a chosen color every new table gets that color (owner, 2026-12-02).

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

- [ ] TB-08.1 Dropping a table inside a group's area makes it a member of that group; dropping it outside removes it.

## TB-09 Rename keeps relationships

Phase 1.

- [x] TB-09.1 Renaming a table keeps every relationship pointing to it, and SQL export uses the new name in `REFERENCES`. (#364)

## TB-10 Expand and collapse in the panel

Phase 1.

- [x] TB-10.1 Each table in the tables panel expands to show its columns and collapses again; the state is remembered per diagram. (#364)

## TB-11 Resize a table

Phase 1.

- [x] TB-11.1 Dragging a table's left or right edge changes its width; the width is saved in `layout.tables[id].width` and restored on reload. (#364)
- [x] TB-11.2 Width never goes below the space the longest column name and type need. (#364)

## TB-12 Default name for an empty name

Phase 1.

- [x] TB-12.1 Saving an empty table name restores a generated unique name instead of leaving it blank. (#364)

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

- [x] CO-04.1 The `...` button opens the attributes panel for the column, showing only attributes the type and dialect support. (#369)

## CO-05 Default value with inferred kind

Phase 1.

- [x] CO-05.1 Typing a known function (`now()`, `CURRENT_TIMESTAMP`, `uuid_generate_v4()` in PostgreSQL) shows a Function badge and exports unquoted. (#369)
- [x] CO-05.2 A number on a numeric column shows a Number badge and exports unquoted; other text exports as a quoted string. (#369)
- [x] CO-05.3 Wrapping the value in single quotes forces a string (`'now()'` exports as `'now()'`). (#369)

## CO-06 Auto increment

Phase 1.

- [x] CO-06.1 Auto increment is offered for MySQL integer types and exports `AUTO_INCREMENT`. (#369)
- [x] CO-06.2 In PostgreSQL the same flag exports as `GENERATED BY DEFAULT AS IDENTITY`; importing `SERIAL`, `BIGSERIAL` or an identity column sets the flag. (#369)

## CO-08 Unsigned

Phase 1.

- [x] CO-08.1 Unsigned is offered only for MySQL integer types and exports `UNSIGNED`. (#369)

## CO-09 Enum values

Phase 1.

- [x] CO-09.1 An enum column accepts a comma-separated list of values, shown in the attributes panel. (#369)
- [x] CO-09.2 SQL export writes MySQL `ENUM(...)` inline and a PostgreSQL `CREATE TYPE ... AS ENUM` used by the column. (#369)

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
- [ ] CO-12.3 A canvas control and View > Show comments show every column comment under its row and the table comment under its header on the canvas (owner request 2026-11-30); lines and group regions follow the taller tables, and the choice is remembered.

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

## Databases and types

## DB-01 Diagram dialect

Phase 1 (MySQL and PostgreSQL).

- [x] DB-01.1 A new diagram asks for its dialect, MySQL by default; the dialect is stored in the document and shown in the status bar. (#355)

## DB-03 Hosted database variants

Phase 1.

- [ ] DB-03.1 SQL dumps from Supabase, Neon and RDS (PostgreSQL) and PlanetScale and RDS (MySQL) import with the matching dialect (fixtures in the test suite).

## DB-04 Dialect drives types and parsing

Phase 1.

- [ ] DB-04.1 The type picker, attributes and import parser all follow the diagram dialect; switching the fixture dialect changes all three.

## DB-05 Dialect from the URL or the SQL

Phase 1.

- [ ] DB-05.1 Opening `/app/?driver=pgsql` starts a new PostgreSQL diagram and `driver=mysql` a MySQL one; an unknown value falls back to MySQL with a notice. (With `#ddl=` links in Phase 2, PG-04, the same parameter sets the import dialect.)
- [ ] DB-05.2 When SQL is imported or opened without a chosen dialect, the dialect is detected from the SQL (DB-08) and defaults to MySQL.

## DB-06 Type catalog

Phase 1.

- [ ] DB-06.1 The core holds a type catalog per dialect: name, aliases, params with defaults, family and supported attributes.
- [ ] DB-06.2 The catalog covers every type PostgreSQL and MySQL document as built in (tested against a list per dialect).

## DB-07 Explicit types

Phase 1.

- [ ] DB-07.1 `geometry` and `geography` (PostgreSQL), `SET`, `YEAR` and `DATE` (MySQL) and PostgreSQL arrays work in the picker, import and export.

## DB-08 Dialect detection hints

Phase 1.

- [ ] DB-08.1 SQL using `SERIAL`, `JSONB` or `::` casts is detected as PostgreSQL; backtick-quoted names, `AUTO_INCREMENT` or `ENGINE=` as MySQL.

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

- [x] RL-08.1 Several relationships on one column attach at separate points or fan out so each line stays clickable. (#380)

## RL-09 Automatic routing

Phase 1.

- [x] RL-09.1 Lines route at right angles with rounded corners and update live while tables move; no route points are stored, only the optional bend point of RL-09.2. (#380)
- [x] RL-09.2 Dragging a line (or its grip) moves its bend point in any direction (snapped to the grid, one undo step): the line reroutes at right angles through the point, leaving each table from the side facing it, and the point is saved as `layout.relationships[id].bend`; double-clicking the line resets it to the automatic route. (#380)

## RL-10 Line notation

Phase 1.

- [x] RL-10.1 A diagram setting switches relationship ends between labels (`1`, `0..1`, `0..*`, `1..*`) and crow's foot markers. (#380)
- [x] RL-10.2 Optional sides (`from_optional`, `to_optional`) show as `0..` labels or the matching crow's foot circle. (#380)

## Groups

## GR-01 Create a group

Phase 1.

- [ ] GR-01.1 Add group lets the user drag out an area, then name it; tables and notes inside the area become members.
- [ ] GR-01.2 With tables selected, Create group wraps them in a new group sized to fit.

## GR-02 Add and remove members

Phase 1.

- [ ] GR-02.1 Dragging a table into a group adds it; dragging it out or Remove from group removes it.

## GR-03 Move and collapse

Phase 1.

- [ ] GR-03.1 Moving a group moves all its members as one undo step.
- [ ] GR-03.2 Collapsing a group hides its members and shows only its header; relationships to hidden members attach to the header.

## GR-04 Membership rules

Phase 1.

- [ ] GR-04.1 Resizing a group never adds or removes members; a table belongs to at most one group; groups cannot be nested.

## GR-05 Group actions

Phase 1.

- [ ] GR-05.1 Delete keeps the members (ungrouped); Delete all removes the group and its members; Duplicate copies the group with its members; a group color can be set.
- [ ] GR-05.2 A group can be renamed by double-clicking its header, from its context menu (Rename) or in its inspector, and its color can be chosen from the group palette in its context menu (Color) or inspector; each change is one undo step.

## GR-06 Groups are visual only

Phase 1.

- [ ] GR-06.1 Groups never appear in SQL export.

## GR-07 Create group shortcut

Phase 1.

- [ ] GR-07.1 Ctrl/Cmd+G creates a group from the selected tables and notes.

## GR-08 Group comment and collapsed state

Phase 1.

- [ ] GR-08.1 A group comment can be edited and is saved; the collapsed state is saved in the layout.

## Sticky notes

## SN-01 Add a note

Phase 1.

- [ ] SN-01.1 `N` (or Add note) and a click places a note in edit mode; placed inside a group it becomes a member.

## SN-02 Note colors

Phase 1.

- [ ] SN-02.1 Notes offer 8 colors, warm yellow by default, readable in both themes.

## SN-03 Note font sizes

Phase 1.

- [ ] SN-03.1 Font size S, M, L or XL (16, 18, 20, 22 px) can be picked and is saved.

## SN-04 Resize notes

Phase 1.

- [ ] SN-04.1 Notes resize from their edges and corners; the size is saved.

## SN-05 Notes are visual only

Phase 1.

- [ ] SN-05.1 Notes appear in image and SVG exports and never in SQL export.

## Selection, clipboard and history

## SE-01 Multi-select

Phase 1.

- [ ] SE-01.1 Shift-click adds or removes an object from the selection.
- [ ] SE-01.2 Shift-drag on empty canvas draws a lasso; objects it will select are highlighted while dragging.

## SE-02 Select all

Phase 1.

- [ ] SE-02.1 Ctrl/Cmd+A on the canvas selects every table, group and note.

## SE-03 Cut, copy, paste, duplicate

Phase 1.

- [ ] SE-03.1 Ctrl/Cmd+C copies the selection; Ctrl/Cmd+V pastes it near the pointer with new ids and unique names; Ctrl/Cmd+X cuts.
- [ ] SE-03.2 Relationships between copied tables are copied; relationships to tables outside the selection are not.
- [ ] SE-03.3 The clipboard holds DBML text, so pasting into a text editor gives DBML; pasting our own copy back into the app restores it exactly in every supported browser (through our custom clipboard format, or the stored-copy fallback where custom formats are missing).
- [ ] SE-03.4 Ctrl/Cmd+D duplicates the selection in place, offset slightly.

## SE-04 Undo and redo

Phase 1.

- [ ] SE-04.1 Every change (move, edit, add, delete, import, paste) can be undone with Ctrl/Cmd+Z and redone with Ctrl/Cmd+Shift+Z.
- [ ] SE-04.2 An edit in a text field is one undo step when it commits (Enter or leaving the field); a drag is one undo step; a run of arrow-key nudges is one undo step.
- [ ] SE-04.3 The Edit menu shows the next undo and redo by name ("Undo Add column").

## SE-05 Context menus

Phase 1.

- [ ] SE-05.1 Right-clicking a table offers Copy, Cut, Duplicate, Delete, Add column and Add index; a group or note offers Copy, Cut, Duplicate and Delete.
- [ ] SE-05.2 Right-clicking empty canvas offers Paste, Select all, Deselect all and Create group (when objects are selected).
- [ ] SE-05.3 Every context menu item runs the same command as its shortcut and menu item.

## SE-06 Bulk inspector

Phase 1.

- [ ] SE-06.1 With several objects selected, the inspector shows the count and bulk actions: move to group, recolor, delete, locate.

## SE-07 Bulk color

Phase 1.

- [ ] SE-07.1 A color picked in the bulk inspector applies to every selected table as one undo step; a group's own color (GR-05) never recolors its members.

## SE-08 Locate selection

Phase 1.

- [ ] SE-08.1 Locate in the bulk inspector scrolls and zooms the canvas to fit the selection.

## SE-09 Escape and delete keys

Phase 1.

- [ ] SE-09.1 Escape clears the selection; Delete and Backspace delete it (outside text fields).

## Panels and navigation

## NV-01 Left panel

Phase 1.

- [ ] NV-01.1 The left panel has Tables and Inspector tabs, can be resized, and toggles with Ctrl/Cmd+Shift+\; its width and state are remembered.

## NV-02 Locate from the tables panel

Phase 1.

- [ ] NV-02.1 Clicking a table in the tables panel selects and locates it on the canvas (CV-08).

## NV-05 Menu bar

Phase 1.

- [ ] NV-05.1 The menu bar has File (New, Open, Import, Export, Save, Save to file, Make a copy, Diagram settings), Edit (undo, redo, clipboard, select all, group, search, delete), View (zoom, fit, snap, fullscreen, panels, theme) and Help (shortcuts, docs, about).
- [ ] NV-05.2 Every menu item shows its shortcut and is disabled when not available.

## NV-06 Click tooltips

Phase 1.

- [ ] NV-06.1 Info icons open their tooltip on click and keyboard activation, not only on hover.

## NV-07 Search

Phase 1.

- [ ] NV-07.1 Ctrl/Cmd+F opens search over tables and columns with fuzzy matching; choosing a result locates it.

## NV-09 Shortcut scopes

Phase 1.

- [ ] NV-09.1 Canvas shortcuts (`T`, `N`, Delete, Ctrl/Cmd+A and others) do nothing while focus is in a text input, the inspector fields or a dialog.
- [ ] NV-09.2 Every shortcut works on the US, UK, German and French keyboard layouts, including Alt/Option shortcuts on macOS and character shortcuts such as `/`, `\`, `=` and `-`.
