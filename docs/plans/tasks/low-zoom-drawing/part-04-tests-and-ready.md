# Part 4: Tests and ready

## Goal

The PF-01.6 speed test (5,000 tables at 10% within the PF-01.4 budgets, replacing the measuring spec), e2e tests of the switch (rectangles below the cut-off with many tables, nodes above it, never on the design preview's samples), the final numbers in `measurements.md`, the CHANGELOG line, every check green and the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 3; `docs/plans/acceptance/07-platform.md` line 49.
- The files the Code section names, by line range.

## Known facts

- From part 3 (Handoff): the switch is `isRectanglesDrawing(zoom, tablesInView)` with `rectanglesDrawingBelowZoom` 0.15 and `rectanglesDrawingFromTablesInView` 500 (`apps/web/src/lib/features/canvas/canvas-geometry.ts`, the same numbers in `performance-budgets.json` under `canvas`). The layer is `[data-testid=table-rectangles]` with `data-drawn-tables`; while it is on there are no table nodes (`.svelte-flow__node` holding `[data-testid=table-name]`). `canvas.isDrawingRectangles` is not in the DOM. Click selects, double-click selects and zooms to the selection, right-click opens no menu, Shift-drag pans (D3).
- The speed helpers are in `apps/web/tests/performance/canvas-speed-pages.ts` (`measurePan`, `saveViewAt`, `describeFrameReport`, `budgets`); `measurePan` counts drawn tables from `data-drawn-tables` when the layer is shown. `canvas-low-zoom-measure.spec.ts` is report only and is replaced in this part. `checkBudgets` lives in `canvas-speed.spec.ts`.
- `waitForCanvas` (`apps/web/tests/e2e/canvas-diagrams.ts`) waits for a table node or the layer. `openSample(page, "preview" | "real", "online-shop" | "blog")` opens the design preview's samples (`canvas-behavior-pages.ts:21`). The zoom out key is `-` (CV-17.2), steps down to 10%.
- A 1280 by 720 e2e view at 10% meets about 550 tables of a 25-column generated grid (part 3), so e2e tests that need the rectangles use 2,000 tables at 10%.

## Code

- Files:
  - `apps/web/tests/performance/canvas-low-zoom-speed.spec.ts` (new; delete `canvas-low-zoom-measure.spec.ts`): one test, `PF-01.6 panning 5,000 tables at 10% draws them as rectangles and stays within the frame and long-task budgets`. Add `"5000": 0.2` to `droppedFrameShareByTableCount` in `performance-budgets.json`. Up to `budgets.attemptsPerScenario` attempts like `checkBudgets` (move `checkBudgets` into `canvas-speed-pages.ts` with a `zooms` parameter if that is simpler, keeping the PF-01.4 and PF-01.5 tests unchanged). Before measuring, assert the layer is visible, `data-drawn-tables` is at least 500, and no table node is in the DOM. Print and attach the lines as now.
  - `apps/web/tests/e2e/canvas-rectangles-drawing.spec.ts` (new), each test on its own page, the view saved before opening (copy `saveViewAt`'s `addInitScript` into the spec or import it from `../performance/canvas-speed-pages`):
    1. `PF-01.6 below 15% with many tables in view the tables are rectangles and no table nodes`: `generateDiagram(2000)` at 10%; the layer is visible, `data-drawn-tables` at least 500, table nodes count 0.
    2. `PF-01.6 zooming in to 15% brings the table nodes back`: the same at 10%, then press `=` until the zoom is 25% (two steps: 10 to 25%); the layer is gone and table nodes show.
    3. `PF-01.6 a small diagram at 10% keeps its table nodes`: `generateDiagram(100)` at 10%; no layer, table nodes show.
    4. `PF-01.6 a click on a rectangle selects its table and a double-click zooms to it`: `generateDiagram(2000)` at 10%; click the screen point of `table_0001`'s centre (compute it from the saved view and the grid: column 0, row 0, cell 360 by 220, the table at the cell's top left with the generated size, or read the canvas box and the view); the Inspector shows `table_0001`; double-click the same point; the zoom is now at least 45% (`canvasViewport(page)` from `canvas-diagrams.ts`) and the table node `table_0001` is visible.
    5. `PF-01.6 the design preview's samples never switch` (for each side and both samples): `openSample(page, side, sample)`, press `-` until the zoom reads 10% (the status or `canvasViewport`); no `[data-testid=table-rectangles]`.
  - `CHANGELOG.md`, `### Added`, first line: `- Zoomed far out on a large diagram (below 15% with 500 or more tables in view), tables are drawn as plain colored rectangles with thin lines between them, so panning stays smooth with thousands of tables; click a rectangle to select its table, double-click to zoom to it, and zoom back in for the full tables.`
  - `docs/plans/tasks/low-zoom-drawing/measurements.md`: a "Final" table from the PF-01.6 run (the run id and the line).
  - The pull request description (`gh pr edit 529 --body-file ~/prefetch/dbtablesketch/low-zoom-drawing/pull-request.md`): what changed (the saved view fix, the measurements, the rectangles drawing and its switch), PF-01.6 covered by `canvas-low-zoom-speed.spec.ts`, `canvas-rectangles-drawing.spec.ts`, `table-rectangles.test.ts` and `canvas-geometry.test.ts`, D3 and D6 in a line each, `Part of #256`, a test plan of plain bullets; then `gh pr ready 529`.
- Pattern to copy: `canvas-speed.spec.ts` for the speed test; `apps/web/tests/e2e/canvas-large-saved-view.spec.ts` (part 1) for opening a large generated diagram at a saved view.
- Local checks: `bun run check`; never Playwright locally. Push, then read the `performance` and e2e jobs with `gh pr checks 529` and `gh run view --job <id> --log-failed`; RL-09.2 (`relationships.spec.ts`) is a known flake: re-run the job once before treating it as this part's failure.

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#256] speed and behavior tests for the rectangles drawing`), push, wait for every check (e2e shards, performance, CodeQL) and fix what this part broke; then write the pull request description and run `gh pr ready 529`.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with its tests.
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Re-read D3 and D11 against what was built.
- Tick this part in README Status and rewrite README Handoff.
