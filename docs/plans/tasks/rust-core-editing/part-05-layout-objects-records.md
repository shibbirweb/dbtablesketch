# Part 5: Layout, objects and records

## Goal

The Rust core implements the last Phase 1 operations as the TypeScript core does: `layout.move`, `layout.resize`, `layout.collapse`, `layout.lock`, `layout.bend`, `layout.route`, `layout.flow`, `objects.delete`, `objects.recolor`, `objects.paste`, `records.set` and `records.update_cells`. Every Phase 1 operation is in `hello`; their conformance checks pass natively and join `passing-checks.txt`; the pull request has its description and is ready.

## Read first

- `README.md` (rules, D1 to D13 and any later) and the Handoff (part 4: what waits on this part, and the `editing/tests.rs` test that uses `layout.lock` as its unregistered operation).
- `docs/plans/09-core-interface.md` lines 173 to 272: only these operations' payloads (grep `layout\.`, `objects\.`, `records\.`), and the clipboard format if `objects.paste` reads it (grep `clipboard`).
- `apps/web/src/lib/core/ts-core/operations/layout-operations.ts` (244 lines), `bulk-operations.ts` (117), `paste-operations.ts` (236), `records-operations.ts` (83), and `clipboard.ts` (95) only as far as `objects.paste` uses it; `geometry.ts` pieces beyond what `src/geometry.rs` already has.
- `packages/core-protocol/src/operations.ts`: only these operations' types; `packages/core-protocol/src/` clipboard payload type if `objects.paste` takes one (grep `ClipboardPayload`).
- In `packages/core-protocol/conformance/checks/`, the checks whose `requires` name one of these operations (grep `op:layout\.`, `op:objects\.`, `op:records\.` in `operation-checks.ts`, `editing-checks.ts`, `layout-checks.ts`, `clipboard-checks.ts`).
- `crates/dbtablesketch-core/src/operations/mod.rs`, `group_operations.rs` (the latest area file), `delete_objects.rs` (the per-kind deletes `objects.delete` dispatches to), `src/geometry.rs`.

## Known facts

- (2026-12-12, adviser) Layout operations change the layout, not the schema: `changed` reports them as layout changes (part 2's rule), and `layout.move` with a group moves its members as the TypeScript core does.
- (2026-12-12, adviser) `objects.delete` and `objects.recolor` take mixed ids (tables, groups, notes, relationships and so on) and reuse the per-kind deletes from `delete_objects.rs`; ids are reported in `removed`. `objects.paste` takes clipboard content with new ids and name clashes resolved as the TypeScript core does; the `clipboard.copy` request is not in this plan (a later task), so a clipboard check that needs `clipboard.copy` stays skipped; checks that paste a payload they build themselves can pass.
- (2026-12-12, adviser) Once every operation is registered, the unit test that reaches `unsupported` through an unregistered operation needs another route (for example a test-only registry without that entry) or goes, with the reason in Decisions.

## Code

Files: `crates/dbtablesketch-core/src/operations/` (`layout_operations.rs`, `bulk_operations.rs`, `paste_operations.rs`, `records_operations.rs`, `mod.rs` for the `OPERATIONS` lines), `src/clipboard.rs` (or the name the payload calls for) if `objects.paste` needs it, `src/geometry.rs`, `src/field_checks.rs`, `src/editing/tests.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, unit tests next to the code, this plan's README; `~/prefetch/dbtablesketch/rust-core-editing/pr-body.md`.

1. The twelve operations, one type each, ported rule by rule with the TypeScript error codes and messages, registered in `OPERATIONS`. Check that `hello` now lists `op:` for every name in the protocol's operation list (`packages/core-protocol/src/operations.ts`), with a Rust unit test comparing the registry with a list taken from that file (or a conformance check if one exists).
2. Fix or replace the `unsupported` unit test per Known facts.
3. Run the harness test; add every newly passing check to `passing-checks.txt` (sorted); none listed may fail. In Handoff, list the checks still skipped and the later task each waits for (validation, import, export, viewing, clipboard, catalog).
4. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, build the harness and run the Bun test, then `cargo clean`.
5. After all 29 check runs on the head commit pass: `pr-body.md` (what the Rust core now does: the protocol envelope, session requests, every Phase 1 operation with undo and redo, the native harness and the conformance suite in the Ubuntu `rust` job with the count of passing checks; CR-03.3's test exists but the criterion waits for the later tasks; a `Test plan` heading with plain bullets; no checkboxes; no closing keywords), then `gh pr edit 670 --body-file ~/prefetch/dbtablesketch/rust-core-editing/pr-body.md` and `gh pr ready 670`.

## Steps

1. `git pull` on `feat/rust-core-editing`.
2. Follow the Code section steps 1 to 4.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke (PF-01.5 and PF-03.1 are known near-flakes in `performance`: re-run once).
4. Code step 5.

## Done when

- When every Phase 1 operation's checks pass in CI, `passing-checks.txt` has grown and lost nothing, every check on the head commit passes, and the pull request is ready.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, `tsconfig.json`, `.github/workflows/ci.yml`, `scripts/ci/` and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the count of passing checks, the skipped checks and the task each waits for).
