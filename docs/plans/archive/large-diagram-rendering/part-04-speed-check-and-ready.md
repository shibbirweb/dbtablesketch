# Part 4: Speed check and ready

## Goal

PF-01.5's scenario with every design preview feature the criterion lists, e2e tests naming PF-01.1 to PF-01.3, the CHANGELOG line if users see a change, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 4" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Parts 2 and 3: unit tests name PF-01.1, PF-01.2 and PF-01.3; below 25% every table is the header card (D3; nodes `.svelte-flow__node-table-collapsed` with `data-collapsed="true"`); the Issues panel windows above 80 issues (D4, D7) through `features/shell/virtual-window.ts`; the generator has `withoutPrimaryKeysEvery`. Every check passed on `87d4f87`.
- (2026-12-11, adviser) D5: presentation drawings get a scenario of their own in presentation mode; D6: the rectangles layer below 15% draws tables at header height at the name-only level.

## Code

Files: `apps/web/tests/e2e/canvas-diagrams.ts`, `apps/web/tests/performance/canvas-speed-pages.ts`, `apps/web/tests/performance/canvas-speed.spec.ts`, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`, `features/canvas/canvas-view.svelte` (D6), `apps/web/tests/e2e/canvas-large-diagram.spec.ts` (new), `apps/web/tests/e2e/design-parity-large-diagram.spec.ts` (new), `CHANGELOG.md`, `coverage.md`.

1. `coverage.md` "For part 4" items 1 to 6 as written there (item 5 applies: D3 was taken).
2. D6: feed the rectangles layer the header height at the name-only level (`h: tableHeaderHeight` for each table in `canvas-view.svelte` where it builds the rectangles from `index.tables`), with a unit test next to `table-rectangles.ts`'s tests naming PF-01.2 or PF-01.6, and check `canvas-low-zoom-speed.spec.ts` (PF-01.6) still passes.
3. `scripts/ci/changes.ts`: also `features/shell/` (now holds `virtual-window.ts`) and `features/issues/` in `canvasPatterns`, with the test case.
4. `CHANGELOG.md` under `## [Unreleased]` `### Changed`: "Zoomed out below 25%, tables show as name-only header cards, the same as Table names only, and the Issues panel stays quick with thousands of issues."
5. Push, read the commit's own checks (`performance` above all: the new scenarios must stay within the budgets; never raise one: a miss is a finding, write the numbers in Handoff and end blocked). When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 591`.

Local checks: `bun test scripts/ci/workflow-gates.test.ts`, `cd apps/web && bunx --bun vitest run src/lib/features/canvas`, `bun run check`.

## Steps

1. `git pull` on `feat/large-diagram-rendering`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 591`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
