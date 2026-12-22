# Part 2: Columns

## Goal

Every type of each dialect's catalog is a Blueprint column with its length, precision, unsigned, nullable, default, auto increment and comment (EX-03.2).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- Laravel's grammars say what each method makes on each database; `typeString` loses the length on SQLite, `typeBoolean` is `tinyint(1)` on MySQL.
- `rawColumn($column, $definition)` writes any definition in the column's place (D4).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A unit test has a case for every type of each dialect's catalog, in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
