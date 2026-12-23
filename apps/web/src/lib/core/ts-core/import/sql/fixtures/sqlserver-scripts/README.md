# SQL Server scripts (DB-15.4 to DB-15.6)

Scripts for SQL Server and Azure SQL, read by
`../../../sqlserver-scripts.test.ts` and the shared SQL fixture tests of
both cores. They are kept byte for byte (`.gitattributes`), with the line
ends they came with.

| File | What it is |
| --- | --- |
| `adventureworks.sql` | Microsoft's own script of the AdventureWorks sample database, whole and unchanged |
| `chinook.sql` | The SQL Server script of the Chinook sample database, whole, with its rows |
| `generate-scripts.sql` | Written for this project in the form of Generate Scripts in SQL Server Management Studio |
| `azure-sql.sql` | Written for this project in the form that tool has for Azure SQL Database |

## `adventureworks.sql`

- Source: `instawdb.sql` in the AdventureWorks folder of
  https://github.com/microsoft/sql-server-samples, fetched on 2026-12-23
  (the script says "Updated: November 14, 2025").
- License: MIT, Copyright (c) Microsoft Corporation, in
  `adventureworks-license.txt`.
- It has no rows: it loads them from CSV files with `BULK INSERT`.
- It has Windows line ends and a byte order mark, runs in `sqlcmd` mode
  (`:setvar`), and comments its tables with `sp_addextendedproperty` by
  position.
- The expected counts were counted from the script with regular
  expressions, not taken from the importer: 71 `CREATE TABLE`, 486 columns
  (10 of them computed), 90 foreign keys, 71 primary keys (23 of several
  columns), 57 unique indexes on tables (50 of one column, one of which
  repeats a `UNIQUE` in its table), 36 plain and 3 full-text indexes, 89
  checks, 152 defaults, 39 identities, 6 types of its own, and 5 comments
  of schemas besides `dbo`, 69 of tables and 461 of columns.

## `chinook.sql`

- Source: Chinook Database version 1.4.5, `Chinook_SqlServer.sql` from
  https://github.com/lerocha/chinook-database, fetched on 2026-12-23.
- License: MIT, Copyright (c) 2008-2024 Luis Rocha, in
  `chinook-license.md`.
- Its tables, columns, foreign keys and indexes are those of the MySQL and
  PostgreSQL dumps in `../real-dumps/chinook/`.

## `generate-scripts.sql` and `azure-sql.sql`

- Written by hand on 2026-12-23. They are not the output of a server or of
  the tool, so the exact spelling is not proven (verify): compare them with
  a real one when a server is at hand.
- `generate-scripts.sql` holds what DB-15.4 names, and what is easily read
  wrong: `]]`, `;` and `GO` in a name, a text over two lines, a filtered
  unique index, a table type, computed columns with and without a type.
- `azure-sql.sql` has no `USE` and no `ON [PRIMARY]`, fewer options in
  `WITH`, and a table with system versioning.
- No license file is needed: the schemas are made up for this project.
