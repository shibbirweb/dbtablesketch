# Part 2: fix the causes in the canvas

## Goal

The canvas changes for the causes part 1 ranked (C1 full-document paint on every pan frame, C2 mount bursts) make the 2,000-table scenarios at 15% fit their budgets with margin, without changing what the canvas shows or how it behaves.

## Read first

1. This plan's README (Rules, Decisions D3 and D4, Handoff: how to measure on CI and the reading scripts in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/`).
2. `findings.md`, sections M3 and M4 only.
3. `apps/web/src/lib/features/canvas/canvas-view.svelte`: lines 150 to 200 (`nodesPerBatch`, `flowViewport`), 270 to 390 (`viewRectWithMargin`, `isViewCovered`, `requestViewport`, `requestViewportThrottled`, the `flowViewport` effect), 600 to 690 (the batched drawing, `drawBatch`), 2316 to 2350 (the container and `<SvelteFlow>`), and the `<style>` block from line 2510.
4. `apps/web/src/lib/features/canvas-ui/canvas-minimap.svelte` (the card's classes near line 48 and how its view rectangle is drawn).
5. `apps/web/tests/performance/canvas-speed.spec.ts` and `canvas-speed-pages.ts` (what the 2,000-table scenarios do, so you know which frames matter).

## Known facts

1. C1 (M4): paint and compositing take 20% to 37% of the frame budget during the pans and lead most tasks over 30 ms. The viewport is one `.svelte-flow__viewport` element whose `transform` Svelte Flow sets on every step; without a layer hint the browser repaints its content.
2. C2 (M4): `nodesPerBatch = 150` mounts up to 150 table nodes in one frame when a pan reaches new ground; style takes 22 to 35 ms in one such task; the longest pan and lasso tasks (49 to 62 ms) are these.
3. `flowViewport` is bound to Svelte Flow (`bind:viewport`), and one `$effect` runs on every change; that is the one place every kind of view change passes (drag pan, wheel, keyboard, presentation, minimap, `fitView`), so a "view is moving" flag set there covers them all. Svelte Flow also has `onmovestart`/`onmoveend` props (verify they fire for programmatic `setViewport`; if not, use the effect).
4. The parity tests take still screenshots (Playwright waits for two equal frames), so a layer hint that exists only while the view moves and is gone within about 150 ms after the last change leaves every compared pixel as today. A layer kept on through a zoom change rasters at the old scale and looks soft: drop the hint (or never set it) while the zoom changes, keep it only for pans at one zoom.
5. The drawing progress label (`canvas.drawingProgress`, CV-16) shows while batches remain; its rules and tests stay as they are; only the batch size changes.
6. The minimap card uses `backdrop-blur` over the canvas, so every canvas repaint under it repaints the blur. Change it only if a trace shows it in the pan frames, and only in a way its parity screenshot (`design-parity-canvas-controls.spec.ts`) still matches.
7. Runner noise is large (M4: 57% to 73% busy on the same commit). Judge an effect by the slower runs' traces and by the same scenario before and after, never by one pass.

## Code

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte`, perhaps `canvas-ui/canvas-minimap.svelte`, a Vitest test for any pure helper you add, `CHANGELOG.md` (one line under `## [Unreleased]`, for example "Panning a large diagram at low zoom is smoother."), `findings.md` (section M5), this plan's README.

1. A view-moving flag in `canvas-view.svelte`:
   ```
   let isViewMoving = $state(false);
   let lastZoom = 1;
   let viewStillTimer: ReturnType<typeof setTimeout> | null = null;
   const viewStillMilliseconds = 150;
   // in the flowViewport effect, inside untrack:
   isViewMoving = view.zoom === lastZoom;   // a zoom step never gets the layer (fact 4)
   lastZoom = view.zoom;
   clearTimeout(viewStillTimer); viewStillTimer = setTimeout(() => { isViewMoving = false; }, viewStillMilliseconds);
   ```
   and a class on the container (`{isViewMoving ? 'is-view-moving' : ''}`) with
   ```
   .is-view-moving :global(.svelte-flow__viewport) { will-change: transform; }
   ```
   Clear the timer on destroy. The first change after a still period sets the flag in the same frame as the transform, so check in a trace that the second and later pan frames are compositor-only; if the first frame's promotion is itself a long task, set the flag from `pointerdown` on the pane and wheel start instead (record which in M5).
2. A smaller batch while moving: `nodesPerBatchWhileMoving = 40` (try 40 to 50) and `nodesPerBatch = 150` at rest; `drawBatch` reads the size each frame (`isViewMoving ? nodesPerBatchWhileMoving : nodesPerBatch`), and the "fits in one go" check at line 651 uses the same size. A pan that reaches new ground then mounts its tables over a few frames; the half screen of margin hides that.
3. The minimap (fact 6), only if the traces after steps 1 and 2 still show its repaint in pan frames.
4. `findings.md` M5: what changed, and per 2,000-table scenario at 15% the busy share, dropped share and tasks over 30 and 50 ms before (M2's runs) and after (this part's runs, the slowest runner first).

## Steps

1. `git pull` on `fix/canvas-speed-margin`.
2. Step 1 of Code; `bun run check` and the canvas Vitest files in `apps/web` (`bunx --bun vitest run src/lib/features/canvas`); commit (`fix:[#694] ...`), push, and measure on CI as the README Handoff says (at least three performance attempts with traces, by re-running the job). Read the traces with `read-trace.ts`.
3. Step 2 of Code the same way; then step 3 only if fact 6 applies.
4. Wait for every check on the head commit (29), including the parity shards and e2e; fix what this part broke. Known near-flakes (PF-03.1, RL-09.2, PG-11.2) are re-run once.
5. Write M5, the CHANGELOG line, README Status and Handoff; commit (`docs:[#694] ...`) and push.

## Done when

- When the changed scenarios fit their budgets on CI with the margin `findings.md` M5 records (no task over 50 ms and the dropped share clearly under 20% on the slowest runner measured), the design parity and behavior tests pass, and every check on the head commit passes.

## Review before ending

- The still canvas is unchanged (parity shards green); no budget in `performance-budgets.json` changed; no em-dash characters; temp files only in `~/prefetch/dbtablesketch/canvas-speed-margin/`.
- Tick this part in README Status and rewrite README Handoff (what changed, the numbers before and after, what part 3 should watch: C3 garbage collection).
