---
title: Columns
description: Adding, typing, keying, commenting, reordering and deleting columns in DBTableSketch, the type picker and the attributes panel.
---

Columns are edited in the **Tables** list on the left. Click a table on the
canvas (or its name in the list) to open it there: each column is a row
with its name, its type, a `?` toggle for nullable, its key type and a `...`
menu. Double-click a column on the canvas to open its table there with the
column's name ready to type over.

## Add a column

- **Add column**, under the columns of the open table, adds a column at the
  bottom and puts the cursor in its name, ready to type over.
- Ctrl/Cmd + Enter does the same from anywhere: it adds to the selected
  table, or, when nothing is selected, to the table you changed last. Inside
  a column row it adds the new column right below that row.
- In a row, Enter in the name moves to the type, and Enter in the type moves
  to the next column's name, or adds a new column after the last one.

A new column is named `column_1`, `column_2` and so on, and has the
diagram's default column type (`bigint` unless you changed it). Changes are
saved when you leave a field or press Enter, and each one is a single step
for undo.

## Name and type

Two columns of a table cannot have the same name: the editor says so and
keeps the old name.

The type field opens a list of the diagram's own types (MySQL or
PostgreSQL), grouped as numbers, text, date and time, and other, each with
a short description. Typing filters the list, other names included:
`int8` finds `bigint` in PostgreSQL, and `integer` finds `int` in MySQL.
Use the arrow keys and Enter, or click a type.

- Parameters go with the type: `varchar(80)`, `decimal(8,2)`.
- `varchar` and `char` without a length get 255 and 1.
- In PostgreSQL, brackets make an array: `text[]`, `int[][]`.
- A name that is not in the list is kept as you typed it, as a custom
  type, and the Issues panel lists it so you can check it.

## Nullable and keys

- The `?` button makes the column nullable. The canvas shows a nullable
  column with `?` after its type.
- The key button picks **Primary key**, **Unique**, **Index** or **No
  key**. Primary key and Unique belong to the column itself; Index adds an
  index on this column alone. Choosing Primary key moves it from the column
  that had it, and makes the column not nullable. The canvas shows the key
  as an icon on the row. Keys and indexes on several columns are in
  [Indexes](./indexes.md).

## Attributes

**Attributes** in the column's `...` menu opens a panel under the row. It
shows only what the column's type takes in the diagram's database:

- **Default**: the value a new row gets. A badge shows how it is read: a
  known function such as `now()`, `CURRENT_TIMESTAMP` or
  `uuid_generate_v4()` is a **Function**, a number on a number column is a
  **Number**, and anything else is a **String**. Put the value in single
  quotes to keep it a string: `'now()'`. Leave it empty for no default.
- **Values**, for `enum` and MySQL `set` columns: the allowed values,
  separated by commas, for example `draft, published, archived`.
- **Auto increment**, for integer types: the column counts up by itself
  (`AUTO_INCREMENT` in MySQL, an identity column in PostgreSQL).
- **Unsigned**, for MySQL integer types only.
- **Comment**, described below.

Changing a column to a type that does not take an attribute clears it, for
example auto increment when an `int` becomes a `varchar`.

## Comments

**Add comment** in the `...` menu opens the attributes panel at the comment
field. A column with a comment shows a comment icon in its row, in the list
and on the canvas; point at the icon to read the comment.

To read every comment on the canvas, turn on **View > Show comments** (or
**Show comments** under the `...` button at the bottom right). Each table
then shows its comment under its header and each column comment under its
row, on one line; the tables grow to fit them and the lines between tables
follow. The choice is remembered.

## Reorder

- Drag the grip at the left of a row (it shows when you point at the row,
  and always on touch screens). The row stays inside its table's list, and
  the other rows move aside to show where it will land; Escape puts every
  row back.
- Or press Alt + Up or Alt + Down in a row, or the arrow keys on the grip,
  or use **Move up** and **Move down** in the `...` menu.

The new order is saved with the diagram. Columns on the canvas cannot be
dragged to reorder them.

## Link to another column

**Link to...** in the `...` menu draws a relationship from the keyboard:
type a table or column name and pick the column it refers to. See
[Relationships](./relationships.md).

## Delete

**Delete column** in the `...` menu removes the column, the relationships
that use it, and its place in any index; an index left with no columns goes
too. Undo brings all of it back.

## The selected column

Clicking a column in the list highlights its row on the canvas, and
clicking a row on the canvas highlights it in the list.

## Text fields

While you type in a field, Ctrl/Cmd + A, C, X, V and Z work on the text
only. They never select, copy, cut, paste, undo or delete anything on the
canvas.
