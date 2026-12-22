# Part 3: The SQL writer, run on MariaDB

## Goal

A MariaDB diagram exports with MariaDB's own writer in both cores, and the CI `sql` job runs that export on MariaDB 12.3 (DB-11.2, D4). The app's choices come in part 4.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-11.2.
3. The files the Code section names.

## Known facts

- One writer serves both dialects today: `export/sql/mysql_dialect.rs` (`dialects()` returns MySQL and MariaDB) and `mysql-dialect.ts`. It puts parentheses around every default expression but the current time ones, so `uuid()` is written `(uuid())`.
- MariaDB has no indexes on expressions, which MySQL's writer writes as `((expression))` (verify in MariaDB's `CREATE INDEX` page, and what the export should do instead).
- `sql-on-databases.test.ts` knows `mysql` and `postgresql` and calls the `mysql` client; MariaDB images from 11 on have only `mariadb` and `mariadb-admin` (verify on the image).
- The `sql` job's matrix is in `.github/workflows/ci.yml`; a new entry is a new check, `sql (MariaDB 12.3)`, which the adviser makes required with `scripts/ci/sync-required-checks.ts` once it has passed.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/mariadb-dialect`.
2. Follow the Code section, TypeScript first, the fixtures, then Rust, then the CI matrix.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The export of the part 2 fixture's diagram is the same byte for byte in both cores, writes `uuid` and `inet6` as they are and `DEFAULT uuid()` without quotes or parentheses.
- `sql (MariaDB 12.3)` passes on the head commit and its log shows the DB-11.2 tests ran, not skipped.
- No MySQL or PostgreSQL export fixture changed, and every check on the head commit passes.

## Review before ending

- Read the job's log for the MariaDB entry: the test names and the server version.
- Tick this part in README Status and rewrite README Handoff.
