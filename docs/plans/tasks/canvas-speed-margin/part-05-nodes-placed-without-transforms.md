# Part 5: place the nodes without a transform each

## Goal

Svelte Flow places each node with its own `left` and `top` instead of its own `transform: translate()`, so the browser's per-frame layer update (`Layerize`) no longer walks a transform node per table (findings M7 attempt 5: lasso 1,206 to 98 ms per pan with the transforms off), and the 2,000-table 15% scenarios fit their budgets on the slow runners, with every compared pixel and every behavior unchanged.

## Read first

1. This plan's README (Rules, Decisions D10 to D13, Handoff: measuring on CI and the scripts in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/`).
2. `findings.md`, section M7 only (attempt 5 in particular).
3. `patches/@xyflow%2Fsvelte@2.0.3.patch` (all of it) and `package.json`'s `patchedDependencies`.
4. In the installed package (`node_modules/.bun/@xyflow+svelte@2.0.3*/node_modules/@xyflow/svelte/dist/`): `components/NodeWrapper/NodeWrapper.svelte` (line 270, `style:transform="translate({positionX}px, {positionY}px)"`) and the package's CSS rule for `.svelte-flow__node` (position, `transform-origin`); search `dist` for other readers of a node's transform (for example the node resizer, the selection box, `getNodesBounds` or drag code that reads the DOM).
5. `apps/web/tests/e2e/canvas-diagrams.ts` (`nodePosition`, which reads the node's transform) and `apps/web/tests/e2e/design-parity-pages.ts` (`hiddenStyles`: `[data-table-node], [data-note-node] { will-change: transform; }` on both pages).
6. `apps/web/tests/performance/canvas-speed-pages.ts` (`traceVariants`, `nodeTransformsOffStyle`).

## Known facts

1. M7 attempt 5 (run 49066748419, a slower runner): with `.svelte-flow__node { transform: none !important; }`, `Layerize` per pan falls lasso 1,206 to 98 ms, presentation 646 to 31 ms, pan 1,013 to 399 ms; Commit to about 11 ms; busy 75.7% to 57.9% on the lasso. Every node with its own transform is a node of its own in the compositor's property trees, and every repaint makes the main thread walk them all.
2. The change is one line in our existing patch: `NodeWrapper.svelte` sets `style:left="{positionX}px"` and `style:top="{positionY}px"` instead of the transform (the node is already absolutely positioned in its parent, the viewport, at 0, 0; check the CSS). Regenerate the patch the way the repository made it (`bun patch @xyflow/svelte@2.0.3`, edit the file in `node_modules`, `bun patch --commit`); keep its other hunks as they are; `bun install` then applies it everywhere, CI included.
3. A node moved by `left` and `top` changes layout when it moves; that matters only for the nodes a drag moves (one table, a group's tables, a selection), not for a pan, where the viewport's transform moves everything. Check the drag at 2,000 tables (the lasso then drag scenarios, CV-01.4 edge scrolling) does not get slower beyond noise.
4. Positions can be fractional (snap off). `left` and `top` with fractions lay out at fractional positions as the transform did; the parity screenshots promote table and note nodes with `will-change: transform` on both pages (`hiddenStyles`), so they still compare like for like. Do not change `hiddenStyles` or the preview; if a parity shard fails, find why rather than relaxing it.
5. Test helpers that read a node's transform (`nodePosition` in `canvas-diagrams.ts`, and any others a search for `style.transform` and `translate(` under `apps/web/tests` finds) read `left` and `top` instead; the assertions themselves stay.
6. Svelte Flow code that reads a node's position from its DOM transform would break (fact from Read first 4): if any exists in `dist`, patch it in the same hunk set, or stop and report.
7. The traced variant `node-transforms-off` stays as the reference until the change is measured; then `traceVariants` goes back to the baseline only (or keeps `node-transforms-off`, now a no-op, removed).
8. Runner noise is large: judge on slower runners (lasso busy above 70%) and over at least three attempts. A CHANGELOG line ("Panning a large diagram at low zoom is smoother.") goes in once the improvement holds, covering part 3's change too.

## Code

Files: `patches/@xyflow%2Fsvelte@2.0.3.patch`, `bun.lock` if the patch hash changes, `apps/web/tests/e2e/canvas-diagrams.ts` and any other test helper of fact 5, `apps/web/tests/performance/canvas-speed-pages.ts` (fact 7), `CHANGELOG.md`, `findings.md` (section M8), this plan's README.

1. The patch change of fact 2 (and fact 6 if needed); `bun install`; `bun run check`; `bunx --bun vitest run src/lib/features/canvas` in `apps/web`.
2. The test helpers of fact 5.
3. Commit (`fix:[#694] ...`, `test:[#694] ...`), push, at least three performance attempts; read the traces against M7 attempt 5's baseline and `node-transforms-off` numbers.
4. `findings.md` M8: the change and per scenario (2,000 and 500 tables at 15%, 35% and 100%, drag scenarios) dropped share, longest task, tasks over 30 ms, `Layerize` and Commit before and after, slowest runner first.

## Steps

1. `git pull` on `fix/canvas-speed-margin`.
2. Code steps 1 to 3.
3. Wait for every check on the head commit (29), the parity shards and e2e included; fix what this part broke. Known near-flakes (PF-03.1, RL-09.2, PG-11.2) are re-run once.
4. Code step 4, fact 7's cleanup, the CHANGELOG line if the improvement holds, README Status and Handoff; commit (`docs:[#694] ...`) and push; wait for CI on that commit too.

## Done when

- When the trace shows `Layerize` per pan near M7's `node-transforms-off` numbers, the 2,000-table 15% scenarios pass their budgets on at least three attempts including a slow runner (lasso busy above 70%), no other scenario got worse beyond runner noise, the design parity and behavior tests pass, and every check on the head commit passes.

## Review before ending

- The still canvas is unchanged (parity shards green, `hiddenStyles` untouched); the preview unchanged; no budget changed; the patch has only the hunks it needs; no em-dash characters; temp files only in `~/prefetch/dbtablesketch/canvas-speed-margin/`.
- Tick this part in README Status and rewrite README Handoff (what changed, before and after numbers, what part 6 should watch).
