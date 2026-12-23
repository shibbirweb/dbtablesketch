# Part 3: Tables without columns on SQLite

## Goal

SQLite's SQL export leaves a table without columns out, with a `--` line in its place, as MySQL, MariaDB and SQL Server do.

## Read first

1. This plan's README and part 2's Handoff.
2. The files the Code section names.

## Known facts

- SQL Server's part 4 (`sqlserver-dialect`, D31) has the rule for the three others in `export/refused-by-database.ts` and `refused_by_database.rs`; the facts come from `SqlDialect`. PostgreSQL takes such a table.
- The online shop has one such table, so its SQLite SQL changes. The `sql (SQLite 3)` job runs it.
- #913 is merged and in this branch. The fact is `createsTablesWithoutColumns` of `SqlDialect` (`sql-dialect.ts`, `sql_dialect.rs`); `refused-by-database.ts` asks it.
- Laravel's exporter has a fact of its own, `takesTablesWithoutColumns`, false for SQLite already.

## Code

Files: `sqlite-dialect.ts` and `sqlite_dialect.rs`; the shared export fixtures of SQLite; the Laravel fixtures only if they ask the same fact; `CHANGELOG.md`; this README.

1. SQLite's dialect answers the fact as MySQL's does. A relationship or sample rows of the table go with it, as the rule has them.
2. Rewrite the export fixtures with their own command; only SQLite's text of diagrams with such a table changes. Look at the diff.
3. Laravel's migrations for SQLite ask the same fact: see what they give for the table today and that the `sql` job still migrates them.
4. Tests, both cores: `EX-02.2` for SQLite's line and the missing table; PostgreSQL still writes it.
5. **CHANGELOG**, Fixed: one line, or SQLite added to the line SQL Server's part 4 wrote.

## Steps

1. `git pull` on `fix/more-small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SQLite's `sql` job runs the online shop's export with no statement refused.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
