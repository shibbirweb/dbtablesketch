# Part 5: Laser and text

## Goal

On the real canvas while presenting: the laser pointer, the tool presenting starts with, shows a dot with a short fading trail in the chosen color and size and leaves nothing behind (CV-20.4); the Text tool writes text in the chosen color and size where the canvas is clicked, Enter saves, Shift+Enter adds a line, Escape cancels (presenting goes on), and double-clicking a text edits it, whatever the tool (CV-20.5). The preview's text box becomes a shared component that both canvases render.

## Read first

- `README.md`, and Handoff from part 4.
- Only the line ranges named in Code below.

## Known facts

- Checked 2026-12-05 at `9b932dc`.
- Preview text and laser code in `design-preview/canvas/preview-canvas.svelte`: `drawingColorTokens` `:69` to `:75` (same values as `colorTokens` in `presentation-layer.svelte:43` to `:49`); `textDraft` state, `openTextDraft`, `saveTextDraft`, `editTextStroke` and the reset effect `:1161` to `:1208`; text branch of `handlePresentationPointerDown` `:1210` to `:1240`; `fadeLaserTrail` `:1277` to `:1285`; laser move in `handlePointerMove` `:1647` to `:1650`; double-click capture `:1964` to `:1978`; the `<textarea data-text-draft>` `:2183` to `:2212`.
- Real canvas `canvas/canvas-view.svelte`: `handlePresentationPointerDown` `:1397` (the line `if (tool === "pan" || tool === "laser" || tool === "text") return;` at `:1409` is where text starts); the container `<div bind:this={container}` `:1987` to `:2000` (handlers `onpointerdowncapture`, `oncontextmenu`, `ondblclick`); `onDestroy` `:1949`; the presentation `ViewportPortal` with `PresentationLayer` just before `</SvelteFlow>` (`now={0}`, `editingStrokeId={null}`); `flowPointOf`, `flowViewport.zoom`; `tick` is not imported yet (`import { onDestroy, onMount, untrack } from "svelte"` at `:34`).
- Part 3's style turns pointer events off for everything inside `.svelte-flow__viewport` while presenting (`.is-presenting` class on the container).
- The window key handler (`shell/diagram-editor.svelte` `handlePresentationShortcut`) never sees keys typed in the text box, because the box stops their propagation.
- `PresentationDrawing`: `textSize(zoom)`, `textAt(point)`, `saveText(draft)`, `moveLaser(point, time)`, `fadeLaser(time)`, `laserTrail`; `laserTrailLifetime = 600` ms. Label `messages.presentation.textField` exists (`i18n/en.ts:493`).

## Code

### 1. `apps/web/src/lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts`

Add after `strokeSizes` (line 29):

```ts
/** The drawing colors as theme tokens, shared by the layer, the text box and both canvases. */
export const drawingColorTokens: Record<DrawingColorName, string> = {
  red: "var(--table-rose)",
  blue: "var(--table-blue)",
  green: "var(--table-green)",
  amber: "var(--table-amber)",
  ink: "var(--foreground)",
};

/** A text being typed with the Text tool: a new one at a point, or an existing one (`strokeId`). */
export type TextDraft = {
  strokeId?: string;
  point: Point;
  text: string;
  size: number;
  color: DrawingColorName;
};
```

`presentation-layer.svelte`: delete its local `colorTokens` and use the imported `drawingColorTokens` (rename the uses). `preview-canvas.svelte`: delete its local `drawingColorTokens` and import it; type `textDraft` as `$state<TextDraft | null>(null)`.

### 2. `apps/web/src/lib/features/canvas-ui/presentation/presentation-text-field.svelte` (new)

Move the preview's `<textarea>` (`preview-canvas.svelte:2183` to `:2212`) here unchanged in look and behavior, plus the classes `nopan nodrag nowheel` (Svelte Flow leaves such elements alone; harmless on the preview):

```svelte
<script lang="ts">
  // The Text tool's text box (CV-20.5), drawn in the diagram layer so it pans and zooms: Enter
  // saves, Shift+Enter adds a line, Escape cancels, leaving the box saves. Keys never reach the
  // editor's shortcuts.
  import { messages } from "#lib/i18n/en.ts";
  import { drawingColorTokens, type TextDraft } from "./presentation-drawing.svelte.ts";

  type Props = {
    draft: TextDraft;
    zoom: number;
    onSave: () => void;
    onCancel: () => void;
    field?: HTMLTextAreaElement | null;
  };

  let { draft, zoom, onSave, onCancel, field = $bindable(null) }: Props = $props();
</script>

<textarea
  bind:this={field}
  data-text-draft
  aria-label={messages.presentation.textField}
  rows={Math.max(1, draft.text.split("\n").length)}
  class="nopan nodrag nowheel absolute z-50 ...the preview's classes unchanged..."
  style="...the preview's style, with renderZoom replaced by zoom and textDraft by draft..."
  value={draft.text}
  oninput={(event) => (draft.text = event.currentTarget.value)}
  onkeydown={(event) => {
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSave();
    } else if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  }}
  onblur={() => onSave()}
></textarea>
```

The preview renders `<PresentationTextField draft={textDraft} zoom={renderZoom} onSave={saveTextDraft} onCancel={() => (textDraft = null)} bind:field={textDraftField} />` where the textarea was. (`draft` is the `$state` object, so `draft.text = ...` updates it; if Svelte warns about mutating a prop, add an `onInput: (text: string) => void` prop instead and set `textDraft.text` in the parent.)

### 3. `apps/web/src/lib/features/canvas/canvas-view.svelte`

Imports: add `tick` to the `svelte` import (`:34`); `import PresentationTextField from "#lib/features/canvas-ui/presentation/presentation-text-field.svelte";`; `import type { DrawingStroke, TextDraft } from "#lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts";`.

State and helpers, next to `eraserReachPixels`:

```ts
/** The laser trail's clock: the time of the last fade step, for the layer's fading. */
let laserClock = $state(0);
let laserFrame = 0;
/** The text being typed with the Text tool, or null. */
let textDraft = $state<TextDraft | null>(null);
let textDraftField = $state<HTMLTextAreaElement | null>(null);

async function openTextDraft(draft: TextDraft) {
  textDraft = draft;
  await tick();
  textDraftField?.focus();
  textDraftField?.select();
}

/** Enter, a press elsewhere or leaving the box saves the text (one drawing undo step). */
function saveTextDraft() {
  const draft = textDraft;
  textDraft = null;
  if (draft) {
    layout.presentation.saveText(draft);
  }
}

/** Opens an existing text for editing; the Text tool becomes the tool, as in the preview. */
function editTextStroke(stroke: DrawingStroke) {
  const [anchor] = stroke.points;
  layout.presentation.tool = "text";
  void openTextDraft({
    strokeId: stroke.id,
    point: anchor ?? { x: 0, y: 0 },
    text: stroke.text ?? "",
    size: stroke.width,
    color: stroke.color,
  });
}

$effect(() => {
  if (!layout.isPresenting) {
    textDraft = null;
  }
});

/** Keeps the laser's trail fading while it has points; no frames while it is empty. */
function fadeLaserTrail() {
  cancelAnimationFrame(laserFrame);
  const step = () => {
    laserClock = performance.now();
    layout.presentation.fadeLaser(laserClock);
    laserFrame = layout.presentation.laserTrail.length > 0 ? requestAnimationFrame(step) : 0;
  };
  laserFrame = requestAnimationFrame(step);
}

/** The laser pointer follows the pointer while presenting (CV-20.4). */
function handlePresentationPointerMove(event: PointerEvent) {
  if (!layout.isPresenting || layout.presentation.tool !== "laser") {
    return;
  }
  layout.presentation.moveLaser(flowPointOf(event), performance.now());
  fadeLaserTrail();
}

/** Double-clicking a text opens it for editing, whatever the tool (CV-20.5). */
function handlePresentationDoubleClick(event: MouseEvent) {
  if (!layout.isPresenting) {
    return;
  }
  event.stopPropagation();
  if ((event.target as HTMLElement).closest("[data-text-draft]")) {
    return;
  }
  const existingText = layout.presentation.textAt(flowPointOf(event));
  if (existingText && textDraft?.strokeId !== existingText.id) {
    textDraft = null;
    editTextStroke(existingText);
  }
}
```

`handlePresentationPointerDown`: at the very top, before `const drawing`:

```ts
if ((event.target as HTMLElement).closest("[data-text-draft]")) {
  // Presses in the text being typed place the caret as usual.
  return;
}
```

and right after `const tool = drawing.tool;`:

```ts
if (textDraft) {
  saveTextDraft();
  if (tool === "text" && event.button === 0) {
    event.stopPropagation();
    event.preventDefault();
    return;
  }
}
```

Replace the line at `:1409` with:

```ts
if (tool === "text") {
  const point = flowPointOf(event);
  const existingText = drawing.textAt(point);
  if (existingText) {
    editTextStroke(existingText);
  } else {
    void openTextDraft({
      point,
      text: "",
      size: drawing.textSize(flowViewport.zoom),
      color: drawing.color,
    });
  }
  return;
}
if (tool === "pan" || tool === "laser") {
  return;
}
```

`onDestroy` (`:1949`): add `cancelAnimationFrame(laserFrame);`.

Container `<div>` (`:1987`): add `onpointermove={handlePresentationPointerMove}` and `ondblclickcapture={handlePresentationDoubleClick}`.

The presentation portal: set `now={laserClock}` and `editingStrokeId={textDraft?.strokeId ?? null}` on `PresentationLayer`, and after it:

```svelte
{#if textDraft}
  <PresentationTextField
    draft={textDraft}
    zoom={flowViewport.zoom}
    onSave={saveTextDraft}
    onCancel={() => (textDraft = null)}
    bind:field={textDraftField}
  />
{/if}
```

Style block: add after part 3's rule

```css
/* The text being typed takes the pointer, so a click places the caret. */
.is-presenting :global(.svelte-flow__viewport [data-text-draft]) {
  pointer-events: auto;
}
```

### 4. `apps/web/tests/e2e/presentation-laser-text.spec.ts` (new)

Header comment as in `presentation-drawing.spec.ts`; reuse its helper shapes (copy `presentButton`, `bar`, `pickTool`, `drawings`, `modifier` into this file). Extra locators:

```ts
const laserDot = (page: Page) => page.locator("[data-presentation-drawings] [data-laser-dot]");
const laserTrail = (page: Page) => page.locator("[data-presentation-drawings] line");
const textDraft = (page: Page) => page.locator("[data-text-draft]");
```

Tests, one `test.describe` per side (titles exact):

1. `CV-20.4 presenting starts with the laser pointer` : present; `bar(page).getByRole("radio", { name: "Laser pointer" })` has `aria-checked="true"`.
2. `CV-20.4 the laser shows a dot and a fading trail and leaves nothing behind` : present; move the mouse across empty canvas in 10 steps; `laserDot` visible and `laserTrail` count above 0; then `expect.poll` (timeout 3000) until `laserTrail` count is 0; `drawings(page)` count 0.
3. `CV-20.4 the laser takes the chosen color` : present; pick "Blue"; move the mouse; `laserDot` has `data-laser-color="blue"`.
4. `CV-20.5 a click with the Text tool opens a text box; Enter saves the text` : present; pick "Text"; click empty canvas; `textDraft` is focused; type `Hello`; Enter; `textDraft` count 0; `drawings(page, "text")` count 1 with text `Hello`.
5. `CV-20.5 Shift+Enter adds a line, and Escape cancels without stopping presenting` : Text; click; type `One`, Shift+Enter, `Two`, Enter; the saved text shows both lines (read `presentation-layer.svelte:36` to `:55` for how lines are drawn and assert two lines that way); click another empty point; type `Gone`; Escape; still one text, and the bar is visible.
6. `CV-20.5 double-clicking a text edits it, whatever the tool` : Text; write `Hello`, Enter; pick "Pen"; double-click the text's center; `textDraft` has value `Hello` and the "Text" radio is checked; press `${modifier}+a`, type `Bye`, Enter; one text, `Bye`.

## Steps

1. `git pull`; Code sections 1 to 3; `bun run check`; run `bunx --bun vitest run src/lib/features/canvas-ui/presentation` in `apps/web`.
2. Write the spec (Code section 4).
3. Commit `feat:[#388] laser pointer and the Text tool on the real canvas while presenting`, push, wait for CI (`gh pr checks 445 --watch`), fix what this part broke in this session.

## Done when

- The laser and the Text tool work on the real canvas as on the preview, and the preview's own presentation tests still pass.
- `presentation-laser-text.spec.ts` passes on both sides in CI, with the other shards green.

## Review before ending

- `grep -n "drawingColorTokens\|colorTokens" -r apps/web/src/lib` shows one definition (in `presentation-drawing.svelte.ts`).
- The laser loop requests no frame while the trail is empty.
- Tick this part in README Status (with the date) and rewrite README Handoff, listing which spec covers which CV-20 criterion so far (for part 6).
