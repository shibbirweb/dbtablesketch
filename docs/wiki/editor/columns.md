---
title: Columns
description: Add columns, choose types and keys, set defaults, enum values, checks and comments, use templates, and put columns in order.
---

Columns are edited in the **Tables** list on the left. Click a table to open
it. Each column is a row with its name, its type, a `?` button for nullable,
its key, its attributes and a `...` menu.

Double-click a column on the canvas to go straight to its name.

## Add a column

- Click **Add column** under the columns.
- Or press Ctrl+Enter (Cmd+Enter on a Mac). It adds a column to the selected
  table, or to the one you changed last. In a column's row, it adds the new
  one right below.

To type a whole table without the mouse, press Enter in a name to go to the
type, and Enter in the type to go to the next column. After the last column,
Enter adds a new one.

### Templates

**Templates**, beside Add column, adds columns that many tables have, with
types that suit the database:

- **Id primary key**: `id`, a UUID on PostgreSQL and a number that counts up
  on the others.
- **Timestamps**: `created_at` and `updated_at`, which start as the current
  time.
- **Soft delete**: `deleted_at`, empty until the row is deleted.

Columns the table already has are skipped.

## Types

The type field lists the types of the diagram's database. Type to filter;
other names for a type work too, so `int8` finds `bigint` on PostgreSQL.

- Write a length or precision with the type: `varchar(80)`, `decimal(8,2)`.
- On PostgreSQL, brackets make an array: `text[]`.
- A type that is not in the list is kept as you wrote it, and the
  [Issues panel](./issues.md) mentions it. SQLite accepts any type name, so
  there it is not an issue.

If the new type cannot have something the column had, such as auto increment
on text, that setting is cleared.

## Nullable and keys

- The `?` button lets the column be empty. On the canvas, a nullable column
  has a `?` after its type.
- The key button picks **Primary key**, **Unique**, **Index** or **No key**.
  Choosing Primary key takes it from the column that had it, and makes the
  column not nullable.

For a key or an index on several columns, see [Indexes](./indexes.md).

## Attributes

The sliders button in a column's row opens its attributes. The button is
highlighted when the column has any. You see only what the type can have in
this database:

- **Default**: the value a new row gets. Type a function such as `now()` or
  a number as it is; other text is a string. To use the text `now()` itself,
  put it in single quotes: `'now()'`.
- **Auto increment**, called **Identity (auto increment)** on PostgreSQL and
  SQL Server: the column counts up by itself. On SQLite only an `integer`
  column that is the whole primary key can do this.
- **Unsigned**, for number types on MySQL and MariaDB.
- **Check**: a rule for the column, such as `price > 0`, with a name if you
  like. **Add check** adds another. If you rename the column, its name
  changes in the table's checks too.

On the canvas, `AI` marks a column that counts up, `=` one with a default
and `CK` one with a check. Point at a mark to read more.

## Enum values

Choose `enum` as the type (on MySQL and MariaDB also `set`), and a row for
the values opens under the column.

- Type a value and press Enter or a comma. You can paste several at once:
  `draft, published, archived`.
- Click the x of a value to remove it. Drag values to change their order, or
  press Alt+Left and Alt+Right.

On MySQL and MariaDB the values belong to the column. On PostgreSQL they
make a type with a name, such as `posts_status`, which you can rename in the
same row. Other columns can use it too: it is in the type list under
**Enums**, and a change to its values changes every column that uses it.

SQL Server and SQLite have no enum type. Use a check there, such as
`status IN ('draft', 'published')`.

## Comments

Choose **Add comment** in the `...` menu. The column then shows a comment
icon; point at it, or click it, to read the comment.

To write many comments, click the button that shows a comment field under
every column, in the header of the open table. To read them all on the
canvas, use [View > Show comments](./canvas.md#choose-what-tables-show).

## Order

Drag the grip at the left of a row, or press Alt+Up and Alt+Down in it.
Exports use the same order.

## Links

- **Link to** in the `...` menu makes the column a foreign key. See
  [Relationships](./relationships.md).
- **Copy link to column** copies an address that opens the
  [diagram's docs](./docs-view.md) at this column. For a diagram kept in your
  browser, it works only in that browser.

## Delete

**Delete column** in the `...` menu also removes the column's relationships
and takes it out of indexes. Undo brings all of it back. If a check of the
table still names the column, the Issues panel tells you.
