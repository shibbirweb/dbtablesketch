# Part 4: On the real page

## Goal

The import dialog on the real editor shows and does what parts 1 to 3 built, and the 1 MB import keeps its time. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. The files the Code section names.

## Known facts

- `tests/e2e/import-dialog.spec.ts` has the dialog's steps; the import's time budget is `import.milliseconds` in `performance-budgets.json` (1350, worst measured 1224).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and no budget changed.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
