# Part 4: Import dialog on the preview

## Goal

The import dialog, built once in `apps/web/src/lib/features/canvas-ui/` as a component that renders props, opens from the preview's File > Import and Mod+I on `/d/online-shop`: paste text or upload a file, the detected format and SQL dialect with an override, counts, warnings and skipped statements with line numbers, the name clash choice (Keep both or Override) and Import. The real editor gets it in parts 5 and 6. The plan pauses after this part for the owner to approve the look (D3).

## Read first

- `README.md` (D3).
- `docs/plans/acceptance/03-import-export.md` lines 10 to 36 (IM-01 to IM-04).
- `docs/plans/11-ui-architecture.md`, Dialogs and flows (the import flow, if described).
- `apps/web/src/lib/features/design-preview/export-dialog.svelte` lines 1 to 60 and 190 to 260 (the dialog style to match).
- `packages/core-protocol/src/requests.ts` lines 150 to 175 (`import.parse` and `import.apply`).

## Known facts

- The preview lists File > Import with Mod+I but it does nothing (`preview-editor.svelte:127`, no `run`), checked 2026-12-06.
- The preview has no core document; it can start a `CoreSession(startCoreWorker())` as it does for Make a copy (`preview-editor.svelte:72`).
- `import.parse` returns the detected format and dialect, counts, warnings with line numbers and the name clashes; `import.apply` takes Keep both or Override and is one undo step (HISTORY.md, Core handoff; verify against `requests.ts`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Build the dialog component and its view model as the Code section says.
3. Wire it to the preview's File > Import and Mod+I, with the preview's data source from the Code section.
4. Add `apps/web/tests/e2e/import-design-preview.spec.ts` (opens from the menu and Mod+I, paste and upload, detection and override, log, clash choice, Escape closes, axe in light and dark) and `design-parity-import-dialog.spec.ts` baselines if the Code section asks for them.
5. Unit tests for the view model; `bun run check`.
6. Commit (`feat:[#121] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The dialog works on `/d/online-shop` as listed in the Goal, its e2e tests pass in CI, and every other check passes.
- Handoff, Open questions asks the owner to approve the dialog's look on `/d/online-shop` (steps to see each state), and the end line is `Part 4 done: ...`.

## Review before ending

- Screenshots of each dialog state from the CI artifacts or a local dev server, listed in Handoff for the owner.
- Tick this part in README Status and rewrite README Handoff.
