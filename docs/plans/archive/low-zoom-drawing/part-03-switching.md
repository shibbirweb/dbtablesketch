# Part 3: Switching

## Goal

Below the measured cut-off, when more tables are in view than the budgets file sets, Svelte Flow holds no table nodes and the part 2 layer draws them; click selects, double-click zooms to the table, drag pans (D3); above the cut-off the nodes come back.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 2; `measurements.md`; D3.
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10 on the branch after part 1: `apps/web/src/lib/features/canvas/canvas-view.svelte` (about 2,360 lines):
  - `detail` is `$derived(detailForZoom(flowViewport.zoom))` (`:178`); `requestViewport()` (`:252` to `:279`) asks the core with `session.setViewport({ rect, zoom, detail })` and puts the answer in `renderCache.replace(...)`; a pan inside the last answer asks nothing (`isViewCovered`, `:237`).
  - The build effect (`:330` to `:404`) turns `renderCache.objects` into Svelte Flow nodes and edges with `buildFlowElements(...)` (`flow-elements.ts:573`) and hands them over with `showInBatches(nodes, edges)` (`:506`), which adds many new nodes a batch per frame with a progress note (CV-16).
  - The core's answer at the compact level still holds the relationships in view (`RelationshipRender.from.table_id`, `to.table_id`), so the lines for the rectangles come from `renderCache.objects` filtered by `kind === "relationship"`.
- Selection: `SelectionState.select(id)` and `selectedIdSet` (`apps/web/src/lib/state/selection-state.svelte.ts:54`); zoom to selection is the command `view.zoomToSelection` (`canvas-view.svelte:1849` runs it through `run(...)`).
- From part 1: below 15% zoom with 500 or more tables in view (`measurements.md`); every miss was a main-thread task over 50 ms, so in the rectangles drawing the build effect must not build a node per table.
- From part 2 (Handoff): `table-rectangles-layer.svelte` (props `tables`, `lines`, `view`, `selectedTableIds`, `onSelectTable`, `onZoomToTable`; one `<canvas data-testid="table-rectangles">` with `pointer-events-none` and `data-drawn-tables`) and `table-rectangles.ts`. The layer reads `click` and `dblclick` from listeners on its canvas's parent element, counting only targets inside `.svelte-flow__pane`, so it must sit inside an element that also contains the Svelte Flow pane and covers the viewport's box (the view x, y are relative to it). The pane's own click clears the selection first (bubbling), so check the clicked table ends selected. `canvas-view.svelte`'s wrapper has `ondblclick={handleDoubleClick}` (near `:2122`), which adds a table on empty canvas: it must do nothing while the rectangles drawing is on.

## Code

- Files:
  - `apps/web/src/lib/features/canvas/canvas-geometry.ts`: next to the level of detail cut-offs,
    ```ts
    /** Below this zoom, with at least `rectanglesDrawingFromTablesInView` tables in view, tables are drawn as rectangles on one canvas (PF-01.6, measured in the low zoom plan). */
    export const rectanglesDrawingBelowZoom = 0.15;
    export const rectanglesDrawingFromTablesInView = 500;
    export function isRectanglesDrawing(zoom: number, tablesInView: number): boolean { return zoom < rectanglesDrawingBelowZoom && tablesInView >= rectanglesDrawingFromTablesInView; }
    ```
    and the same two numbers in `performance-budgets.json` under `canvas` (`rectanglesDrawingBelowZoom`, `rectanglesDrawingFromTablesInView`), with a unit test `PF-01.6 the switch reads the same numbers as the budgets file` (Vitest reads the JSON with `node:fs`, as the speed spec does) and `PF-01.6 tables are drawn as rectangles only below 15% with 500 or more in view`.
  - `canvas-view.svelte`: `const tablesInViewCount = $derived(...)` counted from the light index (`index.tables`) against the current view rectangle (cheap: one pass over the index, no DOM), and `const isDrawingRectangles = $derived(isRectanglesDrawing(flowViewport.zoom, tablesInViewCount))`. Expose it on `CanvasState` (`canvas.isDrawingRectangles`) for `diagram-canvas.svelte` and the tests.
    - While it is true, the build effect builds no table nodes and no edges: pass only groups and notes to `buildFlowElements` (filter `source.objects` by kind) so Svelte Flow holds no table nodes (PF-01.6); when it turns false, the next build makes the nodes again (the batches and the progress note handle the jump).
    - Requests to the core go on as now (the worker does the work; the main thread only stores the answer).
  - `canvas-view.svelte` (not `diagram-canvas.svelte`, so the layer shares the pane's box and parent): render the part 2 layer inside the wrapper that holds the `<SvelteFlow>` element, after it, only while `isDrawingRectangles`, with `tables` from `index.tables`, `lines` from the render cache's relationships, the view from `ViewportState` (`x`, `y`, `zoom`, `width`, `height`), `selectedTableIds` from the selection, `onSelectTable` → `selection.select(id)`, `onZoomToTable` → `selection.select(id)` then run `view.zoomToSelection` (D3). A drag pans Svelte Flow beneath (the layer takes no pointer events). `handleDoubleClick` returns at once while `isDrawingRectangles` (no table is added on a double-click there). The view for the layer is Svelte Flow's viewport (`flowViewport`) and the wrapper's size.
  - While drawing rectangles, the lasso, hover cards, context menus on tables and table drags are off (D3); keyboard selection and Delete on a selected table work as anywhere.
  - Unit tests for any new pure helper (counting tables in view) in `canvas-geometry.test.ts` or a new test file, titles naming PF-01.6.
- Pattern to copy: the detail cut-offs in `canvas-geometry.ts:17` to `:26`; the batch building in `showInBatches`.
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas --reporter=dot`, `bun run check`. Then push and read the `performance` job: PF-01.4 and PF-01.5 still within budgets, and `canvas-low-zoom-measure.spec.ts`'s 5,000-table rows at 12% and 10% should now print far fewer long tasks (copy the new lines into `measurements.md` under a "After part 3" heading).

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Follow the Code section (clean stop point: commit after the switch and the budgets numbers, before the layer is rendered).
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit (the `performance` job too) and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with its tests.
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Re-read D3 and D11 against what was built.
- Tick this part in README Status and rewrite README Handoff.
