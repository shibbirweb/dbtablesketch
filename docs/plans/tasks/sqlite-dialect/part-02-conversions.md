# Part 2: Conversions to and from SQLite

## Goal

`dialect.change` converts MySQL, MariaDB and PostgreSQL diagrams to SQLite and back (DB-10.8): names SQLite reads by affinity stay, the rest go through their family, enums become `text` with a check, `unsigned` goes, and every column changed that way is reported for the Issues panel.

## Read first

1. This plan's README (D5 to D8) and part 1's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.8, DB-14.1 and DB-14.2.
3. The files the Code section names.

## Known facts

- The registry is `dialect-conversion/dialect-conversions.ts` and `dialect_conversion/conversions.rs`; the walk is `change-dialect.ts` and `change_dialect.rs`. Nothing there touches `unsigned`, `auto_increment` or `checks` yet.
- The report gives `old_type` and `new_type` as text, and the Issues panel writes "changed from ... to ...", so a column that loses only `unsigned` needs the word in `old_type`.
- A named enum's values are copied into the column for dialects without named enums, then the enum is removed.
- `change-dialect.test.ts` and `editing/tests.rs` assert that SQLite is `unsupported`; SQL Server takes that role.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- For every type in the MySQL, MariaDB and PostgreSQL catalogs, a test shows the converted name's affinity suits the type's family (D5).
- The DB-10.8 tests pass in both cores, one undo step included.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
