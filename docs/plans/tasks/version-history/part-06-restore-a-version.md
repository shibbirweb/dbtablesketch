# Part 6: Restore a version

## Goal

A version is restored from the list and from its page, saved at once, and the pull request is ready.

## Read first

1. This plan's README and part 5's Handoff.
2. VH-04 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `document.replace` (part 4) replaces the open document; the question is part 2's dialog; tagging with a save first is part 3's.
- In server mode a save sends `base_revision`, and a 409 opens SV-06.10's question; a static diagram may have a linked file, which Save writes too.
- A tab where another tab edits is read-only until Edit here.
- The bar's Restore goes to `/d/<id>?restore=<version id>` in the same tab. That tab had no lock, so when the first tab still has the diagram open the editor opens read-only: the question comes after Edit here, which reloads what the other tab saved.
- An unknown version id in the address says the version is not there and leaves the diagram as it is. The parameter goes off the address without a new entry in the browser's history, so a reload asks nothing.
- A recovery draft may be offered when the editor opens: the question must not hide that offer or throw the draft away.
- Whether a stored version is a newer app's is known only from its document, so the menu learns it when Restore loads the version: nothing is tagged or changed then, and the reason is shown.
- The DBML import (#942) merges soon and also changes `CHANGELOG.md` and `diagram-storage-controller.svelte.ts`. When CI stops for a conflict, say so and end the part: the adviser merges `develop` in.

## Code

Files: `features/version-history/version-history-state.svelte.ts`, `diagram-editor.svelte`, `routes/d/[id]/+page.svelte` or the editor for the address, `CHANGELOG.md`.

1. **Restore** (VH-04.1): loads the version first, so one that cannot be read or is gone stops before anything changes; with the box checked tags the current diagram "Before restoring <name>" (the name cut to 100 characters), saving first; a tag that fails stops the restore and says why.
2. **Then** `document.replace` with the label "Restore version", and Save at once (VH-04.3), through the same path as Save: the linked file, the conflict question, a full storage with its message. A save that fails leaves the restored document open and unsaved, as any edit.
3. **One at a time**: the dialog is busy until it is done; autosave does not run between the steps in a way that saves half of them.
4. **From the version's page** (D5): the editor opens, takes the parameter off the address, and asks once the diagram is ready; read-only because of another tab, it asks after Edit here.
5. **A version of a newer app** (VH-04.4): Restore disabled with "This version was tagged by a newer app.", in the menu once that is known and on the page.
6. **CHANGELOG**: one line for users on tagging, previewing and restoring versions.
7. **Tests**: `version-restore.spec.ts` on both builds for VH-04.1 (both states of the box, Cancel) and VH-04.3 (a new revision, the earlier versions as they were, a 409, a linked file in static mode); undo after a restore; VH-04.4 in the page and the menu.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The criteria of the README have tests, but for Compare with current.
- A restore that fails halfway never loses the current diagram.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
