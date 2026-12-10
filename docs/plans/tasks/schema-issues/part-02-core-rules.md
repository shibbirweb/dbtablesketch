# Part 2: Core rules

## Goal

The core's gaps from `coverage.md` closed, and one unit test per issue code naming EX-12.1: the code is reported with its object ids after a change, and cleared after the fix.

## Read first

- `README.md` (rules, decisions) and the Handoff from part 1.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The registry: `ts-core/validation/index.ts` (`validationRules = [...errorRules, ...warningRules]`, `validateDocument`); a rule is `{ code, severity, check(document): Issue[] }` (`validation-rule.ts`). The rules: `error-rules.ts` (`missing_reference` `:12`, `duplicate_table_name` `:68`, `duplicate_column_name` `:85`, `multiple_primary_keys` `:106`, `relationship_column_count` `:120`, the registry list `:127` to `:131`) and `warning-rules.ts` (`table_without_primary_key` `:33`, `foreign_key_type_mismatch` `:70`, `relationship_target_not_unique` `:99`, `optional_mismatch` `:113`, then `index_name_too_long`, `unknown_type`, `enum_without_values`).
- (2026-12-11, adviser) Test pattern: `ts-core/column-acceptance.test.ts:10` to `:30` (`startCore()` with `inProcessTransport(createTypescriptCore())`, `openedCore(diagram)` with `encodeDocument`); fixtures from `@dbtablesketch/core-protocol/conformance` (`blogDiagram`, `blogDiagramWithEverything`).
- (2026-12-11, adviser) `findCatalogType(dialect, typeName)` is exported from `ts-core/type-catalog/index.ts:29`; import it, do not edit the catalog files (the dialect task changes them).
- (2026-12-11, adviser) Badges and the panel's locate use the first table id in `object_ids` (coverage.md, EX-12.2 row). Adding table ids to relationship issues can badge tables on the real canvas that the design preview does not badge, which the CV-23 and CV-19 comparisons would catch (`tests/e2e/design-parity.spec.ts:298`, `canvas-behavior.spec.ts:2954`, and the note at `design-parity-pages.ts:245`).

## Code

Files: `ts-core/validation/error-rules.ts`, `ts-core/validation/warning-rules.ts`, `ts-core/validation/validation-rules.test.ts` (new), `docs/plans/09-core-interface.md` (the issue code paragraph, line 483 on).

Do coverage.md's "For part 2" items 1 to 6 in order, each as written there (D4 below: the table ids). Commit after item 5 (rules) and again after item 6 (tests), so a failed CI run points at one of them.

- Items 1 and 2: messages only. Search the unit and e2e tests for the old message texts (`git grep -n "has no primary key\|duplicate"` under `apps/web/src` and `apps/web/tests`) and update the ones that assert them.
- Item 3 (D4): keep each issue's current ids in their current order and add the table id where coverage.md says (after the relationship id for relationship issues; first for a column's or an index's missing reference). Add the one sentence to `09-core-interface.md`.
- Item 4: two more `missing_reference` checks in the same function, in the same style.
- Item 5: a small helper in `warning-rules.ts`, `canonicalTypeName(dialect, column)` returning `findCatalogType(dialect, column.type)?.name ?? nameKey(column.type)` plus the array dimensions; compare with it.
- Item 6: `validation-rules.test.ts`, one `describe` per code, titles `EX-12.1 <code> is reported with <ids> and cleared by <fix>`; plus the three extra tests coverage.md lists (the dialect change and undo, SQLite and `unknown_type`, `apply` and SQL `export` on a document with errors titled `EX-12.3 ...`). Copy `openedCore` from `column-acceptance.test.ts` into the new file (or import it if it is exported).

CI check that matters most: the `e2e (parity ...)` shards and `canvas-behavior.spec.ts` CV-23 tests. If one fails because the real canvas now badges a table the preview does not (or with another count), do not update a snapshot or change the preview: restore that rule's previous ids (keep the others), record which code and table in Handoff under "For the adviser", and carry on. The preview wins (AGENTS.md).

Local checks: `cd apps/web && bunx --bun vitest run src/lib/core/ts-core` and `bun run check`.

## Steps

1. `git pull` on `feat/schema-issues`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the core's Vitest tests for the files changed, and `bun run check`.
4. Commit (`feat:[#245] ...` or `test:[#245] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- Every EX-12.1 row in `coverage.md` has a Result naming its test.
- CI passes on the head commit.

## Review before ending

- Re-read the EX-12.1 line against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
