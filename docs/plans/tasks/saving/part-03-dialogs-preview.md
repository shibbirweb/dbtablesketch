# Part 3: Dialogs on the preview

## Goal

The remaining new dialogs on the preview as the design (D3, D5, D6): the first-visit question (This device, Browser or Decide later, with "Don't ask again"), the Preferences dialog (where new diagrams are saved, ask on first visit, autosave), the file changed on disk question (Overwrite, Open the file's version, Cancel) and the Make a copy dialog (a new diagram, or add into a saved diagram with Keep both or Override for name clashes). Then the plan pauses: the adviser shows the owner parts 1 to 3 on `/d/online-shop` and records the answer as a Decision before part 4.

## Read first

- `README.md` (D3, D5, D6) and Handoff from parts 1 and 2.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 8 to 13 (DM-04), 39 (PG-09.7) and 53 (PG-11.4).
- `apps/web/src/lib/features/canvas-ui/import-dialog/import-dialog.svelte`, its Name clashes section (search `conflictsStep`).
- The files parts 1 and 2's Handoff names.

## Known facts

- The import dialog's clash choice is two radio cards, Keep both and Override existing, with `ImportConflictChoice` `"keep_both" | "override"` (`canvas-ui/import-dialog/import-source.ts:10`). Checked 2026-12-06 on `acba9b1`.
- Make a copy (DM-04.1) is `features/diagrams/make-diagram-copy.ts`, run from `create-diagram-commands.ts:101`; the preview registers `file.makeCopy` but `canMakeCopy` is false there.
- The canvas's first-run tips are remembered in this browser (`state/layout-state.svelte.ts:74`); e2e tests that must not see a first-visit dialog need a way to skip it (a stored answer set with `page.addInitScript`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the four dialogs as shared components, the preview wiring and messages, with unit tests; run the touched folders' vitest.
3. Make every existing e2e test that opens the preview skip the first-visit question (the Code section names the helper); `saving-dialogs-preview.spec.ts` with the Code section's tests; `bun run check`.
4. Commit (`feat:[#409] the first-visit question, Preferences, the changed file question and the Make a copy dialog on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop` each dialog opens as the Goal lists, the e2e tests pass in CI and every other check passes.
- Handoff has a short review list for the owner: every new dialog, item and status from parts 1 to 3, with the steps to reach each on `/d/online-shop`.

## Review before ending

- Tick this part in README Status and rewrite README Handoff; Left says the plan pauses for the owner's review (D3).
