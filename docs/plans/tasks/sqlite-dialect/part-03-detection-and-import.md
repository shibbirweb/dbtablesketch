# Part 3: Detection and import

## Goal

SQL with SQLite's signs is detected as SQLite (DB-10.7), and the `.schema` output of `sqlite3` imports with its types, keys, indexes and auto increment as they were (DB-10.6, DB-10.4).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.4, DB-10.6, DB-10.7, and `03-import-export.md`, IM-04.1.
3. The files the Code section names.

## Known facts

- Both importers read by flavor, MySQL's or PostgreSQL's (`import/sql/sql-statements.ts`, `import/sql/mod.rs`); SQLite needs one of its own. sqlparser 0.64.0 has a SQLite dialect.
- `sqlite3 .schema` (3.51.0) writes `CREATE TABLE IF NOT EXISTS "a b" (...)`, keeps `[x y]` and backtick names as typed, writes `CREATE TABLE sqlite_sequence(name,seq);`, `WITHOUT ROWID` and `STRICT` after the closing parenthesis, and a comment after a view (`/* v("1") */`).
- A trigger's body holds semicolons between `BEGIN` and `END;`, so the splitter must keep `CREATE TRIGGER` whole.
- `AUTOINCREMENT` may also stand in a table's key line: `PRIMARY KEY (id AUTOINCREMENT)`. A column may have no type.
- A backtick is a MySQL sign today, so SQLite's signs must win over it.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The `.schema` fixture imports without an error in both cores, `sqlite_` tables skipped, `WITHOUT ROWID` and `STRICT` listed as not kept.
- No existing SQL fixture changes its detected dialect.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
