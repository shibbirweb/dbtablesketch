---
title: Indexes
description: Single-column keys, composite indexes, the index section and Add index in DBTableSketch.
---

## Keys on one column

A column's key button in the Tables list picks **Primary key**, **Unique**,
**Index** or **No key**. The canvas shows it on the column's row: a key for
the primary key, a link for a foreign key, a fingerprint for unique and a
small tree for an index. See [Columns](./columns.md).

## Composite indexes

An index on several columns, a primary key made of several columns, or a
unique key on several columns, is added from the table in the Tables list:

- **Add index** under the columns, or Ctrl/Cmd + ' from anywhere, which
  opens it in the selected table, or in the table you changed last when
  nothing is selected.
- A new index row opens. Pick its type (**Primary key**, **Unique** or
  **Index**) and click two or more columns, in the order the index should
  have them, then **Add**. Escape or **Cancel** closes it.

A table has one primary key: adding a second one is refused with a message
that names the table and the primary key it has.

## The index section

Under the columns, the table's indexes have their own section. It is hidden
when the table has none (a column's own Index key shows on the column, not
here). Each index shows its type, its columns (click them to change which
columns it has) and its name. Leave the name empty to use a generated one,
`<table>_<columns>_index` (or `_unique`, `_pkey`), shown in grey.

To reorder indexes, drag the grip at the left of a row; the other rows move
aside to show where it will land, and Escape cancels. Alt + Up or Down does
the same from the keyboard. The `...` menu deletes an index. Every change is
one step for undo.
