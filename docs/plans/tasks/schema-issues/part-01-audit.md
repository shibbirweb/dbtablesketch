# Part 1: Audit

## Goal

`coverage.md`: EX-12.1 (one row per issue code, twelve rows), EX-12.2 and EX-12.3 checked against the code on the branch and against the design preview, with what exists (`path:line`), the gap (or `none`: only a test is missing) and the part that closes it (2 for the core, 3 for the panel, badges, export dialog and e2e). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D3) and Handoff.
- `docs/plans/acceptance/03-import-export.md` lines 98 to 104 (the criteria).
- `docs/plans/06-data-model.md` lines 386 to 410 (Validation) and `docs/plans/09-core-interface.md` lines 371 and 479 to 497 (the `issues` event, `validate`, the issue codes).
- The code below, by `grep -n` and line ranges.

## Known facts

- Checked 2026-12-11 on the branch base: the rules live in `apps/web/src/lib/core/ts-core/validation/` (`validation-rule.ts` 15 lines, `index.ts` 18, `error-rules.ts` 132, `warning-rules.ts` 208); every one of the twelve codes appears there. Only `enum-without-values.test.ts` tests a rule directly.
- The core emits `issues` from `core-state.ts:103` and `:127`; the UI receives them in `apps/web/src/lib/state/core-session.svelte.ts:400`.
- The Issues panel: `features/issues/issues-panel.svelte` (91 lines; `onLocateTable` at `:18` and `:81`), `panel-issue.ts`, and the dialect switch's issues `dialect-change-issues.ts` (DB-14.2, done).
- Badges: `canvas-ui/table-card/table-card.svelte:43` to `:146` (`issueCount`, `data-issue-badge`), fed from `canvas/canvas-state.svelte.ts` and `shell/diagram-editor.svelte`; CV-23.1 is ticked with tests in `tests/e2e/canvas-behavior.spec.ts:2954` and `design-parity.spec.ts:298` (`design-parity-pages.ts:245` notes the preview's own rules count differently from the core's).
- The export dialog: `canvas-ui/export-dialog/export-dialog.svelte`, shared by both pages (`shell/diagram-editor.svelte`, `design-preview/preview-editor.svelte`).
- The preview's issues: `features/design-preview/preview-issues.ts` (151 lines).

## Code

No code. Write one row per item:

- EX-12.1, one row per code (`missing_reference`, `duplicate_table_name`, `duplicate_column_name`, `multiple_primary_keys`, `relationship_column_count`, `table_without_primary_key`, `foreign_key_type_mismatch`, `relationship_target_not_unique`, `optional_mismatch`, `index_name_too_long`, `unknown_type`, `enum_without_values`): the rule's `path:line`, whether it matches the definition in `09-core-interface.md` (case rules, limits per dialect, which object ids it reports), and whether the core runs validation after every change (`apply`, undo, redo, import, paste; `issues_changed` in the `apply` result).
- EX-12.2: does the panel list core issues (or only the dialect switch's)? What does a click locate (tables only, or columns, relationships, indexes, enums too)? Do badges count core issues on both pages? Compare with the preview's panel (row text, grouping, order, icons) and write differences.
- EX-12.3: does the export dialog show an issue count (on the preview? on the real editor?) and allow export anyway; do issues ever block editing or saving (search for any guard on `issues` in the save path, `features/diagrams/`, `state/`).
- Each row's Planned in: 2 for core rules and their unit tests, 3 for the panel, badges, export dialog and e2e; `none` only when nothing but a test is missing, which then goes to 2 (unit) or 3 (e2e).
- Pattern to copy: `docs/plans/tasks/dialect-criteria/coverage.md` on `feat/dialect-criteria` (`git show origin/feat/dialect-criteria:docs/plans/tasks/dialect-criteria/coverage.md`), its row style and its "For part 2" / "For part 3" lists.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/schema-issues`.
2. Write `coverage.md` with its header and the rows (clean stop point: after any row).
3. Add, under the table, a short "For part 2" list (rule fixes, smallest first, and the unit tests to write) and a "For part 3" list (the panel, badges, export dialog changes and the e2e tests), and any question for the adviser as Q1, Q2.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#245] audit the schema issue criteria against the code`), push, wait for CI.

## Done when

- `coverage.md` has the fourteen rows with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
