---
title: Import
description: Bring a schema into a diagram from SQL, DBML, a Rails schema.rb, a diagram file or GitHub, how to get it out of your database, and what is left out.
---

Import adds tables to a diagram from a schema you already have. It reads:

- **SQL** of MySQL, MariaDB, PostgreSQL, SQL Server and SQLite
- **DBML**
- the **`schema.rb`** of a Rails application
- **diagram files** of DBTableSketch (`.dbts.json`)

The text is read in your browser, on a self-hosted server too. A file can be
up to 10 MB.

## Get the schema out of your database

Only the structure is needed, not the rows. The import dialog has these
commands under **How to get your schema**, each with a **Copy** button.
Replace `shop` with the name of your database.

| From | Command |
| --- | --- |
| MySQL | `mysqldump --no-data shop > shop.sql` |
| MariaDB | `mariadb-dump --no-data shop > shop.sql` |
| PostgreSQL | `pg_dump --schema-only shop > shop.sql` |
| SQLite | `sqlite3 shop.db .schema > shop.sql` |
| Laravel | `php artisan schema:dump` |
| Rails | `bin/rails db:schema:dump` |

- **MySQL, MariaDB and PostgreSQL**: add the options you normally connect
  with, such as `-u` and `-p` for MySQL and MariaDB, or `-h` and `-U` for
  PostgreSQL.
- **One table of MySQL or MariaDB**: run `SHOW CREATE TABLE users;` and paste
  the statement it prints, with a semicolon at its end.
- **Laravel** writes the file in `database/schema`. It needs the command-line
  client of your database, and does not work with SQL Server. Do not add
  `--prune`: that deletes your migrations.
- **Rails** writes `db/schema.rb`, or `db/structure.sql` when
  `schema_format` is `:sql`. The application most likely has the file
  already.

### SQL Server

Use SQL Server Management Studio:

1. Right-click the database and choose **Tasks > Generate Scripts**.
2. Choose to script the entire database. When you pick single tables
   instead, indexes are left out unless you turn on **Script indexes** under
   **Advanced**.
3. Under **Advanced**, check that **Types of data to script** is **Schema
   only**.
4. Save the script as one file.

## Import in three steps

Open a diagram and choose **File > Import** (Ctrl+I, or Cmd+I on a Mac).
Nothing changes in the diagram until the last step. **Back** keeps everything
you chose.

### 1. Source

- **Paste text**: SQL, DBML, the content of `schema.rb` or of a diagram file.
- **Upload a file**: `.sql`, `.dbml`, `.rb` or `.json`.
- **GitHub**: a public repository or a file in one. See
  [From GitHub](#from-github).

You can also drop a file on the open diagram. It is read at once, and the
dialog opens at the second step.

If the text cannot be read, the dialog says why. For DBML and `schema.rb` it
names the line and column, and nothing is imported until you correct it.

### 2. Options

The format and the database are detected. Correct them here if they are
wrong. Short SQL that could be for any database is read as the diagram's own.

If names are already taken in the diagram, choose what happens under **Name
clashes**:

- **Keep both** gives the imported table a new name, such as `users_copy`.
- **Override existing** replaces the table that was there.

Tables that are not in the import always stay. The groups of a DBML text or a
diagram file can clash too, and so can the enums of a diagram file. The same
choice covers them.

### 3. Review

**What will be imported** counts the tables, columns, relationships and
indexes. Below it, the import log lists what was changed or left out, with
its line in the text. Read it before you click **Import**.

One undo takes the whole import back.

## Into a diagram that has tables

- The new tables stand together as one block, beside the tables they link to
  or to the right of the diagram. Nothing you placed is moved.
- A foreign key to a table that is not in the import, but is in the diagram,
  becomes a relationship to it. The log says so. This lets you import a
  schema in pieces.
- If the table is in neither, the column is imported without a relationship,
  and the log names the missing table.
- **SQL for another database** keeps its types as written, and the log says
  so. To convert them, import into a new diagram and then
  [switch its database](./databases.md#switch-to-another-database).
- **A diagram file for another database** has its types converted. The log
  lists each one without an exact match.

## Start a new diagram from a file

Open or drop an `.sql`, `.dbml` or `schema.rb` file on the list of your
diagrams, or choose **File > Open**. It becomes a new diagram named after the
file, for the database that was detected. See
[Open a diagram](./saving.md#open-a-diagram).

On a self-hosted server, **New diagram** has **Import SQL, DBML or
schema.rb**.

## SQL

These come in:

- tables with their columns, types, defaults and comments
- primary keys, unique keys, indexes and checks
- foreign keys, inside a table or added with `ALTER TABLE`, with their on
  delete and on update actions
- enums, and the schemas of PostgreSQL and SQL Server

These are left out and listed in the log as **Skipped**:

- views, triggers, functions and procedures
- rows (`INSERT` and `COPY`)
- types and domains you defined yourself, other than enums
- row level security policies

These come in changed, with a line in the log:

| In the SQL | In the diagram |
| --- | --- |
| A computed column | A plain column |
| A unique index for some rows (`WHERE`) | A plain index, not unique |
| An index for some rows (`WHERE`) | An index for every row |
| An index with `INCLUDE (...)` | The index without the included columns |
| A partitioned table of MySQL or MariaDB | The table without its partitions |
| `ON UPDATE CURRENT_TIMESTAMP` on a column | The column without it |
| `WITHOUT ROWID` and `STRICT` on SQLite | The table without them |

Lines that only set up the database, such as `SET`, `GRANT` or `CREATE
EXTENSION`, are passed over without a line in the log.

A statement that cannot be read is skipped, and the rest of the file is still
imported.

### Partitioned tables

- **MySQL and MariaDB**: a table with `PARTITION BY` comes in as one table.
  Its partitions are left out, and the log names them.
- **PostgreSQL**: in a file from `pg_dump`, each partition comes in as a table
  of its own.

### Hosted databases

Dumps from Supabase, Neon, PlanetScale and Amazon RDS, and scripts from Azure
SQL, are read like any other. A foreign key to a table the dump does not
have, such as `auth.users` on Supabase, is named in the log.

## DBML

Tables, columns, relationships, enums, indexes, checks, notes, table groups
and records come in. A table's `headercolor` becomes its color, and a sticky
note keeps its text. `database_type` in the `Project` block names the
database.

Blocks that a diagram cannot show, such as `TablePartial` and `DiagramView`,
are skipped and listed in the log. [DBML](../reference/dbml.md) shows how to
write each part, and what is not supported.

## Rails schema.rb

Tables come in with their columns, keys, indexes, checks and enums, with the
types Rails makes on MySQL, MariaDB, PostgreSQL or SQLite. A file cannot be
read as SQL Server.

- `t.timestamps`, `t.references` and the `id` Rails adds become real columns.
- A polymorphic reference brings its two columns and no relationship, since
  it can point to any table.
- Extensions, views and functions are skipped. An index condition (`where:`)
  and `opclass:` are left out, and the index still comes in.

## A diagram file

A `.dbts.json` file brings its tables, relationships, enums, groups and
notes, and they keep their places relative to each other. The name and the
settings of the file are not used. To open the file as it is, use **File >
Open** instead.

A file from a newer version of DBTableSketch cannot be imported.

## From GitHub

Choose **GitHub** in the first step and enter an address:

- **Of a repository**, such as `https://github.com/mastodon/mastodon`. The
  schema file is looked for in the places Rails and Laravel keep it:
  `db/schema.rb`, `db/structure.sql`, `database/schema/mysql-schema.sql` and
  `database/schema/pgsql-schema.sql`. If there are several, you pick one.
- **Of a file**, as you copy it from the browser. This works for any file
  that import reads.

The default branch is used unless the address names another. Only public
repositories work, because nobody signs in. Your browser asks GitHub for the
file itself; a self-hosted server is not involved.
