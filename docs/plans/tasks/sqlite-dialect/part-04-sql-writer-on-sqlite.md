# Part 4: The SQL writer, run on SQLite

## Goal

SQL export writes SQLite's own SQL (DB-10.5, DB-10.4): keys, foreign keys and checks inside `CREATE TABLE`, `INTEGER PRIMARY KEY AUTOINCREMENT`, indexes as `CREATE INDEX`, comments as `--` lines, proven in `sqlite3` in the CI `sql` job.

## Read first

1. This plan's README (D9, D10) and part 3's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.4 and DB-10.5.
3. The files the Code section names.

## Known facts

- The writer is `export/sql/write-sql.ts` and `write_sql.rs`, with one `SqlDialect` per dialect. It writes the primary key as a table line and foreign keys as `ALTER TABLE` at the end.
- `~/prefetch/dbtablesketch/sqlite-dialect/writer-probe.sql` is a hand-written script in the form this part writes. In `sqlite3` 3.51.0 it runs twice in a row with exit code 0, and with `PRAGMA foreign_keys = ON` a row naming a missing member then fails with `FOREIGN KEY constraint failed` and exit code 1 (2026-12-23).
- Refused (3.51.0): `AUTOINCREMENT` on `bigint` or `integer(11)`; a type with a word parameter (`vector(3, float32)`) or three parameters; the bare type `set` (a reserved word; `"set"` is taken); an index name used twice, in any case, or equal to a table's name; `CREATE TABLE a ()`.
- Taken: `"my-type"(3, 4)`; a foreign key to a table created later; constraint names used twice; two checks on a column, named or not.
- GitHub's Ubuntu 24.04 runner has `sqlite3` 3.45.1, so the job needs no container for SQLite.

## Code

Paths: `ts-core/` is `apps/web/src/lib/core/ts-core/`, `core/` is `crates/dbtablesketch-core/`. TypeScript first; Rust gives the same bytes.

1. New fields on `SqlDialect` (Rust: trait methods), with today's behavior as the value for the three existing dialects. The shared writer asks these, never the dialect's name:
   - `foreignKeysInTable`: a table's foreign keys are lines of its `CREATE TABLE`, after the checks, in document order. `foreignKeyStatement` splits into the clause (`[CONSTRAINT n ]FOREIGN KEY (...) REFERENCES ...`) and the `ALTER TABLE` around it. The many-to-many comment lines stay in the last block.
   - `keyInColumn(column)`: what a column that is the whole primary key writes in place of its type, `NOT NULL`, counter and key line, or null.
   - `uniqueKeysInTable`: a unique index without an expression part is the line `[CONSTRAINT n ]UNIQUE (parts)`; without a name it stays unnamed. One with an expression stays `CREATE UNIQUE INDEX`.
   - `valuesBecomeChecks`: an `enum` column with values, or one using a named enum, is written `text` with `CHECK ("status" IN (...))` after its own checks; a `set` is `text` without one.
   - `commentLines`: comments are `--` lines, one per line of the comment, above what they describe: a table's above `CREATE TABLE`, a column's above its line inside it (indented with it), an index's above `CREATE INDEX`; for a unique key in the table, above its line. `include_comments: false` leaves out all of them; today it keeps index comments, so for SQLite skip those too, without changing the other dialects.
   - `indexNamesAreGlobal`: D10. Names are given in document order, compared in lower case against every table name and every index name already written; a taken one gets `_2`, `_3` and so on.
   - `foreignKeySwitch`: the lines around a script with rows or DROP statements (D9), `PRAGMA foreign_keys = OFF;` first after the header, before `BEGIN;`, and `PRAGMA foreign_keys = ON;` last, after `COMMIT;`. Null for the others; MySQL's own drop lines stay as they are.
2. `ts-core/export/sql/sqlite-dialect.ts` and `core/src/export/sql/sqlite_dialect.rs`, added to both registries:
   - Every name in double quotes, `"` doubled. Text in single quotes, `'` doubled. `maximumNameLength` 64, as MySQL's: SQLite has no limit of its own.
   - `keyInColumn` (D17): `INTEGER PRIMARY KEY AUTOINCREMENT` when the column counts and its type has integer affinity (`sqliteAffinity`), `INTEGER PRIMARY KEY` when it does not count and its type is exactly `integer` without params, else null. Defaults and `UNIQUE` are not written then; checks are. Any other counting column writes no counter and keeps its default.
   - `columnType`: `text` for an array. Otherwise the name as it is when each of its words is plain (`/^[a-z_][a-z0-9_$]*$/i`) and none is a word SQLite reserves, else the whole name in double quotes. The word list is `values-check.ts`'s; move it to a file both import. Params only when there are one or two and all are numbers. `unsigned` is never written.
   - Defaults: an expression in parentheses, but `CURRENT_TIMESTAMP`, `CURRENT_DATE` and `CURRENT_TIME` (any case) bare; the rest as PostgreSQL writes them.
   - `namesPrimaryKeys` true. An index's method is not written. No prefix lengths. Expression parts in parentheses. `dropTables`: one `DROP TABLE IF EXISTS` per table, since SQLite takes one name. `hasTransactionalDdl` true.
3. The message for a dialect that cannot be written becomes "SQL export writes MySQL, MariaDB, PostgreSQL and SQLite for now, not sqlserver"; the tests that used `sqlite` for it (`export.test.ts` near line 404, `export/sql/tests.rs` near line 1137) take `sqlserver`.
4. `ts-core/export/sqlite-hard-cases.ts`, built as `mariadb-hard-cases.ts` is: a diagram with every object kind. A counting `integer` key, a plain `integer` key, a `text` key and a named composite one; foreign keys to a later table, to the table itself and of two columns, each with other actions, one named; a unique column, a unique key of two columns, a unique index on an expression; two indexes of one name in two tables, and one named as a table; checks alone, named and in pairs; an enum column whose value holds a quote; a `set` and an array; each kind of default; a type name with a hyphen, one named `set` without values, and `vector` with a word parameter; comments of two lines on a table, a column and an index; a many-to-many line; sample rows that point to a later table.
5. Tests in `ts-core/export/sqlite-sql.test.ts`, and in Rust with the TypeScript text as a constant, as for MariaDB:
   - `DB-10.5 every object is written the way SQLite takes it`: the whole text of the hard cases with `toBe`, with every option on; no `ALTER TABLE` in it.
   - `DB-10.4 the key exports as INTEGER PRIMARY KEY, with AUTOINCREMENT when it counts`, and importing the export gives the flags back.
   - `DB-10.5 the export imports back with the same schema`: the library fixture opened, exported, imported again: the same payload but for ids, layout and the import log. Detection must say `sqlite`.
6. Fixtures: remove part 3's pass over `sqlite` in `export-fixtures.test.ts` and `export_fixtures.rs` (28 becomes 30, transaction on for SQLite as for PostgreSQL), then `WRITE_EXPORT_FIXTURES=1`. Only `export/sql-import/sqlite-schema-library.sql.json` may be new or changed, besides the README.
7. `sql-on-databases.test.ts`: `ExportDialect` gets `sqlite`, with the fixtures `library_sqlite` and `hard_cases_sqlite` (with rows). For SQLite the client is `sqlite3 -bail :memory:` on this machine, not `docker exec`, and the script starts with `PRAGMA foreign_keys = ON;`; the tests run when `SQL_DATABASE_DIALECT` is `sqlite` though no container is named. Titles start with `DB-10.5`; `wrap_in_transaction` is on as for PostgreSQL. After the script, `PRAGMA foreign_key_check;` prints nothing. One more test, SQLite only: `DB-10.5 a row breaking a foreign key is refused`, which expects exit code 1 and `FOREIGN KEY constraint failed`. Run them here first: `SQL_DATABASE_DIALECT=sqlite SQL_DATABASE_NAME=SQLite bunx --bun vitest run src/lib/core/ts-core/export/sql-on-databases.test.ts`.
8. `.github/workflows/ci.yml`, job `sql`: a matrix entry `name: SQLite 3`, `dialect: sqlite`, `image: ""`, `health: ""`. GitHub starts no service whose image is an empty string (its workflow syntax reference). A step prints `sqlite3 --version` for that entry. The job's comment names SQLite and DB-10.5. Do not run `sync-required-checks.ts`; the adviser does.
9. The app's export list and the website's facts wait for part 5; no CHANGELOG line.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The CI log shows the fixture with every object kind run in `sqlite3` with `PRAGMA foreign_keys = ON`, and a row breaking a foreign key refused.
- The export imports back with the same schema (auto increment included).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
