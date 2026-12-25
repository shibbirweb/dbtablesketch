---
title: Issues
description: What the Issues panel finds in a diagram, what each message means and how to fix it with one click.
---

The **Issues** tab on the right lists what is wrong in the diagram, or
probably is. It is kept up to date while you work. The status bar shows how
many there are, and a table with issues has a warning icon with their
number. Click either to open the panel.

Issues never stop you: a diagram with issues can still be edited, saved and
exported.

- **Show on canvas** goes to the table.
- Some issues have a button that fixes them. A fix is one step that you can
  undo.

## Errors

An error is something a database would refuse:

- two tables with the same name in one schema, or two columns with the same
  name in one table
- a primary key that is defined more than once in a table
- a relationship with a different number of columns at its two ends
- a check without an expression, or two checks with the same name in one
  table
- something that points to an object that does not exist
- on SQL Server, foreign keys whose cascades reach one table by two paths,
  or in a circle. Change **On delete** or **On update** of one of them to
  **no action**.

## Warnings

A warning is allowed, but often a mistake. These have a button that fixes
them:

| What it says                                              | Button                    |
| --------------------------------------------------------- | ------------------------- |
| A table has no primary key                                | **Add an id primary key** |
| A column looks like a foreign key but has no relationship | **Link to** the column    |
| A foreign key has no index                                | **Add an index**          |
| A column is one-to-one but not unique                     | **Make it unique**        |

These you fix yourself:

- a foreign key and the column it refers to have different types
- a relationship points to columns that are not a primary key or unique
- a relationship is optional but its foreign key is not nullable, or the
  other way round
- a type is not known in this database
- an enum has no values yet
- a check names a column the table does not have
- the name of an index is too long for the database
- a table is in a schema, which this database does not have

After you [switch the database](./databases.md#switch-to-another-database),
the panel also lists the columns whose type had no exact match.
