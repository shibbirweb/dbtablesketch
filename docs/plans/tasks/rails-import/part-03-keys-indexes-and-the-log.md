# Part 3: Keys, indexes and the log

## Goal

Foreign keys, indexes, enums and the log are complete, the format is detected, and Mastodon's file imports (IM-10.1, IM-10.5 to IM-10.7).

## Read first

1. This plan's README and part 2's Handoff.
2. IM-10 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Foreign keys to a table outside the file go into `outside_foreign_keys`, which link to the canvas (IM-13).
- Mastodon's file and license wait in the prefetch folder (Base).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Mastodon's file gives 123 tables and the counts of its lines.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
