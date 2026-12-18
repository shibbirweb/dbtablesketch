# Part 5: lighter full tables when zoomed out

## Goal

Panning the default view (Optimized view off: every row at every zoom) stays smooth with 500 tables at 15%: the main costs part 4 measured are found and removed, aiming for PF-01.4's 500-table budgets (no task over 50 ms, at most 10% dropped frames) at 100%, 35% and 15% (D4). The drawing does not change: every row stays drawn.

## Read first

1. This plan's README (Rules, D3, D4, Handoff: what part 4 left).
2. `docs/plans/tasks/canvas-lines-and-detail/measurements.md` (the trace summary).
3. `apps/web/tests/performance/canvas-speed-pages.ts` (`measurePan`, its `isOptimizedViewOn` option, the trace variants and `saveTrace`), `canvas-speed.spec.ts` (the CV-25.4 test in its measuring stage, the traced variants switch).
4. `docs/plans/archive/canvas-speed-margin/findings.md` M5 to M8 (what was measured and tried for the levels; which fixes held, which were dropped) and `docs/plans/archive/steady-pan-speed/` if it exists (headings and results only).
5. `apps/web/src/lib/features/canvas/canvas-view.svelte` (the pan path: `onmousemove`, viewport updates, `requestViewport`, `isViewCovered`, the batch mounting), `flow-elements.ts`, `nodes/table-node.svelte`, `canvas-ui/table-card/table-card.svelte`, and the `@xyflow/svelte` patch in `patches/`.

## Known facts

1. Part 4, run 50228939146: at 15% the default view draws 360 full tables (13,667 elements, 22,303 text nodes under them) and drops 43.5% of frames with tasks up to 430 ms; about 300 ms of the 7 long frames is in the page's `mousemove` handler (the pan stroke and the Svelte Flow viewport update), 130 ms rendering, 96 ms style and layout. With Optimized view on the same pan has no long task (name-only cards: about a quarter of the elements, a seventeenth of the text nodes).
2. A pan only moves the viewport's transform; a `mousemove` that costs hundreds of ms points at work per frame that scales with the mounted nodes (visibility checks over every node and edge, mounting or unmounting cards as the view moves, reactive updates per node), not at painting.
3. The trace variants in `canvas-speed-pages.ts` (traced runs, not budgeted) can switch a suspect off on CI to measure its share, as the canvas-speed-margin plan did.

## Code

Files: whichever the cause needs among `canvas-view.svelte`, `flow-elements.ts`, `nodes/table-node.svelte`, `canvas-ui/table-card/`, the `@xyflow/svelte` patch; `canvas-speed-pages.ts` and `canvas-speed.spec.ts` (traced variants for the default view); a findings section appended to `measurements.md`; this README.

1. Trace on CI first: make the CV-25.4 test save a trace of the 15% pan (the existing `saveTrace` with variants), and add variants that switch off one suspect each (for example: no mounting while panning, no per-node visibility update, rows drawn without their text). Push, read the traced numbers (each attempt's own log), and write in `measurements.md` what each costs.
2. Fix the biggest costs in the canvas, keeping the drawing identical (every row, the same look: the parity and CV-25 tests must pass unchanged). Ideas to check against the trace, not to apply blindly: do the per-frame work once per pan stroke instead of per `mousemove`; avoid mounting and unmounting cards during a pan (mount once for the view plus a margin, then only on pan end); make a full table card cheaper to keep mounted (fewer elements per row, CSS `contain`, no per-row reactive work while panning).
3. Measure again on CI after each fix (the CV-25.4 lines and PF-01.4 to PF-01.6, which must still pass). Record each fix's effect in `measurements.md`.
4. Stop when 100%, 35% and 15% are within 50 ms and 10% on at least two CI runs, or when the measured main costs are gone and they still are not; in that case end with `Part 5 blocked:` and the numbers (D4: the owner decides).
5. Leave the CV-25.4 test in its measuring stage (part 6 sets the budgets).

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the default view's 500-table pans at 100%, 35% and 15% are within 50 ms and 10% on at least two CI runs (or the part stops by Code step 4), every other check on the head commit passes, and `measurements.md` records the traces and fixes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (the costs found, the fixes and their numbers, what part 6 builds on).
