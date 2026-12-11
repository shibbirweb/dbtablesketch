# Part 1: Core warnings

## Goal

The TypeScript core reports the design preview's three extra warnings with its messages (EX-12.4), the unlinked column's issue carries its `suggested_link` (D4), the docs and conformance checks say so, and `findings.md` lists what the preview shows for each warning, fix and the suggestion, for parts 2 and 3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `apps/web/src/lib/features/design-preview/preview-issues.ts` (the whole file, about 175 lines: `suggestedLinkTarget`, `isIndexed`, `diagramIssues`).
- `apps/web/src/lib/core/ts-core/validation/` (`validation-rule.ts`, `index.ts`, `warning-rules.ts`; the tests by `grep -n "test(" validation-rules.test.ts | head -40`).
- `packages/core-protocol/src/events.ts` (line 7, `Issue`) and `packages/core-protocol/conformance/checks/validation-checks.ts`.
- `docs/plans/06-data-model.md` lines 386 to 410 (Validation) and `docs/plans/09-core-interface.md` lines 483 to 502 (Issue codes).
- The criteria EX-12.4 and EX-12.5 (`grep -n "EX-12" docs/plans/acceptance/03-import-export.md`) and RL-01.3 (`grep -n "RL-01.3" docs/plans/acceptance/01-canvas-editor.md`).

## Known facts

- (2026-12-12, adviser) The preview's messages: "`<table>.<column>` looks like a foreign key but has no relationship" (fix "Link to `<table>.<column>`"), "... is a foreign key without an index" (fix "Add an index", which sets the column's key type to index), "... is one-to-one but not unique" (fix "Make it unique"), and its existing "`<table>` has no primary key" carries the fix "Add an id primary key" (`addPrimaryKey` in `preview-diagram.svelte.ts` line 633: a first column `id`, or `<table>_id` when `id` is taken, as the only primary key). The real core already reports `table_without_primary_key` with the same message; the real Issues panel shows no fixes yet (`features/shell/diagram-editor.svelte` lines 491 to 520 map the core's issues to `PanelIssue` without `fix`; the shared `features/issues/issues-panel.svelte` already renders `issue.fix`).
- (2026-12-12, adviser) The preview's foreign key columns are every relationship's `fromColumnId` (`foreignKeyColumnIdsOf`, `preview-diagram.svelte.ts` line 82); "indexed" means a primary, unique or index key type, or an index whose first column it is (`isIndexed`). In the real model a column has `primary_key` and `unique` flags, and `table.indexes` have `kind` (`index`, `unique`, `primary`) and `parts` (`column_id` or an expression).
- (2026-12-12, adviser) The conformance check "validate reports errors and warnings" opens `blogDiagram()` and expects no issue at all; the new warnings may find some in it (for example a foreign key without an index). Keep the check's meaning: the fixture gets what makes it clean (an index, as the design preview's blog sample has, if it has one) or the check expects exactly the warnings the preview shows for the same schema; write which in `findings.md`.
- (2026-12-12, adviser) The real samples are the preview's (`openSample` in `tests/e2e/canvas-behavior-pages.ts`), so with these rules the real canvas gets the issue badges the preview already draws (PROGRESS: "the preview badges 6 sample tables with issues, the real canvas none until the validation rules are built"). Tests that count issues or badges on the real page (`issues-schema.spec.ts`, the status bar count, CV-23.1 in `design-parity.spec.ts`) may change; the preview's numbers are the expected ones.

## Code

Files: `packages/core-protocol/src/events.ts`, `apps/web/src/lib/core/ts-core/validation/warning-rules.ts`, a new test file `apps/web/src/lib/core/ts-core/validation/preview-warnings.test.ts`, `packages/core-protocol/conformance/checks/validation-checks.ts` (and its fixture in `packages/core-protocol/conformance/documents*` only if needed), `docs/plans/06-data-model.md`, `docs/plans/09-core-interface.md`, `findings.md` (new); tests elsewhere only where these rules change their expected issues.

1. Protocol: `export type SuggestedLink = { table_id: Id; column_id: Id };` and `Issue` gets `suggested_link?: SuggestedLink` (left out for every other code). Check the protocol's schema or exactness tests (`grep -rn "object_ids" packages/core-protocol` ) and add the field where they list `Issue`'s fields.
2. Three rules in `warning-rules.ts`, each a function plus a registry entry after `enum_without_values`:
   - `idColumnWithoutRelationship` (`id_column_without_relationship`): for each column matching `/^(.+)_id$/`, not `primary_key`, not a `from` column of any relationship: the candidate names `<base>`, `<base>s`, `<base>es`, `<base>` with `/y$/` as `ies`; the target table is the same table for `parent`, else another table whose name is one of them (compare as the preview does, exact names; if the preview's `find` takes the first match, take the first in `schema.tables` order); the target column is that table's first `primary_key` column. `object_ids: [table.id, column.id]`, `suggested_link: { table_id, column_id }`.
   - `foreignKeyWithoutIndex` (`foreign_key_without_index`): each `from` column of a relationship (once per column, not per relationship) that is not `primary_key`, not `unique`, and starts no index (`index.parts[0]` with its `column_id`). `object_ids: [table.id, column.id]`.
   - `oneToOneNotUnique` (`one_to_one_not_unique`): each `one_to_one` relationship whose first `from` column is neither `primary_key` nor `unique` (follow the preview: it checks the column's key type only; write in `findings.md` whether a unique index on it should count, with a recommended answer, without changing the preview's rule). `object_ids: [from.table.id, from column id, relationship.id]` (the table first, so the Issues panel locates it, EX-12.2).
   - Messages exactly as the preview's (`${table.name}.${column.name} ...`). Order within the list follows the registry, as the other rules.
3. Tests in `preview-warnings.test.ts`, titles starting `EX-12.4`: each rule fires on a small document and not on its fixed form (a relationship added, an index or unique added, the column made unique), the four name forms and `parent_id`, a primary key `_id` column and a column with a relationship give nothing, `suggested_link` names the target's primary key; one test runs the rules over the preview's two samples converted as the real samples are (if a helper exists, for example the fixture the e2e samples load from: `grep -rn "online-shop" apps/web/tests/e2e/*.ts | head`) and compares the messages with `diagramIssues` of the preview for the three codes; if no converter is reachable from Vitest, skip that test and note it.
4. Conformance: a check named for the three codes on a small document (`requires` the ops it applies), plus the blog fixture decision from Known facts.
5. Docs: three warning lines in `06-data-model.md` Validation (after the enum line) and the three codes with their object ids and `suggested_link` in `09-core-interface.md` Issue codes (and the `issues` event row at line 371: each `{ code, message, object_ids, suggested_link? }`), dated 2026-12-12, EX-12.4.
6. `findings.md`: the table from README (Shared result files) with rows W1 to W3 (the warnings: preview line, real rule), X1 to X4 (the fixes: preview label and what it does, the real protocol operation that can do the same as one undoable change, for example `column.update`, `index.add`, `relationship.add`, `column.add`; `grep -n "op:" packages/core-protocol/src/operations.ts`), S1 (the suggestion under a column: the preview's markup in `column-row-editor.svelte` lines 547 to 556, the real row `features/tables-panel/column-row.svelte`), each with Planned in (part 2 or 3); then "For part 2" and "For part 3" with the files and the operations; questions as Q1, Q2 with a recommended option.

Pattern to copy: `enumWithoutValues` in `warning-rules.ts` and `enum-without-values.test.ts` (a rule and its own test file).

Local checks: `cd apps/web && bunx --bun vitest run src/lib/core --reporter=dot | tail -20`, `cd packages/core-protocol && bun test | tail -20` (or its package script), `bun run check`, `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/preview-warnings`.
2. Follow the Code section (clean stop points: after the protocol and rules with their tests; after the docs; after `findings.md`).
3. Commit (`feat:[#615] the core reports the design preview's three extra warnings`, `docs:[#615] ...`), push, wait for CI on the head commit and fix what this part broke (the e2e tests whose expected issues change: the preview's numbers are right).
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The three codes are in the core's registry with the preview's messages and object ids, `suggested_link` on the first, Vitest tests named `EX-12.4` pass, the conformance checks pass.
- `06-data-model.md` and `09-core-interface.md` list the codes; `findings.md` has W1 to W3, X1 to X4, S1, "For part 2" and "For part 3".
- CI passes on the head commit (29 check runs).

## Review before ending

- No UI change in this part beyond tests whose expected issues changed.
- Tick this part in README Status and rewrite README Handoff.
