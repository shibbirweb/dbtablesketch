# Part 3: Detection and import

## Goal

A script of SQL Server or Azure SQL is recognized and imported (DB-15.4 to DB-15.6).

## Read first

1. This plan's README and part 2's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- SQL is read by `sqlparser` behind our own statement splitter (`import/sql/`), a flavor per dialect; `flavor_of_dialect` answers none for SQL Server.
- Fixtures need a source whose license allows them here, or are written by us in the tool's form.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both scripts import without a skipped table, in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
