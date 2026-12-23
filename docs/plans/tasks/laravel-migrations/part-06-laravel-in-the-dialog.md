# Part 6: Laravel in the dialog

## Goal

Choosing Laravel migrations in the export dialog downloads the zip. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 5's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.1 and EX-03.6 (`grep -n`).
3. The files the Code section names.

## Known facts

- Part 3 of `docs/plans/archive/markdown-for-ai/` (or `tasks/`) did the same for another format: the same files change.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests of EX-03.1 and EX-03.6 pass in CI.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
