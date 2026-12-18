# Part 3: the real canvas follows Optimized view

## Goal

With Optimized view off the real canvas keeps every row at every zoom (no levels of detail, no rectangles); with it on, today's PF-01.2 levels and PF-01.6 rectangles, switching at once without a reload; the PF-01.4 to PF-01.6 speed specs switch it on (D3) (CV-25.2, CV-25.3).

## Read first

1. This plan's README (Rules, D1 to D3, Handoff: what part 2 left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25, CV-03.3, CV-22; `07-platform.md` PF-01.2, PF-01.4 to PF-01.6.
3. `apps/web/src/lib/features/canvas/canvas-geometry.ts` (`detailForZoom`, `isRectanglesDrawing`) and its test.
4. `apps/web/src/lib/features/canvas/canvas-view.svelte` lines ~190 to 340 (`detail`, the rectangles switch at ~239, the viewport requests at ~308 and ~334) and `diagram-canvas.svelte` (~64, `isNameOnlyLevel`).
5. `apps/web/src/lib/features/diagrams/view-preferences.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte` (where `ViewPreferences` is created) and `design-preview/canvas/shown-column-display.ts` (the preview's rule, to match).
6. Tests: `apps/web/tests/e2e/canvas-optimized-view.spec.ts`; the specs that rely on levels of detail or rectangles: `canvas-large-diagram.spec.ts`, `canvas-rectangles-drawing.spec.ts`, `canvas.spec.ts`, `canvas-behavior.spec.ts`, `canvas-lines-in-view.spec.ts`, `design-parity-large-diagram.spec.ts` (and their helpers `canvas-diagrams.ts`, `design-parity-pages.ts`); `apps/web/tests/performance/canvas-speed.spec.ts`, `canvas-low-zoom-speed.spec.ts`, `canvas-speed-pages.ts`.

## Known facts

1. The owner approved the preview's switch on 2026-12-18 (D1 closed). The real canvas must now match it: off keeps every row at every zoom, on uses the levels (full from 50%, keys from 25%, names below) and, below 15% with 500 or more tables in view, the rectangles.
2. The canvas asks the core for render data at a detail (`viewport.set` with `detail`), chosen today by `detailForZoom(zoom)`; with the switch off it must ask for `"full"` at every zoom (stubs stay compact: part 1's far ends are not a level).
3. The switch is stored under `dbtablesketch.view-preferences` as `{"isOptimizedViewOn":true}`; tests can set it before the page opens (`context.addInitScript` or a storage state).
4. Many existing tests and the speed checks were written for the levels and rectangles; with the new default they must switch Optimized view on first (D3), or they test the wrong thing.

## Code

Files: `canvas-geometry.ts` and its test, `canvas-view.svelte`, `diagram-canvas.svelte`, `diagram-editor.svelte` (pass the editor's `ViewPreferences`, or its flag, down to the canvas), the test files above as needed, `canvas-optimized-view.spec.ts`, this README.

1. `canvas-geometry.ts`: `detailForZoom(zoom, isOptimizedViewOn)` returns `"full"` when off; `isRectanglesDrawing(zoom, tablesInView, isOptimizedViewOn)` returns false when off. The preview's `shown-column-display.ts` passes `true` where it already gates on the switch (keep its behavior). Unit tests for both, off and on (`test("CV-25.2 ...")`, `test("CV-25.3 ...")`).
2. The real canvas reads the flag (a prop from `diagram-editor.svelte`, or the context it already uses for editor state) and passes it to every call above; turning the switch changes `detail` and the rectangles at once: the next viewport request asks for the new detail, the rectangles canvas turns on or off without a reload.
3. Tests that rely on levels or rectangles switch Optimized view on before opening the page (one shared helper, for example `withOptimizedView(context)` in `canvas-diagrams.ts`); the speed specs (`canvas-speed.spec.ts`, `canvas-low-zoom-speed.spec.ts`) do the same in `canvas-speed-pages.ts`, so PF-01.4 to PF-01.6 measure what their budgets were set for (D3). Do not change any budget.
4. `canvas-optimized-view.spec.ts`: the real-canvas halves: `CV-25.2 with Optimized view off the real canvas keeps every row at every zoom` (zoom to 33% and 10%: rows still drawn; with 500 or more tables at 10%, table nodes, not the rectangles canvas); `CV-25.3 with Optimized view on the real canvas hides rows when zoomed out and draws rectangles, at once` (turn it on in Preferences without a reload: keys at 33%, names at 10%, rectangles at 10% with 500 or more tables).
5. CV-03.3's tests (part 1) still pass with the switch off and on (add the switch to its 35% and 15% cases if they rely on a level).

## Steps


1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.2 and CV-25.3 tests and the PF-01.4 to PF-01.6 speed checks pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
