# Part 3: Panel, export and ready

## Goal

The Issues panel lists every core issue and a click locates its object; tables with issues show a badge; the export dialog shows the issue count and exports anyway; issues never block editing or saving (EX-12.2, EX-12.3). E2e tests on both pages where the preview has the feature, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list) and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The real editor's panel rows: `features/shell/diagram-editor.svelte:482` to `:507` (`issues`, a `$derived.by`): the dialect switch's rows (`dialectChangeIssues`), then core errors, then core warnings, each pointed at the first table in `object_ids` found in the light index (`index.entries`). Badges count panel rows per table (`:561` to `:569`, `canvas.issueCountByTable`). "Show on canvas" calls `locateTable` (`:858`).
- (2026-12-11, adviser) The design preview builds its rows table by table (`features/design-preview/preview-issues.ts`, a loop over `diagram.tables`), so its panel is ordered by table.
- (2026-12-11, adviser) The status bar's issue button: `features/shell/editor-status-bar.svelte`, labelled by `messages...` at `i18n/en.ts:803` (`N issues: click to open the Issues panel`); the panel's empty text is `en.ts:601`.
- (2026-12-11, adviser) Part 2 left `optional_mismatch` without a table id (D7): with one, the online shop's `products` got a badge the preview lacks and CV-19.4 failed. Relationship issues that do name their table: `relationship_column_count`, `foreign_key_type_mismatch` (`[relationship, from table]`) and `relationship_target_not_unique` (the `to` table).
- (2026-12-11, adviser) E2e helpers to copy: `issuesPanel`, `openIssuesPanel`, `switchDialect` and `typeColumnType` in `tests/e2e/dialect-change.spec.ts:23` to `:49`; `sides`, `card` and `openSample` in `tests/e2e/canvas-behavior-pages.ts`; the export dialog steps in `tests/e2e/export-dialog.spec.ts`; saving in `tests/e2e/saving-save-as.spec.ts`.

## Code

Files: `features/shell/diagram-editor.svelte`, a small pure helper with its Vitest test (`features/issues/order-panel-issues.ts` and `.test.ts`), `tests/e2e/issues-schema.spec.ts` (new), `CHANGELOG.md`, `coverage.md`.

1. Panel order (coverage.md For part 3 item 2): move the ordering into `orderPanelIssues(switchIssues, coreIssues, tableOrder: string[])`: the dialect switch's rows first as they are, then core rows sorted by their table's position in `tableOrder` (rows without a table last), keeping the core's order inside one table (a stable sort, so errors stay before warnings). `diagram-editor.svelte` passes the table ids from `index.entries` in their order (kind `table`). Vitest test titled `EX-12.2 core issues are ordered by their table, as the design preview lists them`.

2. `tests/e2e/issues-schema.spec.ts`, every test opening its own page:
   - `EX-12.2 the Issues panel lists a core issue and Show on canvas selects its table (${side})` on both pages: a table without a primary key (on the real page, add a table and remove its key column, or open a small diagram file; on the preview, a sample table the preview already lists; read `preview-issues.ts` for one), click its "Show on canvas", the table is selected.
   - `EX-12.2 a relationship issue locates its table and badges it` on the real page: a `foreign_key_type_mismatch` (D7; change the foreign key column's type in the Tables list with `typeColumnType`), the panel row names the `from` table, Show on canvas selects it, its card has `[data-issue-badge]`.
   - `EX-12.2 a badge appears with an issue and goes when it is fixed` on the real page.
   - `EX-12.3 the status bar shows the issue count and a diagram with issues still exports (${side})`: the status bar button's label has the count; File > Export (as `export-dialog.spec.ts`) downloads SQL with no blocking step.
   - `EX-12.3 a diagram with issues saves and keeps editing` on the real page: with an issue listed, an edit applies and Save works (as `saving-save-as.spec.ts`).

3. `CHANGELOG.md` under `## [Unreleased]`, one user line, for example in `### Changed`: "The Issues panel lists a diagram's issues table by table, and issues about relationships, mismatched foreign key types and references to missing objects now take you to their table and show its badge."

4. Fill Result for EX-12.2 and EX-12.3 in `coverage.md`. Push, read `gh pr checks 546`, fix what this part broke (RL-09.2 in `relationships.spec.ts` is a known flake: re-run, do not fix it here). When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 546`.

Never change the design preview; never run Playwright locally. Local checks: the new Vitest test, `bun run check`.

## Steps

1. `git pull` on `feat/schema-issues`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#245] ...` or `test:[#245] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push; then `gh pr ready 546`.

## Done when

- EX-12.2 and EX-12.3 have tests naming them, and `coverage.md` Result is filled for every row.
- CI passes on the head commit and the pull request is ready.

## Review before ending

- Re-read the criteria lines against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
