# Part 1: Partial unique indexes

## Goal

`CREATE UNIQUE INDEX ... WHERE ...` imports as a plain index with its name, never as a unique key, in both cores (D2).

## Read first

1. This plan's README.
2. The files the Code section names.

## Known facts

- `createIndex` in `ts-core/import/sql/statement-kinds.ts` (Rust `statement_kinds.rs`, near line 231) reads `WHERE`, warns "it was imported for every row" and adds the index with `kind: "unique"`; `addIndex` turns a one-column unique index into the column's `unique` flag, which makes a foreign key on it one to one and loses the index's name.
- PostgreSQL and SQLite have partial indexes; SQL Server's filtered ones will read the same way.
- The fixture `sqlite-schema/library.sql` holds one: `"open loans" ON loans (isbn) WHERE token IS NOT NULL`. pagila and adventureworks may hold more (`grep -n "WHERE" ` in the SQL fixtures).

## Code

Files: `statement-kinds.ts` and `statement_kinds.rs`; their tests; the payloads in `packages/core-protocol/fixtures/sql-import/` and the exports in `fixtures/export/sql-import/` of the fixtures that hold a partial unique index; `crates/dbtablesketch-core/tests/sql_import_counts.rs`; `sqlite-schema.test.ts`; `CHANGELOG.md`; this README.

1. A unique index with a `WHERE` is added with `kind: "index"`. Its warning: `Index <name> is unique only for rows where <condition>; it was imported as a plain index`. A partial index that is not unique keeps today's warning.
2. Tests, TypeScript and Rust, title `IM-05.1 a unique index over some rows is imported as a plain index`: with one column (no flag, the name kept, a foreign key on it stays many to one) and with two; for PostgreSQL and SQLite SQL.
3. Write the fixtures again with `WRITE_SQL_IMPORT_FIXTURES=1`, then `WRITE_EXPORT_FIXTURES=1`. In the diff only partial unique indexes and the links on their columns may change; the library fixture has 4 indexes then (3 before), and `loans_book` is many to one. Change the counts where a test holds them.
4. CHANGELOG, `[Unreleased]`, Fixed: one line for users.

## Steps

1. `git pull` on `fix/small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the new payloads, and importing an export of the library fixture gives the same schema as before the export.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
