---
title: Indexes
description: Give one column a key, and add primary keys, unique keys and indexes over several columns.
---

## On one column

Use the key button in the column's row: **Primary key**, **Unique** or
**Index**. The canvas shows an icon for it beside the column's name. See
[Columns](./columns.md#nullable-and-keys).

## On several columns

1. Open the table in the Tables list and click **Add index**, or press
   Ctrl+`'` (Cmd+`'` on a Mac).
2. Pick **Primary key**, **Unique** or **Index**.
3. Click two or more columns, in the order the index should have them.
4. Click **Add**.

A table has one primary key. If it already has one, the editor refuses a
second and says so.

## Change an index

Indexes on several columns are listed under the table's columns:

- Pick another type, or click the columns to change them. A column you add
  goes to the end.
- Type a name, or leave it empty. The name in grey is the one that is used
  then, such as `orders_user_id_created_at_index`. If it is longer than the
  database allows, SQL export shortens it.
- Drag the grip at the left to change the order, or press Alt+Up and
  Alt+Down.
- **Delete index** is in the `...` menu.

## Prefix length

MySQL and MariaDB can index only the start of a long text, as in
`KEY name (title(42))`. A length that comes from imported SQL is kept, and
SQL export for these databases writes it back. It cannot be set in the
editor.
