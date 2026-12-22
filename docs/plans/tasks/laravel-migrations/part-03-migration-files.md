# Part 3: The migration files

## Goal

The exporter `laravel` writes the files of EX-03.1, EX-03.3, EX-03.4 and EX-03.6, byte for byte the same in both cores.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03 (`grep -n`).
3. The files the Code section names.

## Known facts

- The online shop in four dialects is in `packages/core-protocol/fixtures/online-shop/`.
- `Schema::disableForeignKeyConstraints()` and `Schema::enableForeignKeyConstraints()` switch the checks.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The golden zips of the online shop in four dialects and of the hard cases are the same in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
