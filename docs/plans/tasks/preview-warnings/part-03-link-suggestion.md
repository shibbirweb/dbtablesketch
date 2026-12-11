# Part 3: Link suggestion

## Goal

In the real Tables list, a column the core reports as `id_column_without_relationship` shows the design preview's "Link to `<table>.<column>`?" suggestion under it, with the preview's markup and classes; a click links it as one undoable change and the suggestion goes away (RL-01.3), tested with the same steps on both pages and compared pixel for pixel with the preview.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: row S1, "For part 3", P2 (why nothing may read details for every issue).
- `features/design-preview/tables-panel/column-row-editor.svelte` lines 105 to 115 and 540 to 557 (the preview's suggestion).
- `features/tables-panel/column-row.svelte` lines 1 to 20, 76 to 110 and 580 to 650 (props, the states it reads, the end of the row's `<li>`), `features/tables-panel/link-column-dialog.svelte` lines 50 to 80.
- `features/issues/issue-fixes.ts` (the `id_column_without_relationship` builder and how part 2 reads the target's names and links with `isSelected` false, D7).
- `apps/web/tests/e2e/design-parity-open-table-header.spec.ts` lines 1 to 90 (how the open table is compared on both pages).

## Known facts

- (2026-12-12, adviser) Part 1: the issue is `{ code: "id_column_without_relationship", object_ids: [table_id, column_id], suggested_link: { table_id, column_id } }`. The row already has `session = useCoreSession()` (`session.issues.warnings`), `index = useDiagramIndex()` and `details = useTableDetails()`; only the open table's rows are drawn.
- (2026-12-12, adviser) P2 of part 2: the speed diagrams have about 570 such issues; anything that maps every issue to a detail or re-runs per detail fetch slows the pan. Here: one `$derived` map from column id to `suggested_link`, built from the warnings once per issues change (no details), and each drawn row reads the target column's name for its own suggestion only (`details.table(target)` or the light index), as part 2's builder does.
- (2026-12-12, adviser) The preview links with `linkColumns` and selects nothing (D7); the real click uses the same `link(..., false)` as part 2's fix, so the two share one helper if that is simple (for example export from `issue-fixes.ts` the function that builds the source and target and calls `link`).
- (2026-12-12, adviser) The message is `messages.suggestLink(label)` (`i18n/en.ts` 474: "Link to `<label>`?"); the preview's button: `mt-0.5 mb-1 ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11.5px] text-blueprint hover:bg-blueprint-soft`, `LinkIcon` `size-3` `aria-hidden`, at the end of the row's `<li>` after the links list. The suggestion shows only while the diagram can be edited, as the fixes (D7).

## Code

Files: `features/tables-panel/column-row.svelte`, a small helper for the column id to suggested link map (for example `features/tables-panel/link-suggestions.ts` with a Vitest test, or a getter on an existing state the row already reads), `features/issues/issue-fixes.ts` (only to share the link call), `apps/web/tests/e2e/tables-link-suggestion.spec.ts` (new), `apps/web/tests/e2e/design-parity-link-suggestion.spec.ts` (new).

1. The map: `suggestedLinksByColumn(warnings: Issue[]): ReadonlyMap<Id, SuggestedLink>` (the column id is `object_ids[1]`), a `$derived` in the one place the Tables list's rows can read (the parent `column-list.svelte` passing a prop, or a context the rows already use); a Vitest test named `RL-01.3 ...` for the map.
2. The row: `linkSuggestion = $derived(map.get(column.id))`; its label `<table>.<column>` from the light index (table name) and the target column's name read for this row only; the button exactly as the preview's (classes, icon, text) at the end of the `<li>`, shown while the diagram is editable; click: the same link as part 2's fix (`isSelected` false).
3. `tables-link-suggestion.spec.ts` (Playwright, the `sides` loop, both pages, titles `RL-01.3 ... (${side})`): open a table with an unlinked `_id` column on the online shop (part 1 lists the shop's issues; for example the column the "Link to" fix test used, `reviews.user_id`, if it has no relationship), expect the button "Link to `<table>.<column>`?", click it, expect the suggestion gone and the line drawn (a relationship between the two columns, as `issues-fixes.spec.ts` checks it), undo, expect the suggestion back.
4. `design-parity-link-suggestion.spec.ts` (titles `RL-01.3 and CV-19.4 ...`, light and dark): open the same table in the Tables list on both pages and compare the column row with its suggestion pixel for pixel, as `design-parity-open-table-header.spec.ts` compares the open table (`openBoth`, the same element screenshot helper and threshold).

Pattern to copy: `features/tables-panel/link-column-dialog.svelte` (the link call); `design-parity-open-table-header.spec.ts` (the comparison).

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/tables-panel src/lib/features/issues --reporter=dot | tail -20`, `bun run check`, `bun scripts/ci/no-em-dash.ts` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/preview-warnings`.
2. Follow the Code section (clean stop points: after the map and the row; after each spec).
3. Commit (`feat:[#615] the Tables list suggests the design preview's link under a column`, `test:[#615] ...`), push, wait for CI on the head commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Tables list shows the suggestion under the column and a click links it, with tests named `RL-01.3` on both pages and a pixel comparison.
- CI passes on the head commit (29 check runs).

## Review before ending

- `git diff origin/develop -- performance-budgets.json apps/web/tests/e2e/canvas-diagrams.ts` is empty (D5); the `performance` job's 2,000 table lines in `findings.md` as P3 (one run is enough here; part 4 runs three).
- Fill Result for S1 in `findings.md`.

- Tick this part in README Status and rewrite README Handoff.
