# Part 4: SQL writer on SQL Server

## Goal

SQL Server's SQL is written for every object kind and imports back the same (DB-15.7 but for its run on a server, D21); MySQL and MariaDB get nothing they refuse (D6).

## Read first

1. This plan's README and part 3's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `SqlDialect` (`export/sql/sql_dialect.rs`, `sql-dialect.ts`) has a method for each thing dialects differ in, with defaults for what only one does; a dialect is one type in `SQL_DIALECTS`. The shared writer (`write_sql.rs`, `write-sql.ts`) asks these and never the dialect's name.
- `archive/sqlite-dialect/part-04-sql-writer-on-sqlite.md` is the same work for SQLite, `sqlite-hard-cases.ts` its document with every object kind.
- `sqlserver_reserved_words.rs` is there. Boolean defaults are `true` and `false` in the document; `bit` takes 1 and 0.
- `export/laravel/refused_by_database.rs` (`refused-by-database.ts`) has the rules of D6 and takes the two facts from the Laravel dialect.
- `core.wasm` was at 385,272 of 400,000 bytes after part 3; the writer goes there.
- No SQL Server is started in this part, here or in CI: `ACCEPT_EULA` appears nowhere (D5).

## Code

0. **From part 3's Handoff:** take the filter on `sqlserver` out of `export-fixtures.test.ts` and `tests/export_fixtures.rs` (19 and 38 files then) and correct `fixtures/export/README.md`; add SQL Server to `sqlExportDatabases` of the website's facts, which its test compares with the writers.

Files: `export/sql/` of both cores, new `sqlserver_dialect.rs` and `sqlserver-dialect.ts`; new `ts-core/export/sqlserver-hard-cases.ts` and `sqlserver-sql.test.ts`; `export/refused-by-database.ts` and `refused_by_database.rs` moved out of `laravel/`; the export and online shop fixtures; this README.

1. **SQL Server's dialect**, everything from Microsoft's pages, the page named beside what is not plain:
   - names always in brackets, `]` doubled, at most 128 characters; texts as `N'...'`;
   - types with their params, `max` as the word; no `unsigned`; an enum that is still on a column as `nvarchar(255)` with its check, an array `nvarchar(max)`;
   - `IDENTITY(seed, increment)` from `identity`, else `(1,1)`, for a counting column of a type that may count; a `decimal` only with scale 0. One identity a table: the others lose it, with a `--` line that says so;
   - defaults: `true` and `false` as 1 and 0 on `bit`, expressions in parentheses;
   - primary and unique keys as named constraints, `CREATE [UNIQUE] INDEX` after the table; a unique key over a column that may be null is one row with null there: a unique index `WHERE ... IS NOT NULL` says what the other databases mean (D23);
   - so that this index comes back, the import reads a filtered unique index of SQL Server whose condition says only that each of its own columns `IS NOT NULL` as a unique key without a warning (D24); any other condition as before;
   - foreign keys at the end; `RESTRICT` as `NO ACTION`; checks; computed columns as the document keeps them;
   - `CREATE SCHEMA` alone in its batch: `GO` lines after each schema and at the end, and where a statement needs a batch of its own; `dbo` for the default schema is not written;
   - comments as `EXEC sys.sp_addextendedproperty` with `MS_Description` for tables and columns, the schema `dbo` named there; index comments the same way;
   - `DROP TABLE IF EXISTS` with the foreign keys dropped first, since a referenced table cannot go; `BEGIN TRANSACTION;` and `COMMIT;` for `wrap_in_transaction`, with `SET XACT_ABORT ON`;
   - sample rows: `SET IDENTITY_INSERT ... ON` around a table whose key counts, at most 1,000 rows an `INSERT`, rows that point to later tables by `NOCHECK CONSTRAINT` and back `WITH CHECK CHECK`.
2. **D6:** the two rules move to `export/` and take their two facts from `SqlDialect`, which Laravel's dialect then asks as well: MySQL and MariaDB write `enum()` without values as `varchar(255)` and leave `SET NULL` out on a column that is never null, each with a `--` line above the table. The other dialects' text does not change by a byte.
3. **Tests**, both cores with the same text:
   - `DB-15.7 every object is written the way SQL Server takes it`: the hard cases whole, with every option on;
   - `DB-15.7 the export imports back with the same schema`: the hard cases, AdventureWorks and the online shop as SQL Server, exported, detected as SQL Server and imported again, equal but for ids, layout and the log. What the import itself loses the first time (Handoff) is lost before the comparison: compare the document that was exported with the one that came back;
   - `EX-02.2 ...` for D6 with the online shop on MySQL and MariaDB, which run in the `sql` job as they do now;
   - the message for a dialect that cannot be written: none is left, so its tests go or take a dialect no writer has.
4. **For the run on a server later** (D21): `database-under-test.ts` and `sql-on-databases.test.ts` take `sqlserver` with `sqlcmd`'s command, skipped without a container as the others are; `ci.yml` stays as it is. List in Handoff every statement nobody has run (verify).
5. **Size** (D22): build the modules after point 1 and again at the end. If `core.wasm` passes 396,000, stop and end the part as blocked with the numbers: the adviser decides where the writer goes.
6. No CHANGELOG line for SQL Server: part 5 adds it. One under Fixed for D6.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores write the same text, and it imports back the same.
- The `sql` job passes with MySQL's and MariaDB's changed text.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
