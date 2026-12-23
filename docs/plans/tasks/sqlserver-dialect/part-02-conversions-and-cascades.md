# Part 2: Conversions and cascades

## Goal

A diagram changes its dialect to and from SQL Server, and two cascading paths to one table are an error there (DB-15.9, DB-15.8).

## Read first

1. This plan's README and part 1's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `dialect-conversion/dialect-conversions.ts` (`conversions.rs`) has a list per pair, with flags such as `dropsUnsigned` and `valuesBecomeChecks`.
- Validation rules are entries in a registry (`validation/`), errors first.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every pair with SQL Server converts, from a shared fixture.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
