# Part 7: Export dialog shared

## Goal

The preview's export dialog moves into `apps/web/src/lib/features/canvas-ui/` as a component that renders props (scope, formats, options, what it can write), and the preview renders it with its look and behavior unchanged. The real editor uses it in part 8.

## Read first

- `README.md` (D4).
- `apps/web/src/lib/features/design-preview/export-dialog.svelte` and `preview-export.ts` (the lines the Code section names).
- `apps/web/src/lib/features/import-export/export-formats.ts`.

## Known facts

- `export-dialog.svelte` (431 lines) reads `useEditorPreviewState()` and `usePreviewDiagram()` directly (`export-dialog.svelte:11` to `:12`) and opens from `editor.isExportDialogOpen` (`:112`, `:197`); `layout-state.svelte.ts:87` and `:136` to `:145` hold the open state, checked 2026-12-06.
- The preview writes JSON of the scope itself and says the other formats come with the core (`preview-export.ts:1` to `:4`, `isDownloadableInPreview`).
- `apps/web/tests/e2e/export-design-preview.spec.ts` covers the preview's dialog and must stay green unchanged.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Move the files and split the props exactly as the Code section lists.
3. Update the preview to pass the props; change no markup, text or classes.
4. Move or add unit tests as the Code section lists; run `cd apps/web && bunx --bun vitest run src/lib/features` and `bun run check`.
5. Commit (`refactor:[#135] ...`) with Status and Handoff, push, wait for CI.

## Done when

- `export-design-preview.spec.ts` and the parity tests pass unchanged in CI; every other check passes.
- No file outside `canvas-ui/` and the preview changes, except imports.

## Review before ending

- `git diff --stat` shows a move plus prop wiring, no new behavior.
- Tick this part in README Status and rewrite README Handoff.
