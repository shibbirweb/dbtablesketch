# Part 1: Validation and issues (CR-03.4)

## Goal

The Rust core implements every validation rule of the TypeScript core, answers `validate`, and sends the `issues` event after `new`, `open` and every change as the TypeScript core does; a shared set of issue fixtures is read by a Rust test and a TypeScript test, both naming CR-03.4, and both cores give the same codes, messages and object ids on it; the validation checks pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D3) and the Handoff.
- `docs/plans/acceptance/07-platform.md`: CR-03.4; `docs/plans/acceptance/03-import-export.md`: `## EX-12` (the schema issues criteria: what each rule must report).
- `docs/plans/09-core-interface.md`: the `validate` request (grep `validate`) and the `issues` event row in `## Events (core to UI)`.
- `apps/web/src/lib/core/ts-core/validation/` : `validation-rule.ts` (15 lines), `index.ts` (18), `error-rules.ts` (155), `warning-rules.ts` (364), and the test files' names and first 30 lines each (`validation-rules.test.ts`, `preview-warnings.test.ts`, `enum-without-values.test.ts`): which documents they build and what they assert.
- Where the TypeScript core sends `issues` and answers `validate` (grep `issues` and `validate` in `apps/web/src/lib/core/ts-core/core-state.ts`, `requests/`).
- `packages/core-protocol/conformance/checks/validation-checks.ts` (181 lines) and, in `checks/catalog-checks.ts`, the check that requires `validate`.
- `crates/dbtablesketch-core/src/session/mod.rs` (`replace_document`, `commit_change`: where `issues` must be sent; the part 1 and 2 notes D6 and D10 of `archive/rust-core-editing/README.md` say `issues_changed` is always false so far), `src/core.rs` (the request registry), `src/document_lookup.rs`.

## Known facts

- (2026-12-12, adviser) Issue codes: the core has fifteen (twelve from EX-12.1 plus EX-12.4's three: a `<name>_id` column with no relationship and its `suggested_link`, an optional mismatch, a table without a primary key with its fix), split into errors and warnings; `object_ids` and `suggested_link` matter for the canvas badges and the Issues panel's one-click fixes.
- (2026-12-12, adviser) Shared fixtures (D2): recommended place `packages/core-protocol/fixtures/issues/`, each fixture a small `.dbts.json` document plus an `expected-issues.json` (or one JSON file listing `{ document, expected: { errors, warnings } }` cases) covering every code at least once and a clean document. The TypeScript test (in `apps/web/src/lib/core/ts-core/validation/`, named `test("CR-03.4 ...")`) runs the TypeScript rules on each fixture and compares with the expected file; the Rust test (`// AC: CR-03.4`) does the same. Write the expected file from the TypeScript core's output once (a Bun one-liner), check it by eye against EX-12, then both tests must pass on it.
- (2026-12-12, adviser) `changed.issues_changed` (part 2 of the editing plan left it false) becomes true when a change alters the issue list, as the TypeScript core computes it.

## Code

Files: `crates/dbtablesketch-core/src/validation/` (`mod.rs` with the rule trait and registry, `error_rules.rs`, `warning_rules.rs`), `src/session/mod.rs` (issues after `new`, `open`, each change, undo and redo; `issues_changed`), the `validate` request in the core's request registry, `packages/core-protocol/fixtures/issues/` (or the place you decide), `crates/dbtablesketch-core/tests/validation_issue_fixtures.rs`, a TypeScript test file next to the TypeScript validation tests, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. The rule trait and registry; every error and warning rule ported with its code, message and `object_ids` (and `suggested_link` where the TypeScript rule gives one), in the TypeScript order.
2. `validate` and the `issues` event at the TypeScript points; `issues_changed` on `changed`.
3. The shared fixtures and the two tests naming CR-03.4.
4. Capabilities: `validate`. Run the harness test; add newly passing checks to `passing-checks.txt` (sorted); none listed may fail.
5. Local checks: Rust as in the README rules; for the TypeScript test `cd apps/web && bunx --bun vitest run src/lib/core/ts-core/validation` and `bun run check` at the root.

## Steps

1. `git pull` on `feat/rust-core-viewing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...` for the core, `test:[#252] ...` for the shared fixtures and tests) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When both CR-03.4 tests pass on the shared fixtures, the validation checks pass natively in CI and join `passing-checks.txt`, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, the shared fixture folder, the one TypeScript test file and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the rule registry, the fixture place and format, the count of passing checks).
