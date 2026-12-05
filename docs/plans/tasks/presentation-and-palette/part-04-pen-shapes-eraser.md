# Part 4: Pen, shapes and eraser

## Goal

On the real canvas while presenting: Pen and Highlighter draw freehand strokes, Arrow and Box draw shapes, in five colors and three sizes, and the drawings move and zoom with the diagram; the eraser removes each whole stroke or text it touches; Clear all removes every drawing; Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawing steps (CV-20.3, CV-20.6). A press with any button other than the main one pans, with any tool. Laser and text are part 5.

## Read first

- `README.md`, and Handoff from part 3.
- Only the line ranges named in Code below.

## Known facts

- Checked 2026-12-05 at `9078d69`.
- `canvas/canvas-view.svelte:1391` `handlePresentationPointerDown(event)`: today lets `pan` and `laser` presses through to Svelte Flow and swallows the rest; it is called first in `handlePointerDownCapture` while `layout.isPresenting`.
- Helpers in `canvas-view.svelte`: `trackPointer(event, onMove, onEnd)` (`:808`, window listeners, ends on pointerup or pointercancel), `panWithPointer(event)` (`:837`), `flowPointOf(pointer)` (`:849`, screen to diagram point without snapping), `flowViewport.zoom` (the current zoom), `ViewportPortal` already imported (`:29`), the front portal pattern at `:2025` to `:2035`.
- `PresentationDrawing` (`canvas-ui/presentation/presentation-drawing.svelte.ts`): `startStroke(tool, point, zoom)`, `extendStroke(point)`, `finishStroke()`, `eraseAt(point, reach, isNewGesture): boolean` (the first call of a drag with `isNewGesture` true makes the drag one undo step), `strokes`, `draftStroke`, `laserTrail`, `color`, `size`.
- `PresentationLayer` props (`canvas-ui/presentation/presentation-layer.svelte:14` to `:37`): `strokes`, `draftStroke`, `laserTrail`, `zoom`, `now`, `editingStrokeId`, `laserColor`, `laserSize`. Its svg is `[data-presentation-drawings]`; each drawing has `data-drawing="pen" | "highlighter" | "arrow" | "box" | "text"`, with `stroke` and `stroke-width` attributes (on the `<path>`, `<rect>` or the arrow's `<g>`).
- The bar already wires Undo drawing and Clear all drawings to the drawing (`presentation-bar.svelte:157` to `:180`); redo is only the key. Part 3 wired Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z.
- The preview's press handler: `design-preview/canvas/preview-canvas.svelte` `handlePresentationPointerDown` (eraser reach `8 / zoom`, non-main buttons pan); its layer sits above tables and notes (`:2172`).
- Labels (`i18n/en.ts:478` to `:495`): tools "Pen", "Highlighter", "Arrow", "Box", "Eraser", "Pan"; colors "Red", "Blue", "Green", "Amber", "Ink"; sizes "Thin", "Medium", "Thick"; buttons "Undo drawing", "Clear all drawings".
- Part 3 found: at the fitted zoom the real card's header is shorter than `clickHeader`'s 12 px offset, so press the header's middle; zoom steps are not symmetric.

## Code

### 1. `apps/web/src/lib/features/canvas/canvas-view.svelte`

Add `import PresentationLayer from "#lib/features/canvas-ui/presentation/presentation-layer.svelte";` next to the other `canvas-ui` imports (lines 69 to 82).

Add above `handlePresentationPointerDown`:

```ts
/** How far the eraser reaches, in screen pixels, as in the design preview. */
const eraserReachPixels = 8;
```

Replace the body of `handlePresentationPointerDown` (keep its doc comment, updated: "Parts 5 adds the Text tool here."):

```ts
function handlePresentationPointerDown(event: PointerEvent) {
  const drawing = layout.presentation;
  const tool = drawing.tool;
  if ((tool === "pan" || tool === "laser") && event.button === 0) {
    return;
  }
  event.stopPropagation();
  event.preventDefault();
  if (event.button !== 0) {
    panWithPointer(event);
    return;
  }
  if (tool === "text") {
    return;
  }
  const point = flowPointOf(event);
  if (tool === "eraser") {
    let hasErased = drawing.eraseAt(point, eraserReachPixels / flowViewport.zoom, true);
    trackPointer(event, (moveEvent) => {
      const reach = eraserReachPixels / flowViewport.zoom;
      if (drawing.eraseAt(flowPointOf(moveEvent), reach, !hasErased)) {
        hasErased = true;
      }
    });
    return;
  }
  drawing.startStroke(tool, point, flowViewport.zoom);
  trackPointer(
    event,
    (moveEvent) => drawing.extendStroke(flowPointOf(moveEvent)),
    () => drawing.finishStroke(),
  );
}
```

Inside `<SvelteFlow>`, just before `</SvelteFlow>` and outside every other `{#if}` block:

```svelte
{#if layout.isPresenting}
  <ViewportPortal
    target="front"
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 z-2000"
  >
    <PresentationLayer
      strokes={layout.presentation.strokes}
      draftStroke={layout.presentation.draftStroke}
      laserTrail={layout.presentation.laserTrail}
      zoom={flowViewport.zoom}
      now={0}
      editingStrokeId={null}
      laserColor={layout.presentation.color}
      laserSize={layout.presentation.size}
    />
  </ViewportPortal>
{/if}
```

(`now` and `editingStrokeId` get real values in part 5.)

### 2. `apps/web/tests/e2e/presentation-drawing.spec.ts` (new)

Header comment in the style of `presentation-read-only.spec.ts`. Imports from `./canvas-behavior-pages`: `boxOf`, `card`, `emptyCanvasPoint`, `openSample`, `sides`. Helpers (names fixed):

```ts
const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) => bar(page).getByRole("radio", { name }).click();
const pickColor = (page: Page, name: string) => bar(page).getByRole("radio", { name }).click();
const pickSize = (page: Page, name: string) => bar(page).getByRole("radio", { name }).click();
const drawings = (page: Page, kind?: string) =>
  page.locator(kind ? `[data-presentation-drawings] [data-drawing="${kind}"]` : "[data-presentation-drawings] [data-drawing]");
const modifier = process.platform === "darwin" ? "Meta" : "Control";

/** Drags from a point on empty canvas by (dx, dy) in small steps. */
async function dragFrom(page: Page, start: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx / 2, start.y + dy / 2, { steps: 6 });
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 6 });
  await page.mouse.up();
}

/** The stroke and stroke-width of a drawing (the arrow keeps them on its group). */
async function strokeOf(locator: Locator) {
  return locator.evaluate((element) => ({
    color: element.getAttribute("stroke"),
    width: Number(element.getAttribute("stroke-width")),
  }));
}
```

Tests, one `test.describe` per side (titles exact):

1. `CV-20.3 pen, highlighter, arrow and box each draw on the canvas` : present; for each pair in `[["Pen","pen"],["Highlighter","highlighter"],["Arrow","arrow"],["Box","box"]]`; for each, `pickTool`, `dragFrom(page, await emptyCanvasPoint(page), 80, 40)` offset by 30 px per tool so they do not overlap, then `expect(drawings(page, kind)).toHaveCount(1)`.
2. `CV-20.3 the chosen color and size change the stroke` : present; Pen, draw one stroke, read `strokeOf(drawings(page, "pen").first())`; pick "Blue" and "Thick", draw a second; the second's color differs from the first's and its width is greater.
3. `CV-20.3 drawings move and zoom with the diagram` : present; Pen, draw a stroke next to the `users` card; read both boxes (`boxOf`); pick "Pan" and drag empty canvas by (100, 60); the stroke and the card each moved by about (100, 60) (within 2 px); press `=`; the gap between the stroke's and the card's left edges grew (zoomed with the diagram).
4. `CV-20.6 the eraser removes a whole stroke, and Clear all removes every drawing` : present; Pen, draw two strokes apart; Eraser, drag across the first stroke's middle; one drawing left; click "Clear all drawings"; none left.
5. `CV-20.6 Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawing steps only` : present; Pen, draw one stroke; `${modifier}+z`: none; `${modifier}+Shift+z`: one; Clear all, then `${modifier}+z`: one again; Escape; the table count (`[data-table-node]`) is unchanged from before presenting.
6. `CV-20.3 a right-button drag pans with a drawing tool` : present; Pen; right-button drag on empty canvas by (80, 40) (`page.mouse.down({ button: "right" })`); no drawing, and the `users` card moved by about (80, 40).

Use `expect.poll` for boxes after a pan or zoom; no fixed waits.

## Steps

1. `git pull`; make the edits in Code section 1; `bun run check`.
2. Write the spec in Code section 2.
3. Commit `feat:[#388] pen, highlighter, arrow, box and the eraser draw on the real canvas while presenting`, push, wait for CI (`gh pr checks 445 --watch`), fix what this part broke in this session.

## Done when

- Every tool above works on the real canvas as on the preview.
- `presentation-drawing.spec.ts` passes on both sides in CI, with the other shards green.

## Review before ending

- If a test fails only on the preview side, the test is wrong; only on the real side, fix the real side.
- Tick this part in README Status (with the date) and rewrite README Handoff: what part 5 needs (`now` and `editingStrokeId` on the layer, the Text tool branch in `handlePresentationPointerDown`).
