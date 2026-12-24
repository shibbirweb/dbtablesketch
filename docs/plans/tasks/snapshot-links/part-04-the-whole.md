# Part 4: The whole

## Goal

Everything that waited for snapshot links is finished, and the task is ready to merge.

## Read first

1. This plan's README and part 3's Handoff.
2. PG-05 and PG-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), CM-11.2 in `docs/plans/acceptance/04-code-mode.md`.
3. The files the Code section names.

## Known facts

- CM-11.2's message for a DBML link that is too long offers a snapshot link once there is one; code mode may be merged by then or not.
- Code mode and the docs view are both on `develop` and merged into this branch, so CM-11.2 is built here, not left.
- Part 3's new end-to-end tests have never run before its last push: read `tests/server/playground-snapshots.spec.ts`, `tests/e2e/snapshot-view-preview.spec.ts` and DM-09.1 in the check runs first.
- All JavaScript is at 818,186 of 820,000 bytes: make what this part adds small and load it when it is used, then raise the total by as little as it needs, with the numbers in Handoff.
- This is the last part: it waits for every check on the head commit, CodeQL too, before `gh pr ready`.
- PG-01.5, PG-02.3 and SH-01.9 were waiting for snapshot links: check that each has a test naming its ID, and add what is missing.
- Begin with the check runs of the branch's newest commit (the handover after `678aaba0`; its push cancels the run of the one before).

## Code

Files: `features/code-mode/` when it is on `develop`, `CHANGELOG.md`, tests.

1. **CM-11.2**, when code mode is merged; else say in Handoff that it is left.
2. **The whole**: one test on each build from a drawn diagram to its link, the copy, an edit of the original, and the snapshot unchanged.
3. **CHANGELOG** and the description of the pull request.

## Steps

1. `git pull` on `feat/snapshot-links`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of the README is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The static build's first load did not grow by more than its route.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
