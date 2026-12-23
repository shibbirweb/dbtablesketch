# Part 2: Our own files

## Goal

A `.dbts.json` file imports into a diagram that has objects: new ids, every reference whole, clashes of groups and enums handled, types converted to the diagram's dialect, its own layout kept (IM-11.1 to IM-11.5).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, IM-11 and IM-03 (`grep -n`).
3. The files the Code section names.

## Known facts

- `JsonImporter` reads the whole file; the paste gives new ids. The dialect conversion is `dialect-conversion/` and `dialect_conversion/` (DB-14).
- The file format's older versions have fixtures in `packages/file-format/fixtures/`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every criterion of IM-11 has a test in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
