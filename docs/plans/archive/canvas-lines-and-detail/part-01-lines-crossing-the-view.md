# Part 1: a line crossing the view stays drawn

## Goal

A relationship whose line crosses the view stays drawn whether one, both or neither of its tables is in view, selected or not, at every zoom and level of detail (CV-03.3 as reworded): today a selected line zoomed in vanishes once both its tables leave the view. A failing test first, then the cause, then the fix.

## Read first

1. This plan's README (Rules, Decisions).
2. `docs/plans/acceptance/01-canvas-editor.md`, CV-03 (CV-03.3 reworded).
3. `apps/web/tests/e2e/canvas.spec.ts` line ~251 (`CV-03.3 a line from a table in view to a table outside it stays drawn ...`) and the helpers it uses: the pattern for the new test.
4. `crates/dbtablesketch-core/src/viewing/viewport.rs` (`viewport_set_request`), `src/rendering/render_scope.rs` (lines 1 to 80: `objects_in_rect`, the scope with stubs, "every relationship touching those tables"), the TypeScript reference core's `apps/web/src/lib/core/ts-core/requests/viewing-requests.ts` and its `render-data.ts` `objectsInRect`.
5. `apps/web/src/lib/features/canvas/canvas-view.svelte` around lines 630 to 650 (stubs) and 1380 to 1390 (links of the tables in view), and line ~2360 (`onlyRenderVisibleElements` on Svelte Flow).

## Known facts

1. Checked 2026-12-18: the viewport subscription renders the objects in its rectangle and every relationship touching those tables, with stubs (compact tables marked `stub`) for far ends (`render_scope.rs` line 61). A line whose two tables are both outside the rectangle touches nothing in it, so the core never sends it: the likely cause.
2. Svelte Flow runs with `onlyRenderVisibleElements`, which skips an edge when neither end node is in view (verify in the installed `@xyflow/svelte` source); with both ends as stubs outside the view the edge may still be skipped even once the core sends it.
3. The existing CV-03.3 test covers one end in view only.
4. Lines run at right angles (automatic routing, RL-09) or through saved bend points (hand-shaped, RL-12); a line stays within the box spanning its two tables and its bend points, plus the routing's margin around tables.

## Code

Files: new `apps/web/tests/e2e/canvas-lines-in-view.spec.ts`, then whichever of these the cause needs: `crates/dbtablesketch-core/src/rendering/render_scope.rs` (and its tests), `src/viewing/viewport.rs`, the TypeScript reference core's viewing and render files, a conformance check in `packages/core-protocol/conformance/checks/`, `apps/web/src/lib/features/canvas/canvas-view.svelte` or `flow-elements.ts`; this README.

1. The test first (`canvas-lines-in-view.spec.ts`), on the real editor and, where the preview draws the same, the design preview: a diagram with two linked tables far apart (for example 4,000 px apart horizontally); zoom to 100% or more and pan to the middle of the line so neither table is in view; the line's path is in the DOM and crosses the view (its bounding box intersects the viewport); click it (selected: its direction shows, RL-04.1); pan a little more along it: still drawn. Also unselected, and at 35% and 15% with Optimized view's absence not mattering yet (part 3 adds the switch). Push it alone first if useful to see it fail in CI (say so in Handoff).
2. Find the cause: the core not sending the line (Known fact 1), Svelte Flow skipping it (fact 2), or both. Check with the test's failure and by reading the render data the canvas gets.
3. Core fix if needed: the viewport scope also takes every relationship whose span (the box around both tables, their bend points and the routing margin) intersects the rectangle, with both far ends as stubs; same in the TypeScript reference core; a conformance check (both tables outside the rectangle, the span crossing it: the relationship and two stubs come back) and a Rust test with `// AC: CV-03.3` above it. Keep the work per `viewport.set` proportional to the number of relationships (no new per-frame cost; PF-01.4 must still pass).
4. Canvas fix if needed: an edge between two stubs is drawn when its path crosses the view (do not turn `onlyRenderVisibleElements` off globally; PF-01.4 depends on it: render such edges another way, or give Svelte Flow what it needs to see them as visible).
5. Keep the old CV-03.3 test passing (one end in view).

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust if changed: fmt, clippy, `cargo test -p dbtablesketch-core --locked`, `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the new CV-03.3 tests (selected and not, zoomed in, both tables out of view) and the old one pass in CI, the performance job passes, and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (the cause found, what changed, what part 2 builds on).
