# Part 7: Command palette

## Goal

Ctrl/Cmd+K on the real editor opens the preview's command palette: one search over actions (every available menu command and the canvas actions, the preview's view choices included), tables and columns (columns while searching); Up, Down and Enter run the action or go to the table or column (opened in the Tables list and located on the canvas); Escape closes (NV-03.1). The palette is shared with the preview.

## Read first

- `README.md`, and Handoff from part 6.
- `docs/plans/acceptance/01-canvas-editor.md` lines 784 to 790 (NV-03) and line 54 (CV-05.1: Reset all positions is offered by the palette).
- Preview: `design-preview/command-palette.svelte` (261 lines); `preview-editor.svelte` around line 392 (opening it) and 618 (rendering it with `previewCommands`).
- Real: `lib/commands/command-registry.ts` and `lib/commands/editor-commands.ts` (`grep -n "commandPalette" editor-commands.ts`); `features/shell/diagram-editor.svelte` lines 480 to 490 (`locateTable`) and 640 to 664.

## Known facts

- The preview palette takes `commands: EditorCommand[]` from the real `command-registry.ts`, but reads the preview's state and diagram through `useEditorPreviewState` and `usePreviewDiagram` (`command-palette.svelte:8` to `:17`) and adds the preview's own actions (line 35) (checked 2026-12-05).
- `editor-commands.ts` already uses `messages.commandPalette` labels (line 392); the real editor has no palette component yet.
- `locateTable(tableId)` in `diagram-editor.svelte` selects a table and centers it.

## Steps

1. Move `command-palette.svelte` to `apps/web/src/lib/features/canvas-ui/command-palette.svelte` and give it props for what it reads from the preview (tables and columns to search, the extra actions, go to table, go to column), keeping its look and behavior. Update the preview to pass them.
2. In the real editor, Ctrl/Cmd+K (through the command registry, as the preview's shortcut) opens it with the registry's available commands plus the canvas actions the preview offers (fit, zoom, Reset all positions, focus, column display and the other view choices; take the list from the preview), tables and columns from the real diagram, and going to a table or column that opens it in the Tables list and locates it on the canvas.
3. Clean stop point: after steps 1 and 2 work for actions, before tables and columns.
4. Write `apps/web/tests/e2e/command-palette.spec.ts`: for both sides, NV-03.1 (Ctrl/Cmd+K opens; typing filters actions; Up, Down and Enter run one, for example Fit to view; a table name goes to the table, opened in the Tables list and on screen; typing a column name shows the column and Enter goes to it; Escape closes; Reset all positions is offered).
5. Run `bun run check`; push and wait for CI.

## Done when

- The palette works on the real editor as on the preview, the preview unchanged.
- `command-palette.spec.ts` passes on both sides in CI.

## Review before ending

- `grep -rn "design-preview" apps/web/src/lib/features/canvas-ui/command-palette.svelte` finds nothing.
- Add a CHANGELOG.md line under Unreleased for the command palette.
- Tick this part in README Status and rewrite README Handoff.
