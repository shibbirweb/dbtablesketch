# Part 4: The SQL writer, run on SQLite

## Goal

SQL export writes SQLite's own SQL (DB-10.5, DB-10.4): keys, foreign keys and checks inside `CREATE TABLE`, `INTEGER PRIMARY KEY AUTOINCREMENT`, indexes as `CREATE INDEX`, comments as `--` lines, proven in `sqlite3` in the CI `sql` job.

## Read first

1. This plan's README (D9, D10) and part 3's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.4 and DB-10.5.
3. The files the Code section names.

## Known facts

- The writer is `export/sql/write-sql.ts` and `write_sql.rs`, with one entry per dialect. It writes the primary key as a table line and foreign keys as `ALTER TABLE`.
- SQLite 3.51.0 (probed 2026-12-22): takes a foreign key to a table created later; refuses `enum('x','y')`, `DEFAULT now()`, an index name used twice or equal to a table's name, and `CREATE TABLE a ()`; takes expression, descending and partial indexes, `TRUE`, `varchar(255)`, `int unsigned` and `text[]` as type names.
- DDL runs inside a transaction in SQLite, so `wrap_in_transaction` is allowed.

## Code

To be written just before this part starts.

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
