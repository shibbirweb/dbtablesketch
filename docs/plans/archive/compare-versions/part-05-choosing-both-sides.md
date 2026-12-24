# Part 5: Choosing both sides

## Goal

Each side is the open diagram or any version, and the pull request is ready (VH-08.2).

## Read first

1. This plan's README and part 4's Handoff.
2. VH-08.2 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- There is no `compare-state.svelte.ts`: `compare-mode.svelte` holds the core session, `comparison`, `changeIndex`, `view`, `isUnchangedShown`, `listScrollTop` and `placeToShow`, and compares once, in `onMount`, what `readSides` gives.
- `diagram-editor.svelte` holds `comparedVersion` (`summary`, `CompareMode`, `readSides`, `openCount`, `wasEditingHere`); `lastCompareRequest` drops an earlier answer; the effect below `exitCompare` closes compare mode when the diagram behind is opened again or taken over (D13); `exitCompare` puts focus on `version-row-<id>`.
- `VersionHistoryState.versions` is the list, newest first. It is filled by `load()`, which runs when the History tab is shown, so from a version's page (`?compare=`) it may still be empty: call `load()` when compare mode opens. `readForComparison` answers with the version or with a sentence; `DiagramStorageController.readOpenDocument` reads the current diagram with its unsaved changes. A version is dated by `describeTaggedTime` (`version-time.ts`).
- `ReadOnlyCanvas` keeps the session and marks it was mounted with, and `ChangeList` its `comparison`: another pair needs a new key on both.
- Below the list the canvas has `content-visibility: hidden`, so it measures nothing: a new pair opened while the list is shown must still have its view right when Canvas is chosen (fit it then when it was never shown).
- The app's selectors are native `<select>` elements (`save-as-dialog.svelte`, `export-dialog.svelte`): they need no menu handling, but an open native select takes Escape itself, so leaving compare mode must not hear that one.
- The design preview draws the online shop pair of `preview-comparison.ts` whichever version is picked; its versions hold no documents.
- `editor-messages.ts` counts in the first load (207,125 of 210,000): new words go in `compare-list-messages.ts`.

## Code

Files: `features/version-history/compare/` (`compare-mode.svelte`, `compare-bar.svelte`, `compare-side.ts` new), `features/shell/diagram-editor.svelte`, `features/design-preview/` (`preview-editor.svelte`, `preview-comparison.ts`), `i18n/compare-list-messages.ts`, `CHANGELOG.md`.

1. **A side** (`compare-side.ts`): `type CompareSide = { kind: "current" } | { kind: "version"; versionId: string }`, with its key for a `<select>` value, its name and its label ("First draft, tagged Dec 24, 2026, 4:01 AM").
2. **Compare mode's props** become the versions to choose from, the two sides it opens with and `readSide(side): Promise<ArrayBuffer | string>` (a string says why not), in place of `baseName`, `otherName` and `readSides`. Compare with current opens it with the version as the base and the current diagram as the other side.
3. **Two selectors** at the top of the bar, "Older side" and "Newer side" for a screen reader, in place of the title's names; the `h1` stays for a screen reader and keeps `data-testid="compare-title"`. Current diagram comes first, then every version, newest first. Both may be the same side: then "No differences". They wrap at 360 px, and a long name is cut inside its selector.
4. **Swap** between them exchanges the sides. It compares again through `diff`, never by turning the answer round, so D3's drawn document and D5's column order stay right.
5. **A new pair**: read both sides, `diff`, then open the drawn document in the same core session; `comparison` changes only when all of it worked. Until then the old pair stays, with the bar's "Comparing...", and the selectors show the new choice. A counter as `lastCompareRequest` drops an earlier answer, also between `diff` and `open`. When a side cannot be read, the selectors go back and a toast says why. The current diagram is read again each time it is chosen.
6. **What stays**: Canvas or List and Show unchanged. The canvas keeps its viewport over a new pair when the canvas mounts again (give `ReadOnlyCanvas` a start viewport if it has none). `changeIndex` and `placeToShow` become null, the list starts at its top.
7. **Closing by itself** (D13): only while the current diagram is a side; with two versions the editor behind may change hands. Exit puts focus on the row of the version compare mode was opened from.
8. **The design preview**: the current diagram is the later shop and both versions are the older one, so Swap and the same side twice can be seen. The preview's pixels change only in the bar.
9. **CHANGELOG**: one line under `[Unreleased]`, Added: comparing a version with the current diagram or another version, on the canvas and as a list.
10. **Tests**: Vitest: VH-08.2 over every fixture pair of `compare-fixtures.ts` (swapped sides give the added as removed and the reverse, the counts too), the selectors' choices, a dropped answer, a side that cannot be read. End to end, a new `version-compare-sides.spec.ts` in `tests/e2e/` and one in `tests/server/`: two versions, Swap in both views, the same side twice, a version deleted meanwhile, 360 px, the keyboard. `expectComparison` in `version-compare-pages.ts` reads the title: keep it true for the tests of parts 3 and 4. The bar in the parity spec and axe.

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
