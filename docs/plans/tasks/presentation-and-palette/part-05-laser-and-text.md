# Part 5: Laser and text

## Goal

On the real canvas while presenting: the laser pointer, the tool presenting starts with, shows a dot with a short fading trail in the chosen color and size and leaves nothing behind (CV-20.4); the Text tool writes text in the chosen color and size where the canvas is clicked, Enter saves, Shift+Enter adds a line, Escape cancels, and double-clicking a text edits it (CV-20.5).

## Read first

- `README.md`, and Handoff from part 4.
- Preview: `design-preview/canvas/preview-canvas.svelte` lines 1158 to 1205 (the text draft and saving), 1275 to 1295 (the laser frame loop), 1645 to 1650 (laser move), 1960 to 1985 (double-click on a text).
- `features/canvas-ui/presentation/presentation-layer.svelte` (laser and text drawing) and `presentation-drawing.svelte.ts` (`moveLaser`, `fadeLaser`, `textAt`, `saveText`, `textSize`).
- The preview's text test: `apps/web/tests/e2e/editor-design-preview.spec.ts` lines 1204 to 1240.

## Known facts

- The preview runs the laser fade with `requestAnimationFrame` only while the trail has points (`preview-canvas.svelte:1281` to `:1282`), so an idle canvas does no work (checked 2026-12-05).
- Escape while typing a presentation text cancels the text and does not stop presenting.

## Steps

1. Laser: on pointer move while the laser is the tool, `moveLaser` with the diagram point and time; run the fade loop as the preview does; the layer draws the dot and trail.
2. Text: a click with the Text tool opens the same text box as the preview at that point, in the chosen color and size; Enter saves, Shift+Enter adds a line, Escape cancels without stopping presenting; double-click on a text opens it for editing (with any tool, as in the preview).
3. Write `apps/web/tests/e2e/presentation-laser-text.spec.ts`: for both sides, CV-20.4 (presenting starts with the laser; moving shows the dot and trail; after a pause nothing is left) and CV-20.5 (write a text, Enter saves; Shift+Enter makes two lines; Escape cancels and presenting goes on; double-click edits a saved text).
4. Run `bun run check`; push and wait for CI.

## Done when

- The laser and the Text tool work on the real canvas as on the preview.
- `presentation-laser-text.spec.ts` passes on both sides in CI.

## Review before ending

- Check the laser loop stops when the trail is empty (no frame requested while idle).
- Tick this part in README Status and rewrite README Handoff.
