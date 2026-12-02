---
title: Tables
description: Adding, renaming, coloring, commenting, duplicating, resizing, collapsing and deleting tables in DBTableSketch, and the Tables list.
---

## Add a table

Press `T` (or **Table** at the top of the canvas, or **Edit > Add table**)
to add a table in the middle of the view. To add one somewhere else,
double-click empty canvas there, or right-click it and choose **Add a table
here**.

A new table is named `table_1`, `table_2` and so on, and starts with an
`id` column as its primary key, of the diagram's default column type
(`bigint` unless you changed it). It gets the next of the 12 table colors
in turn (blue, sky, cyan, teal and so on, after the color of the table added
last), so new tables are easy to tell apart. It is selected, and its name is
ready to type over in the Tables list.

## Select, move and resize

- Point at a table to lift it with a stronger shadow and show the connection
  points on its rows. Click a table to select it: it gets a blue border with
  a small square mark at each corner. Shift-click adds tables to the
  selection or takes them out. Click empty space to clear it, or press
  Escape.
- Drag a table by any part of it to move it. A selected table is drawn above
  the tables it overlaps.
- Drag a corner mark of a selected table, or the left or right edge of its
  header, to change its width from that side; the edges of the column rows
  keep their connection points. The width snaps to the grid and never gets
  narrower than the table's name (at least 120). Double-click a corner mark
  to fit the width to the widest row.
- While you drag one table, a dashed guide shows when its edge or center
  lines up with another table's, and the table lines up with it. To select
  and move several tables at once, see [Selecting and editing](./selecting-and-editing.md).

Every move, resize and change is one step you can undo with Ctrl/Cmd + Z
and redo with Ctrl/Cmd + Shift + Z.

## Rename a table

- Click the pencil next to the table in the Tables list (or press `F2`),
  type the new name and press Enter (Escape keeps the old name), or change
  **Name** in the Inspector.
- Double-click a table on the canvas to open it in the Tables list, scrolled
  into view.

Two tables cannot have the same name: the editor says so and keeps the old
name. An empty name gives the table the next free `table_N` name.

## Color and comment

Select a table and open the **Inspector** tab on the left:

- **Color** offers 12 colors for the table's header. Each one stays
  readable in the light and dark themes.
- **Comment** describes the table. A table with a comment shows a small
  comment icon on its header (point at it to read the comment), and SQL
  export writes the comment.

## Duplicate and delete

- **Duplicate** (Ctrl/Cmd + D, or the button in the Inspector, or the
  table's `...` menu in the Tables list) makes a copy just below and to the
  right of the original with every column, index and setting, named like
  `users_copy` (then `users_copy_2`). A single table's relationships are not
  copied; duplicating several tables copies the lines between them.
- **Delete** (the Delete key, or **Delete table** in the Inspector or the
  `...` menu) removes the table with its columns, indexes and every
  relationship to it. Undo brings all of it back.

## Collapse and expand all tables

**View > Collapse all tables** shows every table as its header only, with
its number of columns, and **View > Expand all tables** shows the columns
again. Lines to a collapsed table meet its header. The choice is saved in the diagram.

## The Tables list

The **Tables** tab on the left lists every table, including the ones
outside the view: the tables of each group under the group's folder, in the
order of the groups, then the tables in no group. Each closed table shows
its color, its name and its number of columns. Type in the search box to
find tables by their name or by a column's name.

Click a table to select it, bring it into view and open it in the list,
where you edit its columns (see [Columns](./columns.md)). Open tables stay
open the next time you open the diagram; click a table's name to close it
again. Double-clicking a table on the canvas opens it here, opening its
group's folder if it was closed.

- Click a group's folder to close or open it. The target button on the
  folder (shown on hover and focus) selects the group and centers it on the
  canvas.
- Drag a folder by its grip to change the order of the groups, or press
  **Alt + Up** or **Alt + Down** on its header. A line shows where it will
  land, and Escape cancels. Dragging is off while you search.
- The buttons beside the search close or open every folder, and show or
  hide every table's columns at once (read-only). Hiding them also closes
  the open table.

The list stays quick with thousands of tables: only the rows in view are
drawn.
