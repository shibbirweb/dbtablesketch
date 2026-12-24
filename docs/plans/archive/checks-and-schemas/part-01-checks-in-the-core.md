# Part 1: Checks in the core

## Goal

A check follows its columns, a wrong one is listed, and what is imported comes out and runs on every database (CO-20.4 to CO-20.7).

## Read first

1. This plan's README.
2. CO-20 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`) and Check in `docs/plans/06-data-model.md`.
3. The files the Code section names.

## Known facts

- `check.add`, `check.update` and `check.delete` exist for a column's and a table's checks (`operations/index_operations.rs`), and the SQL export and import handle both kinds; no test names a CO-20 criterion yet.
- `enum_casts.rs` changes names inside a default's text: the pattern for changing a name inside an expression, with undo. Quoted names, strings and dollar strings differ by dialect; the scan of the SQL import (`import/sql/statement_splitter.rs`) is in `import.wasm` only, and `core.wasm` cannot hold it.
- SQL Server takes one check in a column's definition, so more become the table's (#982), and the import then has them as table checks.
- Rules are types in a registry (`validation/error_rules.rs`, `warning_rules.rs`), each with its code; the Issues panel's words and the count of codes are tested (EX-12).

## Code

Files: `crates/dbtablesketch-core/src/operations/` (`column_operations.rs`, `check_expressions.rs` new), `validation/`, the import and export where a fixture shows a fault, the TypeScript twins, `packages/core-protocol/fixtures/`, `sql-on-databases.test.ts`.

1. **Renaming a column** (CO-20.6) rewrites its name in every check of its table, in the same undo step: whole names only, bare or in the dialect's quotes, never inside a string, after a dot of another table, or as a function's name. A small reader of its own in the core does it: names, quoted names, strings, everything else. The new name is quoted when the dialect needs it.
2. **Deleting a column** deletes its own checks; a table check that still names it stays and is listed.
3. **Rules** (CO-20.6, CO-20.7): `check_unknown_column` (a warning: a table check names a column the table does not have, found by the same reader, and only when the name was the deleted or renamed column's or stands where nothing else can), `empty_check` and `duplicate_check_name` (errors). A name that could be a function, a keyword or a type is never listed.
4. **Import** (CO-20.5): a fixture for each dialect with an inline check, a named one, a table check and `ALTER TABLE ... ADD CONSTRAINT ... CHECK`, the names and texts as written.
5. **Export** (CO-20.4): a fixture with both kinds, named and not, on every database in the `sql` job, and an `INSERT` that breaks each check is refused there; MariaDB's and MySQL's own words for it differ.

## Steps

1. `git pull` on `feat/checks-and-schemas`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CO-20.4 to CO-20.7 have tests in both cores, and the `sql` job refuses a broken row on every database.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No string inside an expression was changed by a rename.
- Tick this part in README Status and rewrite README Handoff.
