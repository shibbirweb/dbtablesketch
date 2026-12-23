# Part 3: Detection and import

## Goal

A script of SQL Server or Azure SQL is recognized and imported (DB-15.4 to DB-15.6).

## Read first

1. This plan's README and part 2's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `import/sql/` in both cores: a splitter (`statement_splitter.rs`), tokens (`token_reader.rs`), kinds of statements (`statement_kinds.rs`), `column_definition.rs`, `table_constraint.rs` and `schema_builder.rs`; a `SqlFlavor` per family, `flavor_of_dialect` answers none for SQL Server. SQLite's statements are only tokenized, not parsed by `sqlparser`.
- Detection counts signs in the first 200,000 characters (`dialect_detection.rs`); a sign is a small matcher, no regular expressions in Rust.
- `fixtures/sql-import/` holds what each script of `ts-core/import/sql/fixtures/` gives, written by the TypeScript test; its README has the command.
- Real scripts, fetched 2026-12-23 into `~/prefetch/dbtablesketch/sqlserver-dialect/scripts/`: Microsoft's AdventureWorks (`adventureworks.sql`, 329,368 bytes, 74 lines with `CREATE TABLE`, 434 `GO`, 538 `sp_addextendedproperty`, 6 `CREATE TYPE`, 5 `CREATE SCHEMA`) and Northwind, both from `microsoft/sql-server-samples` with its license beside them (`samples-license.txt`), and Chinook, whose MySQL and PostgreSQL scripts are here already. Count again by reading before a number goes into a test.
- In them: `[Sales].[Store]`, `[Demographics] [XML]([Sales].[StoreSurveySchemaCollection])`, `IDENTITY (1, 1) NOT FOR REPLICATION`, `ROWGUIDCOL`, a named constraint before `DEFAULT`, columns `AS` an expression, types of their own (`[Name] [Name]` with `CREATE TYPE [Name] FROM nvarchar(50)`), `ON [PRIMARY]`, `WITH CHECK ADD CONSTRAINT`.
- The document has `identity` (`{ seed, increment }`) on a column, unused until now; `auto_increment` is what the editor and the catalogs know.

## Code

Files: `import/sql/` of both cores, as above; new `fixtures/sqlserver-scripts/` beside the other scripts with a README of their sources; `fixtures/sql-import/` for what they give; `docs/plans/09-core-interface.md` and `06-data-model.md` where the dialects the import reads are listed; `crates/.../import/mod.rs` stays as it is; this README.

1. **A flavor** `SqlServer`: names in brackets with `]]` inside for `]`, double quotes for names, single quotes for texts with `N'...'`, `--` and nested `/* */` comments, no backslash escapes. Default schema `dbo`. Tokenized, not parsed, as SQLite.
2. **Batches:** a line that is only `GO`, with a number or a comment after it, in any case, ends a statement; statements inside a batch may lack their semicolon, so one also ends before a word that starts one we read (`CREATE`, `ALTER`, `EXEC`, `INSERT`, `SET`, `USE`, `PRINT`, `IF`, `DROP`), only at the start of a line and outside parentheses. Procedures, functions, triggers and views run to their `GO`.
3. **Tables** (DB-15.4): columns with types of one or two names, `max` in lower case, `IDENTITY(seed, increment)` into `identity` and `auto_increment` (D14), `NOT FOR REPLICATION`, `ROWGUIDCOL`, `COLLATE`, `SPARSE` read past; `CONSTRAINT [x] DEFAULT (...)` with the outer parentheses taken off as the server adds them; checks, on the column when written there; computed columns with their expression, `PERSISTED` too, as the other flavors keep theirs, a warning when they cannot; `PRIMARY KEY CLUSTERED ([a] ASC)` with `WITH (...) ON [PRIMARY]`, unique constraints, table checks.
   `ALTER TABLE ... WITH CHECK ADD` constraints of every kind, `ADD DEFAULT (...) FOR [column]`, `CHECK CONSTRAINT` read past; `CREATE UNIQUE NONCLUSTERED INDEX` with `INCLUDE` and `WHERE` as the other flavors do with theirs (a warning, D2 of `archive/small-fixes/` for a unique one).
4. **Comments:** `sp_addextendedproperty` with `MS_Description`, by position and by name (`@name=N'...'`), `EXEC` or `EXECUTE`, with `sys.` or not; on a table, a column, a schema, and those of anything else read past without a log line.
5. **Types of the script's own** (`CREATE TYPE x FROM nvarchar(50) NOT NULL`): columns get the type behind it, with a line in the log once per type (D15). A table type is skipped.
6. **The log:** `SET`, `USE`, `PRINT`, `GRANT`, `ALTER DATABASE` and `IF EXISTS ... DROP` pass without a line, as session settings do elsewhere; procedures, views, triggers, functions, `INSERT` and `BULK INSERT` are skipped with their line.
7. **Detection** (DB-15.6): signs `NVARCHAR`, `IDENTITY(`, a `GO` line, names in brackets after `CREATE TABLE` or a dot, `UNIQUEIDENTIFIER`, `DATETIME2`, `NONCLUSTERED`, `SET ANSI_NULLS`, `sp_addextendedproperty`. `NVARCHAR` alone is MySQL's and SQLite's too: decide by counts, and test that no script of the other dialects changes its answer. SQL Server's `[a]` against a PostgreSQL array (`text[]`, `ARRAY[1]`).
8. **Azure SQL** (DB-15.5): a script of our own in the form its Generate Scripts writes (no `ON [PRIMARY]`, no `USE`, `WITH (STATISTICS_NORECOMPUTE = OFF, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF)`), from Microsoft's pages; say in the fixture's README that it was written by us and is not a server's output (verify).
9. **Tests**, titles by criterion, from shared fixtures: AdventureWorks and Chinook whole, with the counts of tables, keys, indexes and comments taken from the script, no table skipped (D16); a Generate Scripts script of our own with everything DB-15.4 names; Azure; detection of all of them and of every script here; one small case per form of points 2 to 6; a file in UTF-16 with its byte order mark, which SQL Server Management Studio saves by default: read it, or refuse it with a sentence that says how to save it, and say in Handoff which.
10. **Size and time:** `import.wasm` has 820,000 and stood at 741,496; the 1 MB import keeps its budget. Detection is in `core.wasm` (385,105 of 400,000): keep it small.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both scripts import without a skipped table, in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
