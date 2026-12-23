# Part 5: Choosing both sides

## Goal

Each side is the open diagram or any version, and the pull request is ready (VH-08.2).

## Read first

1. This plan's README and part 4's Handoff.
2. VH-08.2 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `VersionHistoryState` has the list of versions, `VersionStorage.load` one version's bytes; the open document is one more choice, with its unsaved changes.

## Code

Files: `compare-bar.svelte`, `compare-state.svelte.ts`, the design preview, `CHANGELOG.md`.

1. **Two selectors** in the bar: Current diagram and every version, newest first with its date; the side that is on the other selector may be picked and then shows no changes.
2. **Swap** exchanges the sides: added becomes removed and the reverse, the counts too.
3. **A new pair** is read while the old one stays on the page with a word that it is loading; a later choice drops an earlier answer; a version that cannot be read leaves the pair as it was and says why. Canvas or List, Show unchanged and the place on the canvas stay.
4. **Both pages**; the design preview has its two versions and the sample.
5. **CHANGELOG**: one line for users on comparing versions.
6. **Tests**: VH-08.2 in Vitest over the fixtures, Swap giving the exact reverse; `version-compare-sides.spec.ts` on both builds; axe.

## Steps

1. `git pull` on `feat/compare-versions`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- VH-08.2 has its tests, and the criteria of the README are all tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
