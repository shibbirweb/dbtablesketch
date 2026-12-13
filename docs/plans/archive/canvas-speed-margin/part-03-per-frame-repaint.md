# Part 3: stop the full-document repaint on every pan frame

## Goal

Find what repaints the whole document on about half the pan frames at 2,000 tables and 15% (findings M5: `#document` `Paint` 122 to 131 times per pan, each followed by a main-thread `Layerize` of every paint chunk), and move that work to layers that only move, so the 2,000-table 15% scenarios fit their budgets with margin while every compared pixel stays as it is.

## Read first

1. This plan's README (Rules, Decisions D3 to D7, Handoff: measuring on CI and the reading scripts in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/`, `count-events.ts` and `paint-events.ts` in particular).
2. `findings.md`, section M5 only.
3. `apps/web/src/lib/features/canvas/canvas-view.svelte`: the container (`diagram-canvas`, its `style` with `background-position`), `gridPosition` (near line 2329), the view-moving flag and `currentBatchSize()` (lines 160 to 200, 400 to 420, 645 to 710), `<SvelteFlow ... onlyRenderVisibleElements>`.
4. `gridOffsetOnScreen` in `apps/web/src/lib/features/canvas/canvas-geometry.ts`, `.blueprint-grid` in `packages/ui/src/theme.css` (near line 179).
5. `apps/web/src/lib/features/canvas-ui/canvas-minimap.svelte` (the card and the view rectangle).
6. `apps/web/tests/performance/canvas-speed-pages.ts`: `measurePan` and the traced measurement (near line 726 to 800), `panInASquare`, `lassoThenPan`, `presentWithDrawings`.

## Known facts

1. The real canvas draws the blueprint grid (the default grid style, so every speed scenario has it) as the container's own background and moves it by writing `background-position` on every view change. A background change repaints the whole container, the root of everything on the canvas: the prime suspect for the per-frame `#document` paint. The design preview draws the same grid as the background of its scrolled board (`bg-local`), which the browser scrolls without repainting; never change the preview.
2. The grid's lines are 24 px apart on screen with a stronger one every 120 px, independent of zoom; `gridOffsetOnScreen` already snaps the offset to whole device pixels. So the same pixels come from a grid element of its own, behind the flow, sized one 120 px cell larger than the view on each side, with the `.blueprint-grid` background at a fixed position and moved by `transform: translate(<offset modulo 120 in device-pixel-snapped CSS pixels>)`, promoted once for good (`will-change: transform` on that one small element is cheap, unlike part 2's hint on the whole viewport). A translate by whole device pixels rasters identically.
3. Other per-frame candidates from M5: the minimap's view rectangle (node 9, 200 by 160) and its `backdrop-blur` card; Svelte Flow mounting and unmounting nodes at the view's edge (`onlyRenderVisibleElements`). The minimap's repaint is small by itself, but any repaint makes the main thread rebuild its layer list (`Layerize`), so it may matter too.
4. Attribute before changing: the traced measurement (D4, not budgeted) can run variants with a style tag added by the test only, for example `.diagram-canvas { background-image: none }` (grid off) and `[data-minimap] { display: none }` (minimap off), each traced separately, and `count-events.ts` / `paint-events.ts` then show which one removes the `#document` paints and the `Layerize` time. The variants exist only in the traced measurement on CI and are removed (or kept, documented, still unbudgeted) before the part ends; budgeted attempts never get them.
5. M5 explains why part 2's smaller batches did nothing: with `onlyRenderVisibleElements` Svelte Flow mounts a table when the pan brings it into view, not when a batch adds it to `nodes`. Decision D7 removes Code step 2 of part 2 (`nodesPerBatchWhileMoving`, `currentBatchSize()`, the view-moving flag) unless this part's measurements show it helps once the repaint is gone.
6. The 52 ms `Worker.onmessage` frame in M5 attempt 3 (the core's answer and the rebuild, C5) is a separate cause; record whether it still appears, but do not change it in this part.
7. Runner noise is large: compare the same scenario before and after on the slower runners (lasso busy above 70%), with at least three attempts.

## Code

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte`, perhaps a small `canvas/blueprint-grid-layer.svelte`, perhaps `canvas-ui/canvas-minimap.svelte`, `apps/web/tests/performance/canvas-speed-pages.ts` (variants of fact 4), a Vitest test for any pure helper (the offset modulo a cell), `CHANGELOG.md` (one line under `## [Unreleased]` once a measured improvement holds, for example "Panning a large diagram at low zoom is smoother."), `findings.md` (section M6), this plan's README.

1. Variants in the traced measurement (fact 4): baseline, grid off, minimap off; push and run at least two performance attempts; read each variant's `#document` paints, `Layerize`, `Commit` and tasks over 30 ms. Write the table into M6 before changing app code.
2. For each candidate the variants convict: the grid as its own promoted, translated element (fact 2) in place of the container's `background-position`; the minimap's view rectangle and card kept from repainting the document (for example its own layer or `contain: strict`, checked against its parity screenshot). Keep the dots grid (`DotGrid`) as it is unless it shows the same problem.
3. Remove part 2's step 2 (D7) unless step 1's numbers say otherwise; keep `isViewMoving` only if something still uses it.
4. `findings.md` M6: variants, what changed, and per 2,000-table scenario at 15% (and the 35% scenarios, which part 2's hint broke) the dropped share, longest task, tasks over 30 ms and `Layerize` before and after.

## Steps

1. `git pull` on `fix/canvas-speed-margin`.
2. Code step 1; `bun run check`; commit (`test:[#694] ...`), push, measure on CI as the README Handoff says.
3. Code steps 2 and 3; `bun run check` and `bunx --bun vitest run src/lib/features/canvas` in `apps/web`; commit (`fix:[#694] ...`), push, at least three performance attempts; read the traces.
4. Wait for every check on the head commit (29), the parity shards included; fix what this part broke. Known near-flakes (PF-03.1, RL-09.2, PG-11.2) are re-run once.
5. Write M6, the CHANGELOG line if the improvement holds, README Status and Handoff; commit (`docs:[#694] ...`) and push.

## Done when

- When the trace shows the per-frame `#document` repaint gone (or the remaining cause named with numbers), the 2,000-table 15% scenarios pass their budgets on at least three attempts with no task over 50 ms and the dropped share clearly under 20% on the slowest runner measured, the design parity and behavior tests pass, and every check on the head commit passes.

## Review before ending

- The still canvas is unchanged (parity shards green); the preview unchanged; no budget in `performance-budgets.json` changed; no em-dash characters; temp files only in `~/prefetch/dbtablesketch/canvas-speed-margin/`.
- Tick this part in README Status and rewrite README Handoff (what changed, before and after numbers, what part 4 should watch).
