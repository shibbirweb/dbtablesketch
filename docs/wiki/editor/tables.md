---
title: Tables
description: Add, name, color, comment, resize, collapse, lock, copy and delete tables, put them in schemas, give them checks, and find them in the Tables list.
---

## Add a table

- Press `T`, or click **Table** above the canvas, to add a table in the
  middle of the view.
- Double-click empty canvas, or right-click it and choose **Add a table
  here**, to add one in that place.

A new table is called `table_1`, `table_2` and so on, with its name ready to
type over in the Tables list. It has an `id` column as its primary key, and
takes the next of 12 colors. The type of that column and the color of new
tables can be changed in
[Diagram settings](./databases.md#diagram-settings).

## Move and resize

- Click a table to select it, and drag it to move it.
- Drag a corner of a selected table, or a side of its header, to change its
  width. Double-click a corner to fit the width to the content. The height
  follows the columns.

To move several tables at once, see
[Selecting and editing](./selecting-and-editing.md).

## Rename

Select the table and press `F2`, or click the pencil beside its name in the
Tables list. Type the name and press Enter; Escape keeps the old one.

Two tables cannot have the same name, unless they are in different
[schemas](#schemas). Relationships stay when you rename a table.

## Table settings

Select a table and open the **Inspector** tab on the left, or choose **Table
settings** in the table's `...` menu in the Tables list. There you set its:

- **Name**
- **Color**, one of 12, for the header
- **Group**, see [Groups and notes](./groups-and-notes.md)
- **Schema**, on PostgreSQL and SQL Server
- **Collapsed on the canvas** and **Locked in place**
- **Comment**: the table then shows a comment icon. Point at it, or click
  it, to read the comment.

## Schemas

On PostgreSQL and SQL Server, a table can be in a schema of its own. The
**Schema** field in the Inspector lists the default schema (`public` or
`dbo`) and the ones you made.

- **New schema** makes one and moves the table into it.
- **Rename** and **Delete** change the chosen schema. If a schema you delete
  still has tables, the editor asks first and moves them to the default one.
- With several tables selected, the field moves all of them.

A table outside the default schema shows the schema before its name, as in
`core.users`. Searching the Tables list for `core.` finds all its tables.

The other databases have no schemas. [Databases](./databases.md) says what
happens when you switch to one of them.

## Checks

A check is a rule every row must follow, such as `end_date > start_date`. In
the Tables list, open the table's `...` menu and choose **Add check**. Type
the expression, and a name if you like. The table's checks are listed under
its indexes, where you can change or delete them.

A rule about one column can also go
[on that column](./columns.md#attributes).

## Collapse and lock

- **Collapse** shrinks a table to its header: click the arrow in the header,
  or right-click the table. Its lines then meet the header.
- **Lock in place**, in the right-click menu, keeps a table where it is.
  Dragging, the arrow keys, Arrange and Reset all positions leave it alone.
  Click the lock icon in its header to unlock it.

Both are saved with the diagram.

## Duplicate and delete

- **Duplicate** (Ctrl+D, or Cmd+D on a Mac) makes a copy beside the table,
  with its columns, indexes and checks. Its relationships are not copied.
- **Delete** (the Delete key) removes the table and every relationship to
  it. Undo brings all of it back.

## The Tables list

The **Tables** tab on the left lists every table, with those in a group
under the group's name.

- Click a table to select it, bring it into view and open its columns. One
  table is open at a time; click its name to close it. Double-clicking a
  table on the canvas opens it here too.
- Type in **Search tables** to find a table or a column by a part of its
  name.
- The buttons beside the search close or open every group, and show or hide
  the columns of every table.

The header of an open table has buttons to rename it, to show a comment
field under every column, to show its links and to locate it on the canvas,
and a `...` menu.

A warning icon with a number in a table's header on the canvas means that
the [Issues panel](./issues.md) has something about it. Click it to see
what.
