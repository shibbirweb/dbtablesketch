# Part 3: One block beside the tables

## Goal

An import lands as one block beside the tables it links to, laid out by its relationships, over nothing that is there (CV-06.1 to CV-06.3).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, CV-06, CV-05.2 and IM-05.6 in `03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `position_beside` puts an import right of everything today; SQL comes on a near-square grid (`importLayout`).
- Reset all positions is `auto-layout.ts` and `tools/auto_layout.rs`, `tidy_layout.rs`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every criterion of CV-06 has a test in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
