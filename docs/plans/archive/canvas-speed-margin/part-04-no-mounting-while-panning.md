# Part 4: no mounting and unmounting on every pan frame

## Goal

A pan inside the area the core already answered for changes no DOM, so the per-frame layer update (`Layerize`, findings M6: 3 to 5 ms on every frame, 795 to 1,217 ms per pan on the slower runners) stops, and the 2,000-table 15% scenarios fit their budgets on the slowest runners, while every compared pixel stays as it is.

## Read first

1. This plan's README (Rules, Decisions D7 to D9, Handoff: measuring on CI and the scripts in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/`, `summarize-variants.sh` and `frame-events.ts` in particular).
2. `findings.md`, section M6 only.
3. `apps/web/src/lib/features/canvas/canvas-view.svelte`: `subscriptionRect`, `viewRectWithMargin`, `isViewCovered`, `requestViewport` and the batched drawing (`nodesPerBatch`, `drawBatch`), `<SvelteFlow ... onlyRenderVisibleElements>`.
4. `apps/web/src/lib/features/canvas/plain-lines-layer.svelte` (the pattern to copy: lines drawn for the view plus half a screen, a set that changes only when the view leaves it).
5. `apps/web/tests/performance/canvas-speed.spec.ts` (the scenarios and zooms, `panZooms` 1, 0.35, 0.15) and the `canvas` block of `performance-budgets.json`.
6. In `node_modules/@xyflow/svelte` (the installed version only), how `onlyRenderVisibleElements` picks the visible nodes and edges (search the package's `dist` for `onlyRenderVisibleElements`), to know what it mounts and unmounts per frame.

## Known facts

1. M6: with the grid, the minimap and the viewport's transform all ruled out, every pan frame still runs layout, a small `#document` paint and `Layerize` over the paint chunks of the 900 or so tables in view; the style and layout invalidations come from Svelte inserting and removing keyed list elements, Svelte Flow mounting and unmounting tables and lines at the view's edge (`onlyRenderVisibleElements`).
2. The canvas already culls: `nodes` and `edges` hold only what the core sent for the subscription rectangle (the view plus half a screen on each side), and a new answer is asked only after about a quarter screen of panning (`isViewCovered`). So Svelte Flow's own culling on top of that is a second, per-frame culling of a list that is already small enough to be mounted whole; the plain lines layer already works the "whole set, changed only when the view leaves it" way.
3. Option A: `onlyRenderVisibleElements` off, so Svelte Flow mounts every node and edge in `nodes` and `edges`, and a pan between two answers is a transform only. Cost: up to about four times as many elements mounted (the subscription rectangle is twice the view in each direction), more paint chunks for any paint that still happens, more memory, and bigger mount bursts when an answer arrives (the batched drawing spreads those, `nodesPerBatch`). Measure it, do not assume it.
4. Option B, only if A costs too much somewhere (memory, the 35% or 100% scenarios, the drawing progress label staying up, the large-diagram e2e tests): keep Svelte Flow's culling off only where it helps (for example at the compact detail level, or when the subscription holds fewer than a measured number of tables), or cull in our own code with hysteresis (mount what is within the view plus a margin, unmount only past a larger margin), so a pan mounts and unmounts in steps, not on every frame.
5. Budgets in `performance-budgets.json` and the PF-01.6 cut-off stay as they are (D9). The behavior and parity tests (selection, lasso, drag at the view's edge with `CV-01.4`, keyboard focus, presentation, focus mode) must stay green: `onlyRenderVisibleElements` may hide bugs where something assumed off-screen nodes are not in the DOM (for example `countDrawnTables` in the speed tests, focus order, accessibility tree size).
6. The traced variant mechanism stays (`traceVariants`, D8): a variant with the option under test can be traced against the baseline before the app changes.
7. Runner noise is large: judge on the slower runners (lasso busy above 70%) and over at least three attempts.

## Code

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte`, perhaps a small culling helper with a Vitest test, `apps/web/tests/performance/canvas-speed-pages.ts` (counts if they assumed culling), `CHANGELOG.md` (one line under `## [Unreleased]`, for example "Panning a large diagram at low zoom is smoother.", together with part 3's change, once the improvement holds), `findings.md` (section M7), this plan's README.

1. Option A behind a constant, traced as a variant first if that is quicker than a commit; then the change itself; three or more performance attempts. Read `Layerize`, `#document` paints, mount bursts on answer frames, busy and dropped shares at 15% and 35% for 500 and 2,000 tables, and the 100% scenarios.
2. Option B only per fact 4.
3. `findings.md` M7: what changed and the numbers before (M6 step 2) and after, per scenario, slowest runner first; whether the `Worker.onmessage` frame (C5) still shows.

## Steps

1. `git pull` on `fix/canvas-speed-margin`.
2. Code step 1; `bun run check` and `bunx --bun vitest run src/lib/features/canvas` in `apps/web`; commit (`fix:[#694] ...`), push, measure on CI as the README Handoff says.
3. Code step 2 if needed, the same way.
4. Wait for every check on the head commit (29), the parity shards and e2e included; fix what this part broke. Known near-flakes (PF-03.1, RL-09.2, PG-11.2) are re-run once.
5. Write M7, the CHANGELOG line if the improvement holds, README Status and Handoff; commit (`docs:[#694] ...`) and push.

## Done when

- When the trace shows no per-frame `Layerize` in a pan between two answers (or the remaining cause named with numbers), the 2,000-table 15% scenarios pass their budgets on at least three attempts including a slow runner (lasso busy above 70%), no other scenario got worse beyond runner noise, the design parity and behavior tests pass, and every check on the head commit passes.

## Review before ending

- The still canvas is unchanged (parity shards green); the preview unchanged; no budget changed; no em-dash characters; temp files only in `~/prefetch/dbtablesketch/canvas-speed-margin/`.
- Tick this part in README Status and rewrite README Handoff (what changed, before and after numbers, what part 5 should watch).
