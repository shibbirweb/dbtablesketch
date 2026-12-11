# Part 2: Issue fixes

## Goal

The real editor's Issues panel offers the design preview's four one-click fixes (Add an id primary key, Link to `<table>.<column>`, Add an index, Make it unique), each one undoable change after which the issue goes away (EX-12.5), tested with the same steps on both pages.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: rows X1 to X4, "For part 2", Q1 and D6.
- `features/shell/diagram-editor.svelte` lines 485 to 520 (the `issues` mapping), `features/issues/panel-issue.ts`, `features/issues/issues-panel.svelte` lines 150 to 170 (the fix button).
- `features/tables-panel/column-keys.ts` (`keyTypeOperations`), `commands/relationship-actions.svelte.ts` lines 55 to 110 and 190 to the end (`link`, `useRelationshipActions`), `features/tables-panel/link-column-dialog.svelte` lines 50 to 80 (how it reads the target column and calls `link`).
- `apps/web/tests/e2e/issues-schema.spec.ts` lines 1 to 60 (the panel helpers and the `sides` loop).

## Known facts

- (2026-12-12, adviser) Part 1: the core reports `id_column_without_relationship` (`object_ids [table, column]`, `suggested_link { table_id, column_id }`), `foreign_key_without_index` (`[table, column]`), `one_to_one_not_unique` (`[table, column, relationship]`); `table_without_primary_key` is `[table]`. On the samples the real editor now has the preview's issues (shop: reviews, customer_loyalty_program_memberships, order_items, payments; blog: page_views, post_revisions; `findings.md` Tests and comparisons).
- (2026-12-12, adviser) D6: "Add an id primary key" adds a first column `id` (or `<table>_id` when `id` exists), type `uuid`, primary, not null, and takes the primary key off any other column, as the preview's `addPrimaryKey` (`features/design-preview/preview-diagram.svelte.ts` 633).
- (2026-12-12, adviser) The UI never reads the model directly: a fix reads the table through `session.objectDetail(tableId)` (as `link-column-dialog.svelte` does) and applies existing protocol operations through the session, one `apply` per fix with an undo label (the preview's label where it has one, for example "Primary key `<name>` added to `<table>`"). The shared `IssuesPanel` already draws `issue.fix` (`WandSparklesIcon` and the label), so the preview's look comes for free.
- (2026-12-12, adviser) The badge work of part 1 (D5) keeps the speed budgets; this part adds no per-table work on the canvas. The fix lookup runs only for the issues the panel lists (it is windowed, PF-01.3), never per table.

## Code

Files: `features/issues/issue-fixes.ts` (new) and `issue-fixes.test.ts` (new), `features/shell/diagram-editor.svelte` (the `issues` mapping), `features/issues/panel-issue.ts` only if a field is missing, `apps/web/tests/e2e/issues-fixes.spec.ts` (new).

1. `issue-fixes.ts`: a registry keyed by issue code (`Record<string, IssueFixBuilder>` or a `Map`), never a growing `switch`: `type IssueFixBuilder = (issue: Issue, context: IssueFixContext) => IssueFix | undefined`, where `IssueFixContext` gives what the fixes need without the model: the table names by id (the light index the editor already has, `index.entries`), `tableDetail(tableId)` (`session.objectDetail`), `applyOperations(label, operations)`, `newId(kind)` (the id maker the Tables list uses; `grep -n "newIndexId\|newId" features/tables-panel/*.svelte | head`), and `link(source, target)` (`useRelationshipActions().link` as `link-column-dialog.svelte` calls it). Entries:
   - `table_without_primary_key`: label "Add an id primary key"; apply reads the table, builds the `column.update { primary_key: false }` operations and one `column.add` at index 0 (name `id`, or `<table>_id` when `id` exists; type `uuid`, primary, not null; the rest as a new column in the Tables list gets), one apply labelled as the preview's.
   - `id_column_without_relationship`: label `Link to <table>.<column>` from `suggested_link` and the light index's names (the column name from `tableDetail` of the target if the index has no column names); apply calls `link`.
   - `foreign_key_without_index`: label "Add an index"; apply `keyTypeOperations(table, column, "index", newIndexId)`.
   - `one_to_one_not_unique`: label "Make it unique"; apply `keyTypeOperations(table, column, "unique", newIndexId)`.
   Label building is synchronous (the panel needs it at once); only `apply` reads the detail (async, errors swallowed as the dialog does).
2. `diagram-editor.svelte`: the `coreIssues` mapping adds `fix: issueFix(issue, context)` (keep the order and ids as they are).
3. `issue-fixes.test.ts` (Vitest, titles `EX-12.5 ...`): each builder's label from a sample issue, and the operations each apply sends (a fake context records `applyOperations` and `link` calls): the primary key with and without an existing `id` column and with another primary column, the index, the unique, the link with `suggested_link`; no fix for codes outside the registry.
4. `issues-fixes.spec.ts` (Playwright, in the `sides` loop, both pages, the online shop, titles `EX-12.5 ... (${side})`): for each of the four fixes, open the Issues panel, find the issue by its message (part 1's messages; pick from the shop's issues listed in Known facts, or add the case with the same steps on both pages, for example making a line one-to-one through its popup), click the fix button by its label, expect the issue gone and the badge count or badge gone, press the undo shortcut, expect the issue back. Copy the helpers from `issues-schema.spec.ts` (`issuesPanel`, `issueAbout`, `openIssuesPanel`), importing them if they are exported or moving them to a small shared helper file both specs import.

Pattern to copy: the registry shape of `core/ts-core/validation/index.ts`; the e2e steps of `issues-schema.spec.ts`.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/issues --reporter=dot | tail -20`, `bun run check`, `bun scripts/ci/no-em-dash.ts` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/preview-warnings`.
2. Follow the Code section (clean stop points: after `issue-fixes.ts` with its Vitest tests; after the editor wiring; after the e2e spec).
3. Commit (`feat:[#615] the Issues panel offers the design preview's one-click fixes`, `test:[#615] ...`), push, wait for CI on the head commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Issues panel's four fixes work on the real editor as on the preview, each one undoable change, with tests named `EX-12.5` on both pages.
- CI passes on the head commit (29 check runs).

## Review before ending

- `git diff origin/develop -- performance-budgets.json apps/web/tests/e2e/canvas-diagrams.ts` is empty (D5).
- Fill Result for X1 to X4 in `findings.md`.

- Tick this part in README Status and rewrite README Handoff.
