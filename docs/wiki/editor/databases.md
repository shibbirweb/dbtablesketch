---
title: Databases
description: The five databases a diagram can be for, how to choose one, what changes when you switch, and the settings of a diagram.
---

Every diagram is for one database: **MySQL**, **MariaDB**, **PostgreSQL**,
**SQL Server** or **SQLite**. It decides which types a column can have,
which attributes there are and which SQL is written.

## Choose a database

Pick it under **Database** when you make a new diagram. When you start from
[SQL](./import.md), it is detected, and you can correct it before you import.

The status bar at the bottom left shows the diagram's database.

## Switch to another database

Click the database's name in the status bar and pick another. The whole
diagram is converted, and one undo takes it back:

- **Types** become the nearest type of the new database. Each column whose
  type has no exact match is listed in the [Issues panel](./issues.md) with
  its old and new type, so you can check it.
- **Defaults** such as `now()` become the function of the new database.
- **Enums** follow the new database: values on the column on MySQL and
  MariaDB, a type with a name on PostgreSQL, and text with a check on SQL
  Server and SQLite.
- **Unsigned** is lost where the database does not have it.
- **Schemas** exist on PostgreSQL and SQL Server only. On the others they
  are hidden and left out of the SQL. The diagram keeps them, so they are
  back when you switch back.

For example, this is what a UUID becomes when you switch from PostgreSQL:

| Database   | Type of the column |
| ---------- | ------------------ |
| PostgreSQL | `uuid`             |
| MariaDB    | `uuid`             |
| MySQL      | `char(36)`         |
| SQL Server | `uniqueidentifier` |
| SQLite     | `text`             |

[SQL export](./export.md#sql) writes SQL for the diagram's own database. To get the SQL of
another one, switch the diagram first, or make a copy and switch the copy.

## Diagram settings

**File > Diagram settings** (Ctrl+`,` or Cmd+`,` on a Mac) holds what is
saved with the diagram and is the same for everyone who opens it:

- **Name** and **Description**
- **Line notation**: how the ends of
  [relationships](./relationships.md#read-the-lines) are drawn
- **Default table color**: the color of new tables. **Auto** gives each new
  table the next color.
- **Default column type**: the type of new columns, and of a new table's
  `id`. Until you choose one, new columns are `bigint`, or `integer`
  on SQLite.
- **Table comments collapsed**: the diagram opens with the comments on the
  canvas hidden
- **Relationships in code**: whether [code mode](./code-mode.md#where-relationships-are-written)
  writes a relationship on a line of its own or in its column

On your own server, **Autosave** is here too.
