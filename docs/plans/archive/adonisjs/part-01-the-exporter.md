# Part 1: The exporter

## Goal

The core writes AdonisJS migrations for every dialect.

## Read first

1. This plan's README.
2. EX-05 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), the Handoff of `docs/plans/archive/laravel-migrations/README.md`.
3. The files the Code section names.

## Known facts

- Laravel's exporter orders tables, puts the keys of a cycle into a last file, writes a zip with fixed times and says what is lost; `export.wasm` has about 6,400 bytes of its budget left (243,921 of 250,360), which may rise by D11's rule.

## Code

Files: `crates/dbtablesketch-core/src/export/adonisjs/` (new), `export/mod.rs`, the shared parts of `export/laravel/`, `packages/core-protocol/fixtures/export/`.

1. **The files**: names with the form of the timestamp the generator writes, the class, `up` and `down`, for each version as its stub is.
2. **Columns** from one table of types for each dialect; `specificType` for the rest; a case for every type of the catalogs.
3. **Keys, indexes, enums, comments, defaults**, cycles in a last file, scopes.
4. **Tests**: golden zips of the online shop in each dialect, the cycle fixture and the hard cases Laravel's has.

## Steps

1. `git pull` on `feat/adonisjs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-05.1, EX-05.3, EX-05.4 and EX-05.6 have Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The files are valid TypeScript, checked by a type check in the next part.
- Tick this part in README Status and rewrite README Handoff.
