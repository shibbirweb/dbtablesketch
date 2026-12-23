# Part 2: Tables and columns

## Goal

The calls become tables with their keys and columns, in the types of the diagram's database (IM-10.2 to IM-10.4).

## Read first

1. This plan's README and part 1's Handoff.
2. IM-10 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Rails gives a table a `bigint` key `id` unless told otherwise.
- `import/sql/schema_builder.rs` shows what a parsed schema needs.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every row of the type table has a test for every dialect.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
