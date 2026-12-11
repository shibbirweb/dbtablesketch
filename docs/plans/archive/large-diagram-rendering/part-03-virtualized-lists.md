# Part 3: Virtualized lists

## Goal

PF-01.3: the tables panel, search results and issue list keep fewer than 100 rows in the DOM with 5,000 tables, with tests naming it.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1: the Tables list and its search are virtualized and tested (`e2e/tables-list.spec.ts:12`, rows from `features/tables-panel/table-list-rows.ts:109` to `:154`: `rowOffsets`, `rowAt`, `visibleRows`); the Issues panel (`features/issues/issues-panel.svelte`, shared by both pages, ordered by `order-panel-issues.ts`) draws every row. D4 (recommended): window it with the same helpers.

## Code

Files: `apps/web/tests/e2e/canvas-diagrams.ts`, `apps/web/src/lib/features/issues/issues-panel.svelte`, a shared window helper (`features/shell/virtual-window.ts`, or `table-list-rows.ts`'s functions made generic), `features/issues/issues-window.test.ts`, `apps/web/tests/e2e/issues-panel-large.spec.ts`, `coverage.md`.

1. `coverage.md` "For part 3" items 1 to 4 as written there. When the Tables list's helpers move into a shared file, the Tables list keeps its behavior and its tests unchanged (run them).
2. The panel looks the same on both pages (the parity shards compare it): same classes, the spacers invisible; `aria-live` stays on the list.
3. Fill Result in `coverage.md` for the PF-01.3 issue list row.
4. After the push, read the commit's own checks: both parity shards, the e2e shards and `performance`.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/issues src/lib/features/tables-panel src/lib/features/shell`, `bun run check`.

## Steps

1. `git pull` on `feat/large-diagram-rendering`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
