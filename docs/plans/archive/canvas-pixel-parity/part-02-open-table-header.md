# Part 2: Open table header

## Goal

The design preview's open table header buttons (Show comment fields, Show link details) on the real Tables list, behaving as on the preview, with behavior tests on both pages and a comparison (CV-19.4).

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) D3: the two buttons are CO-12.4 (Show comment fields) and RL-08.2 (link count and Show link details), added to `docs/plans/acceptance/01-canvas-editor.md`; behavior tests name them, the comparison names CV-19.4. D4: the link suggestion ("Link to ...") is out (#615); do not build it.
- (2026-12-11, adviser) Part 1's "For part 2" in `coverage.md` is the spec: the preview's markup and behavior (`features/design-preview/tables-panel/table-list-item.svelte`, the two buttons; `design-preview/tables-panel/column-row-editor.svelte`, the comment field and the link pills), and what the real side already has: both flags, toggles and their memory in the shared `LayoutState` (`state/layout-state.svelte.ts`, `areCommentFieldsShown`, `isLinkDetailsShown`).
- (2026-12-11, adviser) Real files: `features/tables-panel/table-list-item.svelte` (the rename button near `:209`, Locate after it), `features/tables-panel/column-row.svelte` (`ColumnCommentField` near `:554`, the comment button and `pr-7` near `:349` and `:360`), `features/tables-panel/attached-links.ts` (`AttachedLink = { relationshipId, otherLabel }`, `attachedLinksOf`, `linksOfColumn`) and its test, `CoreSession.relationshipEnds()` and `objectDetail(id)` (`state/core-session.svelte.ts`). Edit link to (TH-04, part 2) already opens a relationship from a column: reuse its open call for a pill's click.

## Code

Files: `features/tables-panel/table-list-item.svelte`, `column-row.svelte`, `attached-links.ts`, `attached-links.test.ts`, `i18n/en.ts` (only if a message is missing on the real side; the preview's `messages.showCommentFields`, `showLinkDetails(count)`, `addCommentPlaceholder` are shared), `apps/web/tests/e2e/tables-list-open-table-header.spec.ts` (new), `apps/web/tests/e2e/design-parity-open-table-header.spec.ts` (new), `coverage.md`.

1. `attached-links.ts`: `AttachedLink` grows `isFromThisColumn: boolean`, `kindFromThisSide` (the preview's 1:1, N:1, 1:N, `column-row-editor.svelte:113` to `:134`; copy its rule as a pure function `cardinalityFromSide(...)` in this file), `isOptional: boolean`, `onDelete: string | null`, `onUpdate: string | null`; read from `relationshipEnds()` and, only where those lack a field, `objectDetail`. `linkCountOfTable(tableId, ends)` returns the table's relationship count. Vitest for each new field, the counting and a self-relationship, with the criterion in the titles ("RL-08.2 ...").
2. `table-list-item.svelte`: the two buttons after rename and before Locate, copying the preview's markup, classes, icons, `aria-pressed`, `aria-label` and `title` exactly; Show link details only when the count is above 0; both call the `LayoutState` toggles.
3. `column-row.svelte`: while `layout.areCommentFieldsShown`, every row shows `ColumnCommentField` with the placeholder, and the row's own comment button and the name field's `pr-7` are left out, as the preview. While `layout.isLinkDetailsShown`, each column that is a line's end shows the preview's pill row (arrow, `table.column`, kind, `optional`, `delete: <action>`, `update: <action>`); a click opens the relationship as Edit link to does.
4. E2e `tables-list-open-table-header.spec.ts`, both pages through `sides` and `openSample` (`canvas-behavior-pages.ts`), each test its own page: "CO-12.4 Show comment fields shows a comment field under every column and typing saves the comment", "CO-12.4 Show comment fields is remembered", "RL-08.2 the link count shows only on a table with lines", "RL-08.2 Show link details shows each column's links with their kind and actions", "RL-08.2 a link pill opens its relationship".
5. Comparison `design-parity-open-table-header.spec.ts` as `coverage.md` For part 2 says (open `orders`, the open table section with both off, comment fields on, link details on; `openBoth`, `compareElements`, `expectNoDifferences`, `themes`, `parityPageOptions`); title `CV-19.4 the open table in the Tables list with its comment fields and link details matches the design preview in the ${theme} theme`. Where pixels differ, change the real components, never the preview.
6. CHANGELOG line under `## [Unreleased]`, `### Added`: the open table in the Tables list has Show comment fields and Show link details buttons.
7. Fill Result in `coverage.md` for F34.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/tables-panel`, `bun run check`.

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#384] ...`, `fix:[#384] ...` or `test:[#384] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
