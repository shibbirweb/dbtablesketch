# Part 4: The whole

## Goal

Everything that waited for snapshot links is finished, and the task is ready to merge.

## Read first

1. This plan's README and part 3's Handoff.
2. PG-05 and PG-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), CM-11.2 in `docs/plans/acceptance/04-code-mode.md`.
3. The files the Code section names.

## Known facts

- CM-11.2's message for a DBML link that is too long offers a snapshot link once there is one; code mode may be merged by then or not.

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
