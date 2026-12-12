# Part 4: Relationships, groups and notes

## Goal

The Rust core implements `relationship.add`, `relationship.update`, `relationship.swap`, `relationship.delete`, `group.add`, `group.update`, `group.delete`, `group.move`, `group.set_members`, `note.add`, `note.update` and `note.delete` as the TypeScript core does; their conformance checks pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D12) and the Handoff (parts 2 and 3: the `Operation` trait, `OPERATIONS`, the recorder, `delete_objects.rs`, `field_checks.rs`, what still waits on this part).
- `docs/plans/09-core-interface.md` lines 173 to 272: only these operations' payloads (grep `relationship\.`, `group\.`, `note\.`).
- `apps/web/src/lib/core/ts-core/operations/relationship-operations.ts` (62 lines), `group-operations.ts` (163), `note-operations.ts` (65), and the helpers they import that the Rust core does not have yet (for example group membership, the layout of a group around its members, `geometry.ts` pieces beyond part 2's port, relationship kind rules); `delete-objects.ts` only for the relationship, group and note branches.
- `packages/core-protocol/src/operations.ts`: only these operations' types.
- In `packages/core-protocol/conformance/checks/operation-checks.ts` and `editing-checks.ts`, the checks whose `requires` name one of these operations (grep `op:relationship\.`, `op:group\.`, `op:note\.`).
- `crates/dbtablesketch-core/src/operations/mod.rs`, `index_operations.rs` (the latest area file), `delete_objects.rs`, `src/geometry.rs`, `src/field_checks.rs`.

## Known facts

- (2026-12-12, adviser) `group.add` takes `member_ids`; a group's layout follows its members (read how the TypeScript core sizes and places it and which layout entries it writes); `group.delete` has `keep_members` and `delete_members` choices; `group.move` moves the members with it. These decide `changed` (layout versus schema) and the `removed` list, which the checks compare.
- (2026-12-12, adviser) `relationship.swap` swaps the two ends with their optionality (`from_optional`, `to_optional`); `relationship.update` covers kind, names, `on_delete`, `on_update`. Deleting a table already cascades to its relationships (part 2's `delete_objects.rs`); reuse it.
- (2026-12-12, adviser) A check that also needs a layout, objects or records operation stays skipped until part 5; say which in Handoff.

## Code

Files: `crates/dbtablesketch-core/src/operations/` (`relationship_operations.rs`, `group_operations.rs`, `note_operations.rs`, `mod.rs` for the `OPERATIONS` lines, `delete_objects.rs` for any new branch), helpers the ports need (in `geometry.rs` or a new module named for what it does), `src/field_checks.rs` (field check lists), `crates/dbtablesketch-core-harness/passing-checks.txt`, unit tests next to the code, this plan's README.

1. The twelve operations, one type each, ported rule by rule with the TypeScript error codes and messages, registered in `OPERATIONS`.
2. Run the harness test; add every newly passing check to `passing-checks.txt` (sorted); none listed may fail.
3. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, build the harness and run the Bun test, then `cargo clean`.

## Steps

1. `git pull` on `feat/rust-core-editing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke (PF-01.5 and PF-03.1 are known near-flakes in `performance`: re-run once).

## Done when

- When those operations' checks pass in CI, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock` and this plan folder (plus earlier parts' files).
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (new modules, the count of passing checks, what still waits on part 5).
