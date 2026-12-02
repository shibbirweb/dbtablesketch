---
title: Relationships
description: Drawing, editing, bending and deleting relationships between columns in DBTableSketch, and how their ends are drawn.
---

A relationship links a column that refers to another table (the foreign
key) to the column it refers to. On the canvas it is a line between the two
rows, drawn at right angles with rounded corners.

## Draw a relationship

- Zoom in until tables show all their columns (50% and above). Point at a
  table: a round connection point shows at each end of every row, the same
  size at any zoom. Drag from
  one to a column of another table, or to another column of the same table
  for a self-reference such as `parent_id`. The row under the pointer is
  highlighted, and a dashed line follows the pointer.
- When one of the two columns is a primary key, the other one holds the
  foreign key. Otherwise the column you dragged from does.
- Dropping on empty canvas, or on the column you started from, makes
  nothing. Two columns that are linked already are not linked again.
- From the keyboard: in the Tables list, a column's `...` menu has
  **Link to...**. Type a table or column name (`users.id`), pick a column
  with the arrow keys and press Enter.

A new relationship is many-to-one, and is selected so you can change it
right away. Every change to a relationship is one step for undo.

## The relationship popup

Click a line to select it. It is drawn dashed and stronger, its dashes run
the way it points (from the foreign key to the column it refers to; they
stand still when your system asks for less motion), a round grip shows at
its bend point, its two columns are
highlighted on their tables, and a small popup opens beside it, placed so
it does not cover the two tables when there is room.

- The popup's bar picks the kind: **1:1**, **1:N** or **N:1**, read from
  the two tables as they are shown, left and right. A one-to-many is kept
  as a many-to-one with its ends the other way round, so a kind can swap
  which column holds the foreign key.
- **Options** shows the rest, and the editor remembers whether you keep it
  open:
  - each end, with **optional** or **required**: optional means rows on
    that side may have no match on the other side;
  - the arrow between the ends, which points the way the selected line's
    dashes flow (from the foreign key to the column it refers to). Click it
    to reverse the flow; the choice is saved with the diagram;
  - **On delete** and **On update**: cascade, restrict, set null, set
    default, no action, or the database's default;
  - **Swap ends** for a one-to-one, which moves the foreign key to the other
    table; **Reset line** for a line you bent; and **Delete**.
- Escape or the close button closes the popup and clears the selection.

Right-click a line for its menu: **Reset line** (for a line you bent),
**Reverse the flow**, **Zoom to it** and **Delete**. The Delete key deletes
a selected line too.

Selecting a table highlights every line attached to it and the columns at
both ends of those lines; the other lines stay as they are.

## Several lines on one column

When several lines end on the same row, they meet at the middle of the row.
Each line still has a part of its own you can click; bend one (below) to
run two lines between the same tables apart.

## Bend a line

Lines find their own way: each leaves its table from the side facing the
other table and follows the tables while you move them. To route one
yourself, drag the line (or, once it is selected, the round grip on it) in
any direction. The line goes through that point at right angles, and the
point moves with the line when its tables move. Moving it snaps to the grid
when snapping is on, and is one step for undo. Double-click the line or the
grip to go back to the automatic route.

## Line notation

**File > Diagram settings** sets how the ends of every line are drawn, for
everyone who opens the diagram:

- **Labels**: `1`, `0..1`, `1..*` or `0..*` at each end.
- **Crow's foot**: a crow's foot at the many end, a bar at the one end, and
  a small circle when that end may have no rows.

An optional side shows at its own end. When the foreign key may be empty
(a post may have no author), the foreign key's end reads `0..*`, or has the
small circle with crow's foot. When the referenced side is optional, its
end reads `0..1`, or has the circle next to its bar.

## Opening SQL

Foreign keys in a `.sql` file you open come in as relationships: many-to-one,
or one-to-one when the foreign key columns are unique or the primary key,
with their on delete and on update.
