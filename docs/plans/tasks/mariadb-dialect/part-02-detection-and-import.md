# Part 2: Detection and import

## Goal

SQL from `mariadb-dump` is detected as MariaDB and imports with its own types and defaults (DB-02.3, DB-11.3); other MySQL style SQL is still detected as MySQL. The writer comes in part 3.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-02.3, DB-08.1 and DB-11.3.
3. The files the Code section names.

## Known facts

- Detection scores MySQL's signs against PostgreSQL's (`import/sql/dialect_detection.rs`, `sql-importer.ts`) and answers a flavor; MariaDB is read with the MySQL flavor. `mariadb dump` counts as a MySQL sign today, and `uuid` as a PostgreSQL sign.
- Both splitters already read the inside of `/*M!100100 ... */`.
- `mariadb-dump` starts its output with a sandbox mode command (its documentation page, read 2026-12-22); the fixture must hold that first line as the tool writes it.
- 13 SQL fixtures are listed in `packages/core-protocol/fixtures/sql-statements/statement-lines.json`; four Rust tests and three TypeScript tests read that list.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/mariadb-dialect`.
2. Follow the Code section, TypeScript first, the fixtures, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A `mariadb-dump` fixture with `uuid` and `inet6` columns, `/*M!` comments and `DEFAULT uuid()` is detected as MariaDB and imports in both cores with the same result, no warnings about those columns, and the types and default kept.
- Every existing SQL fixture is still detected as the dialect it was.
- Every check on the head commit passes.

## Review before ending

- Compare the fixture's columns with the imported ones by hand for one table.
- Tick this part in README Status and rewrite README Handoff.
