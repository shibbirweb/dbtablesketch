# Part 3: Read-only presenting

## Goal

While presenting on the real canvas, the diagram cannot be changed: presses pan or go to the drawing tool, never select or move tables, notes, groups or lines; double-click, right-click menus and connecting do nothing; pan and zoom work; editor shortcuts other than zoom and drawing undo or redo do nothing (CV-20.2, and the shortcut half of CV-20.6). The tools' drawing comes in parts 4 and 5.

## Read first

- `README.md`, and Handoff from part 2.
- Preview: `design-preview/canvas/preview-canvas.svelte` lines 1155 to 1300 (the press capture, cursors, laser frame) and 1955 to 1990 (the canvas element's handlers); `preview-editor.svelte` lines 325 to 370 (`handlePresentationShortcut`).
- Real: `features/canvas/canvas-view.svelte`, `grep -n "handlePointerDownCapture\|handleDoubleClick\|oncontextmenu\|nodesDraggable\|panOnDrag" ` and the lines around each hit; `features/shell/diagram-editor.svelte` lines 488 to 503 (`handleShortcut`); `lib/commands/command-registry.ts` lines 120 to 140.

## Known facts

- The real canvas takes presses in `onpointerdowncapture={handlePointerDownCapture}` and double-clicks in `handleDoubleClick` (`canvas-view.svelte:1926` to `:1928`); tables drag through Svelte Flow's `nodesDraggable={areTablesDraggable}` (`:1953`) (checked 2026-12-05).
- In the preview, Escape stops, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawings, zoom shortcuts still work, and every other editor shortcut is swallowed while presenting (`preview-editor.svelte:332` to `:365`).

## Steps

1. Give the real canvas the presenting state from part 2 (prop or context, as part 2 set it up).
2. While presenting, take every press before it reaches tables, notes, groups, lines, handles and the lasso, as the preview's press capture does: the Hand tool and a press with no drawing tool pan; drawing tools are left to parts 4 and 5 (call a placeholder they will fill, or leave the press unused). Turn off node dragging, selection, double-click edits, right-click menus and connecting while presenting.
3. Show the tool's cursor on every part of the canvas, as the preview does.
4. In the real editor's shortcut handling, while presenting: Escape stops (part 2), Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z go to the drawing's undo and redo (never the diagram's), zoom shortcuts work, every other editor shortcut does nothing.
5. Write `apps/web/tests/e2e/presentation-read-only.spec.ts`: for both sides, CV-20.2 (a press on a table does not select it, a drag on a table pans instead of moving it, double-click opens nothing, right-click opens no menu, Delete and Ctrl/Cmd+A do nothing, zoom keys still zoom, Ctrl/Cmd+Z does not undo a diagram change made before presenting).
6. Run `bun run check`; push and wait for CI.

## Done when

- Nothing in the diagram can be changed while presenting on the real canvas, and the steps above behave as on the preview.
- `presentation-read-only.spec.ts` passes on both sides in CI.

## Review before ending

- Check that after stopping, selecting, dragging, menus and shortcuts all work again (one test step covers it).
- Tick this part in README Status and rewrite README Handoff (where presses for drawing tools should go for part 4).
