# Part 2: The id key on SQLite

## Goal

On a SQLite diagram, the Issues panel's Add an id primary key adds an `integer` key that counts up, as the id template does.

## Read first

1. This plan's README and part 1's Handoff.
2. The files the Code section names.

## Known facts

- `primaryKeyOperations(table, newColumnId)` in `features/issues/issue-fixes.ts` adds a `uuid` on every dialect; the id template on SQLite is `integer`, primary key, auto increment (`features/tables-panel/column-templates.ts`, `templateColumns("id", "sqlite")`).
- When a column loses the primary key on SQLite, its auto increment goes in the same step (`stopCountingOperations` in `features/tables-panel/sqlite-rules.ts`).

## Code

Files, under `apps/web/src/lib/`: `features/issues/issue-fixes.ts` and its test, the caller that has the dialect (`grep -rn "primaryKeyOperations" .`); `CHANGELOG.md`; this README.

1. `primaryKeyOperations(table, newColumnId, dialect)`: for `sqlite` the column is `integer` without params, primary key, not null, `auto_increment: true`, and the columns that lose the key stop counting through `stopCountingOperations`. Every other dialect gives exactly today's operations. Change the comment above `primaryKeyColumnName`.
2. The text of the fix's button and message says nothing of the type: check, and leave them.
3. Tests in `issue-fixes.test.ts`, titles with `EX-12.5`: SQLite's column; a SQLite table whose old key counted; PostgreSQL and MySQL unchanged.
4. CHANGELOG, `[Unreleased]`, Fixed: one line for users.

## Steps

1. `git pull` on `fix/small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The tests pass and the other dialects' operations are unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
