# Part 5: Cheap line ends and ready

## Goal

D8's line ends and labels below 25% (the design preview's Table names only draws them) drawn cheaply enough that the 2,000 table PF-01.5 scenarios (the lasso and the presentation with drawings) keep the 50 ms long-task budget and the dropped-frame share at 15%, measured on CI; then every check green and the pull request ready.

## Read first

- `README.md` (rules, D8, D10, D11) and the Handoff from part 4 (the measured numbers before and after D8).
- `apps/web/src/lib/features/canvas/flow-elements.ts` (around `:433` to `:470` and `:679`, `isPickable`), `edges/relationship-edge.svelte` (around `:454`), `table-rectangles-layer.svelte` and `canvas-geometry.ts` (`rectanglesDrawingBelowZoom`, `rectanglesDrawingFromTablesInView`, the pattern of a count-based switch), `apps/web/tests/performance/canvas-speed.spec.ts` and `canvas-speed-pages.ts`, `performance-budgets.json`.

## Known facts

- (2026-12-11, adviser) Before D8 (`1b2d6de`) the 2,000 table scenarios at 15% had no long tasks (pan 4.1% dropped, lasso 9.3%, presentation 4.5% with one 59 ms task then 0.9%). With D8 (`149251c`): lasso 547 tables and 478 lines, 18.7% and 19.2% dropped, longest 57 and 76 ms; presentation 829 tables and 777 lines, 11.2% dropped, longest 71 and 61 ms. `db87077` passed at the edge (lasso 17.3%, longest 50 ms).
- (2026-12-11, adviser) Budgets live in `performance-budgets.json` and are never raised (PF-03.2). The parity comparison below 25% (`e2e/design-parity-large-diagram.spec.ts`) passes with D8 and D9.

## Code

Files: `features/canvas/edges/relationship-edge.svelte`, `features/canvas/flow-elements.ts`, possibly a new `features/canvas/name-only-line-ends-layer.svelte` (or a shared SVG `<path>` per line), their unit tests, `coverage.md`.

1. Profile first: on CI's numbers, find what costs at 15% (per-edge SVG elements for the end markers, the labels' text layout, the edge components' reactivity). Write the finding in Handoff.
2. Make it cheap, keeping the look the parity comparison checks: for example draw every line's end markers below 25% as one shared SVG path (or on the rectangles layer's canvas), and the end labels only when the lines in view are fewer than a count kept in `performance-budgets.json` with `canvas-geometry.ts` (as PF-01.6 does), with a unit test checking the count equals the file's (as `canvas-geometry.test.ts` does for the rectangles).
3. Push and read the `performance` job's printed numbers on the commit's own checks: the 2,000 table PF-01.5 scenarios at 15% within 50 ms and the dropped-frame budget; PF-01.4, PF-01.6 and the parity shards still green. Never raise a budget. If the budget cannot be met after two tries, end with `Part 5 blocked: <numbers>` (the adviser then decides on reverting D8, D10).
4. Fill Result in `coverage.md` for PF-01.5; tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 591`.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas`, `bun run check` (never Playwright or the performance suite on the laptop).

## Steps

1. `git pull` on `feat/large-diagram-rendering`.
2. Follow the Code section.
3. Local checks as above.
4. Commit (`perf:` is not a project prefix: use `feat:[#256] ...` or `fix:[#256] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push; then `gh pr ready 591`.

## Done when

- The 2,000 table PF-01.5 scenarios pass at 15% on CI within the budgets, with D8 kept.
- CI passes on the head commit and the pull request is ready.

## Review before ending

- No budget changed in `performance-budgets.json` except an added count, if any.
- Tick this part in README Status and rewrite README Handoff.
