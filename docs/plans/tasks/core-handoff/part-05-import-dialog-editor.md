# Part 5: Import dialog on the editor

## Goal

On the real editor, File > Import and Mod+I open the shared import dialog from part 4, driven by the core through `CoreSession`: paste text or upload a file (IM-01.1), the detected format and dialect shown and overridable (IM-02.1), counts and every warning and skipped statement with its line before applying (IM-04.1). Name clashes, applying and dropped files come in part 6.

## Read first

- `README.md`, and Handoff from part 4 (the component's props, the owner's approval).
- `docs/plans/acceptance/03-import-export.md` lines 10 to 36.
- `apps/web/src/lib/commands/editor-commands.ts` lines 110 to 165 (file commands).
- `apps/web/src/lib/state/core-session.svelte.ts` lines 100 to 140.

## Known facts

- The real editor registers no `file.import` command (`editor-commands.ts:122` to `:165` has open, save, saveToFile, makeCopy, settings, close), checked 2026-12-06.
- Named tests for IM-02.1, IM-03.1 and IM-04.1 exist in the core (`ts-core/import/import.test.ts`); the criteria need the dialog's tests too.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add `file.import` with Mod+I to the real editor's commands and render the shared dialog in the real editor as the Code section says.
3. Drive parse and discard through `CoreSession` (new methods named in Code); cancel a running parse when the dialog closes.
4. Write `apps/web/tests/e2e/import-dialog.spec.ts`: for both sides, IM-01.1, IM-02.1 and IM-04.1 with the same steps.
5. Unit tests; `bun run check`; CHANGELOG line (import SQL or a diagram file into the open diagram).
6. Commit (`feat:[#121] ...`) with Status and Handoff, push, wait for CI.

## Done when

- IM-01.1, IM-02.1 and IM-04.1 tests pass on both sides in CI; every other check passes.

## Review before ending

- The dialog on both pages shows the same text, counts and focus order for the same input.
- Tick this part in README Status and rewrite README Handoff.
