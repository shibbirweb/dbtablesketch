# Part 2: Locate and search

## Goal

The gaps from `coverage.md` closed as the design preview does them: the locate pulse (about one second, from every locate source) with its reduced motion form, and Ctrl/Cmd+F search over tables and columns with fuzzy matching whose result locates; unit tests naming the criteria where the logic is pure.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1 found locating already selects and centers from every source on both pages (a 180 ms glide on the real canvas, instant under reduced motion), and Ctrl/Cmd+F already opens the Tables list search; D4 and D5 reword CV-08 and NV-07.1 to that, so no pulse and no fuzzy matching are built.
- (2026-12-11, adviser) The one gap: the design preview's open table has a Locate button (`features/design-preview/tables-panel/table-list-item.svelte:224` to `:229`: a `CrosshairIcon` button with `class={iconButton}` and `aria-label={messages.locateTable(tableName)}`, between rename and the more menu); the real `features/tables-panel/table-list-item.svelte` has rename at `:209` to `:218` and the more menu at `:220`, and no Locate button.

## Code

Files: `apps/web/src/lib/features/tables-panel/table-list-item.svelte` (and whatever passes it a locate callback), `coverage.md`.

1. Add the Locate button to the real open table header exactly as the preview's (same icon, class, label, order), calling the editor's existing locate path (select and center, without closing the table): reuse `locateTable` from `features/shell/diagram-editor.svelte:864` through the Tables list's props or context, as the list's row click already locates; do not add a second locate implementation.
2. If the list already has a pure helper this touches, add a Vitest test titled `CV-08.1 ...`; otherwise leave the tests to part 3 (e2e).
3. Fill Result for the CV-08.1 Locate button row in `coverage.md`.
4. The design-parity comparisons (CV-19.4) cover the open table header: after the push, check `e2e (parity ...)`; the button must make the real header match the preview, never the reverse.

Local checks: `bun run check`, and the tables-panel Vitest tests (`cd apps/web && bunx --bun vitest run src/lib/features/tables-panel`).

## Steps

1. `git pull` on `feat/locate-and-search`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#8] ...` or `test:[#8] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
