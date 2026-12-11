# Part 3: Canvas keys

## Goal

TH-04.2: Tab between tables (panning to ones out of view), arrows one grid step (Shift larger) as one undo step per run, Enter to the inspector, with tests naming it.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) D4: Enter and Space on a focused table select it and open it in the Tables list, as the preview (TH-04.2 reworded). D5: the same keys on both pages through shared helpers, the preview's look unchanged. D7: Shift+Enter and Shift+Space add a focused table to the selection or take it out, on both pages.
- (2026-12-11, adviser) Part 2 built `features/shell/focus-outside-region.ts` (`focusOutside(region, direction)`, `leaveRegionOnTab`, `focusCanvasRegionFromInside`) and `features/shell/region-cycle.ts` (`editorRegionAttribute`, `canvasRegionName`); reuse them, do not write new ones. A region gets `tabindex="-1"` only while it has focus (`focusRegion`); `isOnCanvas` (`commands/command-registry.ts`) also accepts the canvas region itself; group and note node wrappers are `focusable: false` (`flow-elements.ts`), so on the real canvas the table nodes are the only node Tab stops.
- (2026-12-11, adviser) Part 2's Handoff (item 6): a note's color and size come from its toolbar, shown only when the note is selected, and Enter on a note starts writing. Check whether a note can be selected by keyboard on both pages; if not, Space on a focused note selects it (both pages, one small change), else write what exists in `coverage.md`.
- (2026-12-11, adviser) Real canvas: `features/canvas/canvas-view.svelte` runs Svelte Flow with `onlyRenderVisibleElements` and `disableKeyboardA11y` (re-find with `grep -n`), so tables out of view are not in the DOM; `index.tables` (the light index, entries with `x`, `y`, `w`, `h`) has every table; `viewport.centerOn(box: Rect)` (`state/viewport-state.svelte.ts`) pans at the current zoom; `canvas.callbacks.revealTableInList(tableId)` opens a table in the Tables list (`features/shell/diagram-editor.svelte`); `selection.select(tableId)`; the arrow keys are the `canvas.nudge*` registry commands (`commands/editor-commands.ts`, one undo step per 0.8 s run, SE-11).
- (2026-12-11, adviser) Preview: `features/design-preview/canvas/table-node.svelte` gives each card `role="button"`, `tabindex=0` and an Enter or Space `onkeydown` calling `onSelectWithKeyboard` (`preview-canvas.svelte`, `onSelectWithKeyboard={(tableId) => ...}`); every table is in its DOM.

## Code

Files: `features/canvas-ui/canvas-tab-order.ts` and `canvas-tab-order.test.ts` (new), `features/canvas/canvas-view.svelte` (or a small `features/canvas/canvas-keyboard.ts` it calls, if the handler passes about 40 lines), `features/canvas/nodes/table-node.svelte` (and the compact, keys and collapsed table nodes if they are separate wrappers), `features/design-preview/canvas/table-node.svelte`, `features/design-preview/canvas/preview-canvas.svelte`, `apps/web/tests/e2e/canvas-keyboard.spec.ts` (new), `coverage.md`.

1. `canvas-tab-order.ts`: `canvasTabOrder(objects: readonly { id: string; y: number; x: number }[], rowTolerance: number): string[]`: sort by `y`, start a new row when an object's top is more than `rowTolerance` below the row's first top, each row by `x`, ties by `id`. Pure, no DOM. The callers pass half a table header as `rowTolerance` (find the header height constant in `canvas-ui/table-card/`). Vitest: "TH-04.2 canvas objects are ordered top to bottom, then left to right" (rows, ties, an empty list, one object).
2. Real Tab and Shift+Tab: a keydown (capture) on the canvas container when focus is on a table node (`event.target.closest(".svelte-flow__node")` of a table type) and no Ctrl, Meta or Alt: the order is `canvasTabOrder(index.tables...)`; the next table's id in `direction`; none left: `focusOutside(canvasRegion, direction)`; otherwise `preventDefault`, and if its node is not in the DOM call `viewport.centerOn(entry box)`, wait for the node (poll on `requestAnimationFrame`, at most about 1 s, then give up quietly), then `node.focus()`. Tables only in this part (notes and group headers keep their DOM order; write in Handoff if the mixed order needs more). Comment icons inside a table stay where the browser puts them: if Tab from a table would skip them, write it in `coverage.md` Result instead of building more.
3. Real Enter and Space (no Shift) on a focused table node: `selection.select(tableId)` and `canvas.callbacks.revealTableInList(tableId)`, focus stays on the table. Shift+Enter and Shift+Space: toggle the table in the selection (find the selection's toggle or add method used by Shift+click in `handleNodeClick`). Space must not start the hold-Space pan when focus is on a table node (`handleKeyDown` sets `isSpaceHeld`): skip it there.
4. Preview: the same Tab order through `canvasTabOrder` over its tables (a keydown on its canvas region, focusing the next card and scrolling it into view with `scrollIntoView({ block: "nearest", inline: "nearest" })` or its own pan, whichever its canvas uses for Locate); Shift+Enter and Shift+Space toggle the card in the selection beside the existing Enter and Space in `table-node.svelte`. The look stays the same; parity shards must stay green.
5. Notes by keyboard: as the second part 2 fact above.
6. Arrows: nothing to build (SE-11); the e2e test reaches the table by Tab, not a click.
7. E2e `canvas-keyboard.spec.ts`, both pages (the same steps through the helpers in `canvas-behavior-pages.ts`), each test its own page: "TH-04.2 Tab moves between tables in reading order and pans to one out of view", "TH-04.2 Shift+Tab from the first table leaves the canvas backward", "TH-04.2 arrows move a table reached by Tab one grid step, Shift four, and one undo puts it back", "TH-04.2 Enter opens the focused table in the Tables list", "TH-04.2 Shift+Enter adds a focused table to the selection". For the pan, zoom in (or use a diagram large enough) so the next table starts out of view, and check it ends inside the canvas box.
8. Fill Result in `coverage.md` for the TH-04.2 rows and the TH-04.1 canvas objects row's select item.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas-ui src/lib/features/canvas src/lib/commands`, `bun run check`.

## Steps

1. `git pull` on `feat/keyboard-and-screen-readers`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#262] ...` or `test:[#262] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
