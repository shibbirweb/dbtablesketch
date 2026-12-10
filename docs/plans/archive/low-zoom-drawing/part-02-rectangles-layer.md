# Part 2: Rectangles layer

## Goal

A `<canvas>` layer that draws the tables in view as plain colored rectangles, and the relationships as hairlines between table centres, from the light index (`DiagramIndex`) under the current viewport, with its geometry in a tested module; not switched on yet (part 3).

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `measurements.md` and Handoff from part 1; D11 and D3.
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10 on `976727d`: the real canvas is `apps/web/src/lib/features/canvas/diagram-canvas.svelte` (240 lines): it renders `<CanvasView {session} {index} {renderCache} {documentVersion} />` inside a `SvelteFlowProvider` (`:162` to `:166`) and the minimap from the light index (`minimapTables` at `:97` to `:106`: `index.tables` mapped to `{ id, x, y, width, height, color: tableColorStyle(table.color) }`).
- `tableColorStyle(color)` (`apps/web/src/lib/features/canvas/table-colors.ts:22`) returns a CSS value: `var(--table-<name>)` for a palette color, the hex for a custom one, `var(--muted-foreground)` for none. A `<canvas>` cannot use `var(...)`: resolve each distinct value once with `getComputedStyle(element).getPropertyValue("--table-<name>")` (or by setting it as a style on a hidden probe element and reading `color`), and again when the theme changes (the `dark` class on `<html>`; a `MutationObserver` on its `class` attribute).
- The light index is `DiagramIndex` (`apps/web/src/lib/state/diagram-index.svelte.ts`): `entries` and `tables` (`IndexEntry`: `id`, `x`, `y`, `w`, `h`, `color`, `collapsed`, ...). It has no relationships; the lines come from the render cache (`RelationshipRender.from.table_id` and `to.table_id`, `packages/core-protocol/src/render.ts:93`) or from a list part 3 passes. This part takes `lines: readonly { fromTableId: Id; toTableId: Id }[]` as a prop and leaves where it comes from to part 3.
- `ViewportState` (`apps/web/src/lib/state/viewport-state.svelte.ts`) holds `x`, `y`, `zoom`, `width`, `height` of the screen view (`$state`), `viewRect()` the diagram rectangle in view. Screen point = diagram point times zoom plus (x, y).
- From part 1 (Handoff, `measurements.md`): the drawing applies below 15% zoom with 500 or more tables in view (part 3 adds the budgets keys); every miss measured was a main-thread task over 50 ms (61 to 107 ms), not dropped frames, so the layer must draw in short frames: no per-table DOM, no work per table outside the draw, and a draw of about 1,000 to 3,000 rectangles well under 16 ms.

## Code

- Files:
  - `apps/web/src/lib/features/canvas/table-rectangles.ts` (new), pure and tested:
    ```ts
    // The rectangles drawing (PF-01.6, D11): below the name-only cut-off with many tables in view,
    // tables are plain colored rectangles on one <canvas>. Pure geometry, so it is tested without a browser.
    export type RectangleTable = { id: Id; x: number; y: number; w: number; h: number; color: string };
    export type ScreenView = { x: number; y: number; zoom: number; width: number; height: number };

    /** The tables whose rectangle meets the view, in index order. */
    export function tablesInView(tables: readonly RectangleTable[], view: ScreenView): RectangleTable[];
    /** A table's rectangle on screen, in CSS pixels, at least 1 px wide and high. */
    export function screenRectangle(table: RectangleTable, view: ScreenView): { x: number; y: number; width: number; height: number };
    /** The table under a screen point, the last drawn (topmost) first, or null. */
    export function tableAtPoint(tables: readonly RectangleTable[], view: ScreenView, screenX: number, screenY: number): Id | null;
    /** A line's ends: the two tables' centres on screen, or null when one table is unknown. */
    export function lineEnds(line: { fromTableId: Id; toTableId: Id }, tablesById: ReadonlyMap<Id, RectangleTable>, view: ScreenView): { fromX; fromY; toX; toY } | null;
    ```
  - `apps/web/src/lib/features/canvas/table-rectangles.test.ts` (new), titles naming PF-01.6: `PF-01.6 only tables that meet the view are drawn`, `PF-01.6 a rectangle is placed and sized by the zoom and at least 1 px`, `PF-01.6 a point finds the topmost table under it`, `PF-01.6 a line runs between the two table centres and is left out when a table is unknown`.
  - `apps/web/src/lib/features/canvas/table-rectangles-layer.svelte` (new): props `{ tables: readonly IndexEntry[]; lines: readonly { fromTableId: Id; toTableId: Id }[]; view: ScreenView; selectedTableIds: ReadonlySet<Id>; onSelectTable?(tableId: Id): void; onZoomToTable?(tableId: Id): void }`. One `<canvas data-testid="table-rectangles" aria-hidden="true">` filling the canvas area (absolute, inset 0), sized to its box times `devicePixelRatio`. Draws on the next animation frame after any prop change (one pending frame at a time): clear; lines first as 1 px hairlines in the resolved line color (the token the canvas uses for lines; find it in `canvas-view.svelte` or `app.css`); then each table in view as a filled rectangle in its resolved color mixed toward the card color like the minimap (55% color, or simply the resolved color with 0.6 alpha over the card color), with a 2 px outline in the selection color for selected tables. A `data-drawn-tables` attribute on the canvas holds the count drawn in the last frame (tests read it). Pointer: `click` selects through `tableAtPoint`, `dblclick` zooms; the layer does not stop `pointerdown`, so a drag still pans Svelte Flow's viewport beneath (check: put the layer above the Svelte Flow pane with `pointer-events: none` and do the hit test from a listener on the canvas section instead, if pointer events on the layer block the pan). Colors are resolved once per distinct CSS value and again on a theme change (fact above).
  - Not wired into `diagram-canvas.svelte` yet (part 3).
- Pattern to copy: the minimap's color mixing (`apps/web/src/lib/features/canvas-ui/canvas-minimap.svelte:80` to `:88`); a frame loop with injected `requestFrame` (`apps/web/src/lib/features/canvas-ui/edge-scroll.ts:57`).
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas/table-rectangles.test.ts --reporter=dot`, `bun run check`.

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit (the `performance` job too) and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with its tests.
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Re-read D3 and D11 against what was built.
- Tick this part in README Status and rewrite README Handoff.
