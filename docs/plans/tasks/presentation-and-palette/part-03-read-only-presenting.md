# Part 3: Read-only presenting

## Goal

While presenting on the real canvas the diagram cannot be changed: presses pan (Pan and Laser pointer tools) or are taken for the drawing tools, never select or move tables, notes, groups or lines; double-click and right-click do nothing; pan and zoom work; editor shortcuts other than zoom, fit and drawing undo or redo do nothing (CV-20.2). Drawing itself comes in parts 4 and 5.

## Read first

- `README.md`, and Handoff from part 2.
- Only the line ranges named in Code below; do not read whole files.

## Known facts

- Checked 2026-12-05 at `7622b75`.
- `LayoutState` (`apps/web/src/lib/state/layout-state.svelte.ts:112` to `:113`) has `isPresenting` and `presentation` (a `PresentationDrawing`, tools `pan | pen | highlighter | laser | arrow | box | text | eraser`, starts on `laser`); `stopPresenting()` at `:238`.
- `diagram-editor.svelte:98` `const isEditable = () => !session.isReadOnly && tabLock.isEditingHere;` feeds every action class, `canvas.isEditable` (`:321`) and `handlePaste` (`:514`). `layout` is created at `:100` (the closure reads it later, so the order is fine).
- `diagram-editor.svelte:493` to `:509` `handleShortcut`: only Escape is caught while presenting; everything else reaches `commands.runShortcut(event)`.
- `CommandRegistry` (`lib/commands/command-registry.ts`): `find(commandId)` (`:104`), `run(commandId)` (`:114`); `matchesShortcut(event, shortcut)` is exported from `lib/commands/shortcuts.ts:58`. Zoom commands: `view.zoomIn`, `view.zoomOut`, `view.fitToView` (`editor-commands.ts:333` to `:350`).
- The preview's keys while presenting: `design-preview/preview-editor.svelte:332` to `:357` (`handlePresentationShortcut`): Escape stops, Ctrl/Cmd+Z undo and Ctrl/Cmd+Shift+Z redo drawings, zoom keys zoom, Shift+1 fits, other Ctrl/Cmd shortcuts are swallowed except Ctrl/Cmd+C and Ctrl/Cmd+F (browser defaults).
- `canvas/canvas-view.svelte`: `handlePointerDownCapture` `:1374`, `handleDoubleClick` `:1468` (guard at `:1470` to `:1474`), `handleContextMenu` `:1529`, the container element `:1918` to `:1928` (class string at `:1918`), `<SvelteFlow` props `:1936` to `:1975`. Svelte Flow pans on a pane drag by default; nodes and edges sit inside `.svelte-flow__viewport`.
- The preview's cursor while presenting: `design-preview/canvas/preview-canvas.svelte:1259` to `:1274` (`presentationCursor`).

## Code

Follow these exactly; names are fixed.

### 1. `apps/web/src/lib/features/shell/diagram-editor.svelte`

```ts
// line 98: presenting makes the diagram read-only for every action, the canvas and paste
const isEditable = () => !session.isReadOnly && tabLock.isEditingHere && !layout.isPresenting;
```

Add `matchesShortcut` to the existing import from `#lib/commands/shortcuts.ts` (line 31). Add above `handleShortcut`:

```ts
/** The view commands whose keys still work while presenting (CV-20.2). */
const presentingCommandIds = ["view.zoomIn", "view.zoomOut", "view.fitToView"] as const;

/**
 * While presenting the diagram is read-only, as in the design preview: Escape stops,
 * Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawings, the zoom and fit keys still work,
 * and every other editor shortcut does nothing (Ctrl/Cmd+C and Ctrl/Cmd+F keep the browser's).
 */
function handlePresentationShortcut(event: KeyboardEvent) {
  const hasModifier = event.metaKey || event.ctrlKey;
  if (event.key === "Escape") {
    event.preventDefault();
    layout.stopPresenting();
    return;
  }
  if (hasModifier && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) {
      layout.presentation.redo();
    } else {
      layout.presentation.undo();
    }
    return;
  }
  for (const commandId of presentingCommandIds) {
    const command = commands.find(commandId);
    const shortcuts = [command?.shortcut, ...(command?.extraShortcuts ?? [])];
    if (shortcuts.some((shortcut) => shortcut && matchesShortcut(event, shortcut))) {
      event.preventDefault();
      commands.run(commandId);
      return;
    }
  }
  if (hasModifier && !["c", "f"].includes(event.key.toLowerCase())) {
    event.preventDefault();
  }
}
```

Replace the Escape block at the top of `handleShortcut` (lines 494 to 498) with:

```ts
if (layout.isPresenting) {
  handlePresentationShortcut(event);
  return;
}
```

Leave a text being typed with the Text tool to part 5 (it will return early for `[data-text-draft]` targets).

### 2. `apps/web/src/lib/features/canvas/canvas-view.svelte`

Add next to the other derived values (near `areTablesDraggable`, line 173):

```ts
/** While presenting, every part of the canvas shows the tool's cursor, as in the preview. */
const presentationCursor = $derived.by(() => {
  if (!layout.isPresenting) {
    return "";
  }
  const tool = layout.presentation.tool;
  if (tool === "pan") {
    return "is-presenting **:cursor-grab! cursor-grab!";
  }
  if (tool === "text") {
    return "is-presenting **:cursor-text! cursor-text!";
  }
  return tool === "laser"
    ? "is-presenting **:cursor-none! cursor-none!"
    : "is-presenting **:cursor-crosshair! cursor-crosshair!";
});
```

Add before `handlePointerDownCapture`:

```ts
/**
 * Presentation mode (CV-20.2): the canvas is read-only. With the Pan tool or the laser pointer a
 * press reaches Svelte Flow, which pans (tables, notes and lines ignore the pointer while
 * presenting, see the style below); every other tool takes the press here. Parts 4 and 5 start
 * strokes and texts in this function.
 */
function handlePresentationPointerDown(event: PointerEvent) {
  const tool = layout.presentation.tool;
  if (tool === "pan" || tool === "laser") {
    return;
  }
  event.stopPropagation();
  event.preventDefault();
}
```

At the top of `handlePointerDownCapture` (line 1375, before `const target`):

```ts
if (layout.isPresenting) {
  handlePresentationPointerDown(event);
  return;
}
```

`handleDoubleClick` guard (line 1470): add `layout.isPresenting ||` as the first condition.

`handleContextMenu` (line 1529), first lines:

```ts
if (layout.isPresenting) {
  event.preventDefault();
  return;
}
```

Container class (line 1918): append ` {presentationCursor}` at the end of the class string.

`<SvelteFlow>`: add `elementsSelectable={!layout.isPresenting}` after `elevateNodesOnSelect`. (`nodesDraggable` and `nodesConnectable` already turn off through `canvas.isEditable`.)

In the component's `<style>` block (create one at the end of the file if there is none):

```css
/* Presenting (CV-20.2): tables, notes, groups, lines and their handles ignore the pointer, so a
   press anywhere pans or goes to the drawing tool. */
.is-presenting :global(.svelte-flow__viewport),
.is-presenting :global(.svelte-flow__viewport *) {
  pointer-events: none;
}
```

### 3. `apps/web/tests/e2e/presentation-read-only.spec.ts` (new)

Header comment in the style of `presentation-start-stop.spec.ts:1` to `:4`. Imports: `expect`, `test`, `type Page` from `@playwright/test`; `boxOf`, `card`, `clickHeader`, `emptyCanvasPoint`, `header`, `openSample`, `selectedTables`, `sides` from `./canvas-behavior-pages`. Locators:

```ts
const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const tool = (page: Page, name: string) =>
  page.getByRole("toolbar", { name: "Presentation tools" }).getByRole("radio", { name });
const modifier = process.platform === "darwin" ? "Meta" : "Control";
```

One `test.describe` per side (`for (const side of sides)`), tests (titles exact):

1. `CV-20.2 a press on a table never selects it, and a drag on a table pans the view` : `openSample(page, side)`; present; read `boxOf(card(page, "users"))`; `page.mouse.click` on its header center; `expect(selectedTables(page)).toHaveCount(0)` and the card has no selected state; drag from the header center by (120, 80) with `page.mouse.down/move/up` (steps 8); the card's box moved by about (120, 80) on screen (the view panned) and, after Escape, `clickHeader(page, "users")` still works and the table's saved position is unchanged (compare its box before presenting and after stopping, after the fit settles: use the same fit by pressing Shift+1 in both).
2. `CV-20.2 with the Pen tool a press on a table does not select or move it` : pick `tool(page, "Pen")`; press and drag on the `users` header; no selection; after Escape the card is where it was.
3. `CV-20.2 double-click and right-click do nothing while presenting` : double-click `emptyCanvasPoint(page)`: no new table (count of `[data-table-node]` unchanged); right-click a card header: `page.getByRole("menu")` has count 0.
4. `CV-20.2 editor shortcuts do nothing while presenting, and the zoom keys still zoom` : press `Delete`, `${modifier}+a`, `${modifier}+d`: table count unchanged and no selection; read the `users` card width, press `=`: the width grows; press `-`: it shrinks back (poll with `expect.poll`).
5. `CV-20.2 Ctrl/Cmd+Z while presenting does not undo the diagram, and editing works after stopping` : before presenting, add a table with the menu or shortcut the other specs use (`grep -n "Add table" canvas-behavior.spec.ts` for the step) and read the count; present; press `${modifier}+z`; count unchanged; Escape; `clickHeader(page, "users")` selects it (`selectedTables` count 1).

Use `expect.poll` for anything that settles after a frame; no fixed waits.

## Steps

1. `git pull`; make the edits in Code sections 1 and 2.
2. `bun run check` at the root; fix type errors only by following the names above.
3. Write the spec in Code section 3.
4. Commit `feat:[#388] presenting keeps the real canvas read-only, only pan, zoom and drawing undo work`, push, wait for CI (`gh pr checks 445 --watch`), fix what this part broke.

## Done when

- On the real canvas, nothing in the diagram can be changed while presenting, the zoom and fit keys work, and editing works again after stopping.
- `presentation-read-only.spec.ts` passes on both sides in CI, with the other e2e shards green.

## Review before ending

- If a test fails only on the preview side, the test is wrong (the preview is the reference); if it fails only on the real side, fix the real side.
- Tick this part in README Status (with the date) and rewrite README Handoff: name `handlePresentationPointerDown` as the place part 4 fills, and anything that did not work as written above.
