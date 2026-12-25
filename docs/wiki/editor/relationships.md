---
title: Relationships
description: Link columns with foreign keys, choose the kind and what happens on delete, and shape, color and label the lines.
---

A relationship links a column of one table (the foreign key) to the column
it refers to in another, for example `posts.user_id` to `users.id`. On the
canvas it is a line between the two rows.

## Link two columns

- **On the canvas**: point at a table. A dot shows at both ends of each
  column. Drag from a dot to a column of another table, or of the same table
  for a column such as `parent_id`.
- **From the Tables list**: choose **Link to** in the column's `...` menu,
  type a table or column name such as `users.id` and press Enter.
- **With one click**: when a column looks like a foreign key, such as
  `user_id` beside a `users` table, **Link to users.id?** shows under it.

If one of the two columns is a primary key, the other becomes the foreign
key. Otherwise the column you started from does. The new relationship is
many-to-one.

## Change a relationship

Click a line to open its popup. Pick the kind there:

- **1:1**: each row matches at most one row on the other side.
- **N:1** and **1:N**: many rows of one table can point at the same row of
  the other. The letters stand for the left and the right table.

**Options** opens the rest:

- **optional** or **required** at each end: at an optional end, rows may
  have no match on the other side.
- **On delete** and **On update**: what the database does with the rows that
  point at a row you delete or change. **default** leaves it to the
  database.
- **Line color**: Default, or one of 12 colors.
- **Swap ends**, for 1:1: moves the foreign key to the other table.
- The arrow between the two ends: changes which way the dashes of the
  selected line run. This is only for the eye.
- **Delete**. The Delete key works too.

You can also open a relationship from the Tables list: the `...` menu of a
column has **Edit link to** for each of its links. In the header of an open
table, the button with the number of links lists them under the columns.

## Read the lines

Point at a line to highlight it and its two columns, with a tooltip such as
`posts.user_id → users.id (N:1)`. Select a table to highlight all its lines.

**File > Diagram settings > Line notation** sets how the ends are drawn, for
everyone who opens the diagram:

- **Crow's foot**: a fork at the many side and a bar at the one side, with a
  circle when that end is optional.
- **Labels**: `1`, `0..1`, `1..*` or `0..*`.

To write the kind or the constraint name on every line, use
[Line labels](./canvas.md#choose-what-tables-show).

## Shape a line

Lines find their own way and follow their tables. To shape one yourself,
drag it, or select it and drag one of its handles:

- a handle on a straight part slides that part sideways
- a dot on a corner moves the corner

The shape is saved with the diagram. In the popup or the right-click menu,
**Tidy line** redraws a line you shaped with fewer corners, near where it
is, and **Reset line** gives it back its automatic route. Double-clicking
the line resets it too.
