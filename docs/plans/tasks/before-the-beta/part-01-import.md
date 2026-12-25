# Part 1: Import

## Goal

An import loses nothing without saying so.

## Read first

1. This plan's README.
2. Issue #1050 (`gh issue view 1050 --comments`).
3. IM-07 and IM-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/import/sql/index_on_only_pre_pass.rs` and `generated_column_pre_pass.rs` take out what the SQL parser cannot read before it sees it: the pattern for `PARTITION BY`.
- `mysqldump` writes it as `/*!50100 PARTITION BY RANGE (...) (PARTITION p0 VALUES LESS THAN (...) ENGINE = InnoDB, ...) */`; MariaDB without the comment.
- `crates/dbtablesketch-core/src/import/sql/table_constraint.rs` reads an index's options and passes over `INCLUDE`; `clashing_candidates` in `crates/dbtablesketch-core/src/import/import_requests.rs` lists groups and enums only for files of our own.

## Code

Files: `crates/dbtablesketch-core/src/import/sql/partition_pre_pass.rs` (new), `mod.rs`, `table_constraint.rs`, `crates/dbtablesketch-core/src/import/import_requests.rs`, fixtures, `docs/wiki/editor/import.md`.

1. **`PARTITION BY`** of MySQL and MariaDB, with and without the version comment, by range, list, hash and key, with subpartitions: the table comes in, one line in the log with its place in the text. The brackets are counted on tokens, not on text, since a value may hold a bracket in a string.
2. **`INCLUDE (...)`** on PostgreSQL and SQL Server: the index comes in and the log names the columns left out.
3. **DBML groups** whose name is taken are a clash as in a diagram file; a text without groups shows no new question.
4. **A real dump** of a partitioned table, made by `mysqldump` 8.4 in CI's `sql` job if a step there can do it cheaply, else a fixture with its source named.

## Steps

1. `git pull` on `feat/before-the-beta`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each of the three has a fixture that failed before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The other fixtures' logs did not change.
- Tick this part in README Status and rewrite README Handoff.
