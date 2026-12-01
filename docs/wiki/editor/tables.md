---
title: Tables
description: Adding, renaming, coloring, commenting, duplicating, resizing, collapsing and deleting tables in DBTableSketch, and the Tables list.
---

## Add a table

Press `T` (or **Add table** at the top of the canvas, or **Edit > Add
table**). An outline of the new table follows the pointer: click where it
should go. Press Enter to place it in the middle of the view instead, or
Escape to cancel.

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
- Drag the left or right edge of a selected table to change its width. It
  never gets narrower than its longest column name and type need.

Every move, resize and change is one step you can undo with Ctrl/Cmd + Z
and redo with Ctrl/Cmd + Shift + Z.

## Rename a table

- Double-click a table's header on the canvas, type the new name and press
  Enter (Escape keeps the old name).
- Or click the pencil next to the table in the Tables list (or press `F2`),
  or change **Name** in the Inspector.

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
  table's `...` menu in the Tables list) makes a copy beside the original
  with every column, index and setting, named like `users_copy`. Its
  relationships are not copied.
- **Delete** (the Delete key, or **Delete table** in the Inspector or the
  `...` menu) removes the table with its columns, indexes and every
  relationship to it. Undo brings all of it back.

## Collapse and expand all tables

**View > Collapse all tables** shows every table as its header only, with
its number of columns, and **View > Expand all tables** shows the columns
again. Lines to a collapsed table meet its header. The choice is saved in the diagram.

## The Tables list

The **Tables** tab on the left lists every table, including the ones
outside the view. Type in the search box to find tables by their name or by
a column's name.

Click a table to select it, bring it into view and open it in the list,
where you edit its columns (see [Columns](./columns.md)). Open tables stay
open the next time you open the diagram; click a table's name to close it
again.
