# Part 2: layout.auto (CR-03.10, CR-03.3)

## Goal

The Rust core answers `layout.auto` with the design preview's tidy layout as one undo step, giving the TypeScript core's table and note positions within 1 pixel on shared fixtures and laying out 200 tables natively within the PF-03.1 budget (CR-03.10); with it no conformance check is skipped (CR-03.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `layout.auto` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts` and `apps/web/src/lib/core/ts-core/auto-layout.ts` (`autoLayoutOperations`).
3. `apps/web/src/lib/features/canvas-ui/auto-layout.ts` (all of it: `columnsByReference`, `orderedColumns`, `placeColumns`, `addLink`, `tidyLayout`) and `groupHeaderHeight`, `groupPadding` in `apps/web/src/lib/features/canvas-ui/table-geometry.ts`.
4. `apps/web/src/lib/core/ts-core/auto-layout-acceptance.test.ts` and `apps/web/src/lib/features/canvas-ui/auto-layout.test.ts` (the cases to share).
5. `crates/dbtablesketch-core/src/geometry.rs` (`table_height`, note sizes), `src/defaults.rs` (default table width), `src/editing/apply.rs` (`apply_as_one_step`), `src/tools/mod.rs` (`TOOL_REQUESTS`) and the session's view options in `CoreState`.
6. `packages/core-protocol/conformance/checks/layout-checks.ts` and `autoLayout` in `performance-budgets.json`.

## Known facts

1. `layout.auto`: `requireEditableDocument("layout.auto")`; `scope` other than `"all"` is `unsupported`, `layout.auto lays out the whole diagram only (scope all)`; a non-text `label` is `invalid_request`, `layout.auto needs a label for the undo history`; `snap_step` must be `null`, missing, or a number above 0, else `invalid_request`, `snap_step must be a number above 0 or null`. Operations: one `layout.move` with every unlocked table and every note at its rounded tidy position (tables first, in schema order, then notes), then a `layout.route` with `route: null` for each relationship whose layout has a `bend` or a `route`; none for a diagram without tables. Applied with `applyAsOneStep` only when there are operations. Answer `{ revision }`.
2. `tidyLayout` is pure and deterministic: columns by references (cycles and self-references cut), ordering within columns by linked tables, groups as blocks with their own columns (header 30, padding 20), notes under the column of the nearest table, gaps 72, 36, 96, 48 and 24; `snap` rounds with `Math.round(position / step) * step`, or `Math.round(position)` without a step. JavaScript's `Math.round` rounds halves up (toward positive infinity), not away from zero: port that, not Rust's `f64::round`.
3. Table heights are `tableHeight(table, collapsed, view)` with the session's view options (comments shown or not), as the light index uses; Rust's `table_height` is the same function.
4. CR-03.10 asks for the same positions within 1 pixel and 200 tables within the PF-03.1 budget (`autoLayout.milliseconds` 500, `tableCount` 200 in `performance-budgets.json`). The Rust test reads the budget from that file.
5. After this part only the `layout.auto` check was skipped (part 1 Handoff); with it listed, the conformance test should run all 116 checks with none skipped, which is CR-03.3's evidence (its test is the harness test, `crates/dbtablesketch-core-harness/tests/native-rust-core.test.ts`; name `CR-03.3` in that test's title if it is not named yet).

## Code

Files: new `crates/dbtablesketch-core/src/tools/` files (`tidy_layout.rs` with the preview's algorithm, `auto_layout.rs` with `auto_layout_operations`, `layout_auto.rs` with the request), `src/tools/mod.rs`, `src/tools/tests.rs`, `crates/dbtablesketch-core/tests/auto_layout_fixtures.rs`, `packages/core-protocol/fixtures/auto-layout/` (cases and `README.md`), `apps/web/src/lib/core/ts-core/auto-layout-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, the harness test title if fact 5 needs it, this plan's README.

1. `tidy_layout(input: &LayoutInput) -> LayoutResult` ported function by function, with `LayoutTable { id, x, y, width, group_id, height, is_locked }`, `LayoutNote`, positions in `Vec`s or ordered maps that keep TypeScript's insertion order where the algorithm iterates them; a `javascript_round` helper (fact 2).
2. `auto_layout_operations(document, view, snap_step) -> Vec<Operation>` as fact 1.
3. `layout_auto_request` per fact 1, in `TOOL_REQUESTS` in the TypeScript order (`catalog.get`, `layout.auto`, `clipboard.copy`).
4. Shared fixtures: `packages/core-protocol/fixtures/auto-layout/<case>.json` with `{ document, view, snap_step, operations }`, written by `auto-layout-fixtures.test.ts` from `autoLayoutOperations` with `WRITE_AUTO_LAYOUT_FIXTURES=1` and checked otherwise. Cases: the valid file format fixtures; the shapes `auto-layout.test.ts` and `auto-layout-acceptance.test.ts` cover (cycles, self-references, groups, notes, locked tables, collapsed tables, comments hidden, bends and routes to reset, a snap step); and a generated 200-table diagram with groups and relationships (a seeded generator in the test, its document written into the fixture). `tests/auto_layout_fixtures.rs` compares each case's operations, positions within 1 pixel and everything else exactly, under `// AC: CR-03.10` above `#[test]`.
5. Timing: a Rust test under `// AC: CR-03.10` that lays out the 200-table case through `layout.auto` and fails above `autoLayout.milliseconds`, read from `performance-budgets.json` (measured once more when it misses, as the budget allows).
6. Unit tests for each fact 1 error and the empty diagram.
7. Run the harness test; add the layout check to `passing-checks.txt`, sorted; confirm none is skipped.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus the new Vitest file in `apps/web`.
4. Commit (`feat:[#252] ...`, `test:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the layout fixtures match within 1 pixel, the 200-table timing test passes within the budget, the conformance test runs every check with none skipped, and every check on the head commit passes.

## Review before ending

- `passing-checks.txt` lost nothing and lists all 116 checks; `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the layout functions, the fixture format, the timing measured, that no check is skipped).
