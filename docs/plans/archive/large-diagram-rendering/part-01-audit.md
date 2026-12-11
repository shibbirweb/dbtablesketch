# Part 1: Audit

## Goal

`coverage.md`: PF-01.1, PF-01.2, PF-01.3 and PF-01.5 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 viewport and detail, 3 virtualized lists, 4 speed check and e2e). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/07-platform.md` lines 40 to 50 (PF-01).
- `docs/plans/11-ui-architecture.md` (grep `level of detail`, `viewport`, `virtual`) and `docs/plans/09-core-interface.md` (grep `viewport.set`, `objectIndex`, `light index`).
- `performance-budgets.json` and the code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) Viewport: `CoreSession.setViewport` sends `viewport.set` and returns render data (`apps/web/src/lib/state/core-session.svelte.ts:255` to `:258`); the light index is loaded by `DiagramIndex` (`index.load(session)`, patched through `session.onChange`, see `commands/column-actions.svelte.test.ts:25` to `:54`).
- (2026-12-11, adviser) Detail by zoom: the rectangles layer below 15% with 500 or more tables in view (PF-01.6, `features/canvas/table-rectangles.ts`, `table-rectangles-layer.svelte`, `canvas-view.svelte`), and a "name-only cut-off" the low zoom plan named (`docs/plans/archive/low-zoom-drawing/`); find where the card switches between full, keys only and name only, and at what zooms, on both pages.
- (2026-12-11, adviser) Lists: the Tables list builds its rows in `features/tables-panel/table-list-rows.ts` (`tables-panel.svelte`); the Issues panel is `features/issues/issues-panel.svelte`; search results come from the Tables list search (NV-07, done) and the command palette.
- (2026-12-11, adviser) Speed: `apps/web/tests/performance/canvas-speed.spec.ts` (PF-01.4, PF-01.5; a PF-01.5 scenario exists: a lasso selecting several tables, then panning 2,000 tables in groups with notes and hand-shaped lines); `canvas-low-zoom-speed.spec.ts` (PF-01.6); generated diagrams in `tests/e2e/canvas-diagrams.ts`.

## Code

No code. One row per criterion part, from reading the code and the preview's code (and a throwaway Vitest or script under `~/prefetch/dbtablesketch/large-diagram-rendering/` where reading is not enough, never committed):

- PF-01.1: does the real canvas render only what the viewport subscription returns (or all nodes, culled by Svelte Flow)? Is the light index sent once on open and then patched (no full reload on each change)? What the preview does (it has no core; note it).
- PF-01.2: the zoom levels at which a table card changes form on each page, and what each form shows; compare with "about 50% and 25%: full tables, name plus key columns, name only". The preview wins on the thresholds and forms.
- PF-01.3: for the Tables list, its search results, the Issues panel and the command palette's results: with 5,000 tables, how many rows are in the DOM (estimate from the code: does it window rows?), on each page.
- PF-01.5: the features the scenario uses against the criterion's list (several selected tables, groups, hand-shaped lines, enum and attribute badges, presentation drawings) and the table counts (500 and 2,000).
- Under the table: "For part 2", "For part 3" and "For part 4" lists (files, lines, the change or test, smallest first), and questions as Q1, Q2 with a recommended option each.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md`.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/large-diagram-rendering`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the three lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#256] audit PF-01 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion part with evidence and a Planned in for every gap, and the three lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
