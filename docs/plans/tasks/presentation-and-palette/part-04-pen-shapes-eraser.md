# Part 4: Pen, shapes and eraser

## Goal

On the real canvas while presenting: Pen and Highlighter draw freehand strokes, Arrow and Box draw shapes, in five colors and three sizes, and the drawings move and zoom with the diagram; the eraser removes each whole stroke or text it touches; Clear all removes every drawing; drawing undo and redo work from the bar and the keys (CV-20.3, CV-20.6). Laser and text are part 5.

## Read first

- `README.md`, and Handoff from part 3.
- Preview: `design-preview/canvas/preview-canvas.svelte` lines 120 to 135 (gesture kinds), 1205 to 1260 (`handlePresentationPointerDown`), 1695 to 1712 (extend and erase on move), 1875 to 1885 (finish), 2170 to 2185 (the layer inside the viewport).
- `features/canvas-ui/presentation/presentation-layer.svelte` and `presentation-drawing.svelte.ts` (moved in part 1).
- Real: `features/canvas/canvas-view.svelte` around the press capture part 3 changed, and where the viewport transform is applied (`grep -n "ViewportPortal\|viewport\b\|transform" canvas-view.svelte`).

## Known facts

- In the preview, the stroke width scales with zoom (`strokeWidth(tool, zoom)`), the eraser reach is `8 / renderZoom` and one eraser drag is one undo step (`preview-canvas.svelte:1708`) (checked 2026-12-05).
- Drawings are in diagram coordinates, so the layer must sit inside the zoomed and panned viewport to move with the diagram.

## Steps

1. Render `PresentationLayer` on the real canvas inside the viewport transform (Svelte Flow's viewport portal or the equivalent), so strokes move and zoom with the diagram, drawn in the same order (above tables) as the preview.
2. From the press capture, start, extend and finish strokes for Pen, Highlighter, Arrow and Box with the chosen color and size, converting screen points to diagram points as the preview's `diagramPoint` does.
3. The eraser: on press and drag, `eraseAt` with the preview's reach; one drag is one undo step.
4. Bar buttons Clear all, Undo and Redo, and the keys from part 3, act on the drawing.
5. Write `apps/web/tests/e2e/presentation-drawing.spec.ts`: for both sides, CV-20.3 (draw one stroke with each of Pen, Highlighter, Arrow and Box; pick a different color and size and check the stroke's color and width; pan and zoom and check the stroke moved with a table) and CV-20.6 (the eraser removes a whole stroke; Clear all removes all; Ctrl/Cmd+Z brings it back and Ctrl/Cmd+Shift+Z removes it again; a diagram change made before presenting is not undone).
6. Run `bun run check`; push and wait for CI.

## Done when

- Every tool above works on the real canvas as on the preview.
- `presentation-drawing.spec.ts` passes on both sides in CI.

## Review before ending

- Compare one stroke's SVG attributes (path, stroke width, color) on both sides in a test.
- Tick this part in README Status and rewrite README Handoff.
