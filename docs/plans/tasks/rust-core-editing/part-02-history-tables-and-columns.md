# Part 2: History, tables and columns

## Goal

The Rust core applies operations with the revision, history and dirty rules of the TypeScript core, undoes and redoes them, and implements the table and column operations (`table.add`, `table.update`, `table.delete`, `table.duplicate`, `column.add`, `column.update`, `column.delete`, `column.move`); the conformance checks for them pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D7) and the Handoff (part 1: how operations plug in, `commit_change`, `require_editable_document`, the capability list, `HistoryStatus::empty()` to replace).
- `docs/plans/09-core-interface.md` lines 124 to 282 (`apply`: payload, all-or-nothing batches, `merge_key`, the result, the `changed` event with `removed`, layout versus schema changes; Operations: the table and column operations' payloads; History: undo, redo, labels, limits).
- `apps/web/src/lib/core/ts-core/requests/editing-requests.ts` (107 lines), `run-operations.ts` (56), `history.ts` (83), `change-recorder.ts` (72), `operations/operation-context.ts` (49), `operations/index.ts` (32), `operations/table-operations.ts` (223), `operations/column-operations.ts` (68); and only the helpers these import that the Rust core does not have yet (`defaults.ts` for the default table color and column type, `field-checks.ts` if part 1's `field_checks.rs` lacks a check, `ids.ts`, `index-names.ts` if `table.duplicate` renames indexes).
- `packages/core-protocol/src/operations.ts`: only the table and column operation types (grep `table\.` and `column\.`).
- `packages/core-protocol/conformance/checks/editing-checks.ts` (385 lines: the apply, history and error checks) and, in `checks/operation-checks.ts`, only the checks whose `requires` name a table or column operation (grep `op:table\.` and `op:column\.`).
- `crates/dbtablesketch-core/src/core.rs`, `src/session/`, `src/protocol/capabilities.rs` (part 1's code these changes go into).

## Known facts

- (2026-12-12, adviser) Several editing checks need more than tables and columns (for example the enum delete conflict needs `op:enum.delete`, the primary key conflict needs index operations); they stay skipped until parts 3 to 5 add those capabilities. Report only `op:` capabilities whose operation is fully implemented.
- (2026-12-12, adviser) A check passes only when the whole exchange matches, events included: `apply` announces `changed`, `history` and `dirty` before its response, one revision per change, with `removed` for deleted objects and the layout-versus-schema distinction; undo and redo labels name the next steps; batches with the same `merge_key` are one undo step; a failing operation takes the earlier ones in its batch back.
- (2026-12-12, adviser) Undo design is the part's choice as long as results equal the TypeScript core's: the TypeScript core records inverse changes per batch (`change-recorder.ts`); a document snapshot per step is simpler in Rust but costs memory on large diagrams (PF-02 measures memory). Recommended: follow the TypeScript recorder's approach; record the choice.
- (2026-12-12, adviser) Operations are a registry: one type per operation implementing a shared trait (name, payload parsing with the TypeScript messages for invalid fields, apply to the document with the recorder), listed in one table that `apply` and `hello` both read.

## Code

Files: `crates/dbtablesketch-core/src/editing/` (`mod.rs`, `apply.rs`, `history.rs`, `change_recorder.rs` or the snapshot equivalent), `src/operations/` (`mod.rs` with the trait and registry, `operation_context.rs`, `table_operations.rs`, `column_operations.rs`), `src/core.rs`, `src/session/` (history status), `src/protocol/capabilities.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, Rust unit tests next to the code for rules the conformance checks do not reach, this plan's README.

1. `apply`, `undo`, `redo` requests in an `EDITING_REQUESTS` list chained in `core.rs`; the batch runs all or nothing; each change bumps the revision, stamps `meta.updated_at` and `meta.app_version`, and emits `changed`, `history`, `dirty` in the TypeScript order; read-only documents refuse with `unsupported` (part 1 has the rule).
2. History with labels and `merge_key` as `history.ts` does; `replace_document` emits the real empty history.
3. The eight table and column operations, ported rule by rule with the same error codes and messages (`not_found`, `conflict`, `invalid_op` with the field checks), including the default table color in turn (`auto` gives the next palette color) and the default column type from the settings.
4. Capabilities: `apply`, `undo`, `redo` and `op:<name>` for the eight operations.
5. Run the harness test; add every newly passing check to `passing-checks.txt` (sorted); no listed check may fail.
6. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, build the harness and run the Bun test (the harness README says how), then `cargo clean`.

## Steps

1. `git pull` on `feat/rust-core-editing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the apply, undo, redo, table and column checks the Rust core reports capabilities for pass in CI, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock` and this plan folder (plus part 1's files).
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the operation trait and registry, how history records changes, the count of passing checks).
