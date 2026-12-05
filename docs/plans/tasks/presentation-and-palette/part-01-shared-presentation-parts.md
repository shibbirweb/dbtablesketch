# Part 1: Shared presentation parts

## Goal

The preview's presentation files live in `apps/web/src/lib/features/canvas-ui/presentation/`, usable by both editors, with the preview looking and behaving exactly as before, and the drawing model covered by unit tests. Wiring them into the real editor is parts 2 to 5.

## Read first

- `README.md` (rules, base).
- `apps/web/src/lib/features/design-preview/presentation/` (4 files, 730 lines).
- `apps/web/src/lib/features/design-preview/editor-preview-state.svelte.ts` lines 1 to 60 and 150 to 170.
- Importers: `grep -rn "presentation/" apps/web/src --include=*.svelte --include=*.ts`.

## Known facts

- `presentation-drawing.svelte.ts` has no imports; it holds the tool, color, size, strokes, draft stroke, laser trail and the methods `startStroke`, `extendStroke`, `finishStroke`, `eraseAt`, `textAt`, `saveText`, `clearAll`, `undo`, `redo`, `moveLaser`, `fadeLaser`, `reset` (lines 120 to 320, checked 2026-12-05).
- `presentation-bar.svelte` reads the preview's state through `useEditorPreviewState` (line 24) and handles full screen itself (lines 57 to 70); `presentation-layer.svelte` and `bar-tooltip.svelte` depend only on shared code.
- `startPresenting` and `stopPresenting` are at `editor-preview-state.svelte.ts:153` and `:160`.
- No unit test exists for the drawing model yet.

## Steps

1. `git mv` the four files into `apps/web/src/lib/features/canvas-ui/presentation/`.
2. Change `presentation-bar.svelte` to take what it reads from the preview state as props (the `PresentationDrawing` instance and an `onStop` callback, plus anything else it reads), so it no longer imports from `design-preview/`. Keep its markup, classes, labels and tooltips exactly as they are.
3. Update every importer in the preview (`preview-canvas.svelte`, `editor-preview-state.svelte.ts`, others from the grep) to the new paths and pass the new props. The preview must render and behave exactly as before.
4. Add `canvas-ui/presentation/presentation-drawing.test.ts` (vitest) covering: a pen stroke is kept after `finishStroke`; `eraseAt` removes a whole stroke it touches and one eraser drag is one undo step; `clearAll` removes every drawing and can be undone; `undo` and `redo` step through drawing changes; `saveText` adds a text and edits an existing one by id, and empty text removes it (check what the code does and test that); `fadeLaser` drops trail points older than the fade time; `reset` clears everything. Test what the code does today; do not change its behavior.
5. Run `bunx --bun vitest run src/lib/features/canvas-ui/presentation` in `apps/web` and `bun run check` at the root.

## Done when

- `grep -rn "design-preview/presentation" apps/web/src` finds nothing, and `canvas-ui/presentation/` holds the four files.
- `presentation-bar.svelte` imports nothing from `design-preview/`.
- The new unit tests and `bun run check` pass.
- After the push, CI's e2e shards pass (the preview's presentation tests in `editor-design-preview.spec.ts` and the parity comparisons prove it is unchanged).

## Review before ending

- Diff the bar's markup before and after the move (`git diff -M --stat` and `git diff -M` on it): only the props changed.
- Tick this part in README Status and rewrite README Handoff with the bar's new props, which parts 2 to 5 will pass from the real editor.
