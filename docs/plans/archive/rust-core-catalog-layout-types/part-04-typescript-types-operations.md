# Part 4: operation types

## Goal

The 48 operation payloads become Rust types (`Operation`, internally tagged by `op`), generated with `ts-rs` and swapped into `packages/core-protocol/src/operations.ts` after a type test proves them `Exact` with the hand-written `Operation`, the way part 3 did for the model.

## Read first

1. This plan's README (Rules, Decisions D8 to D10, Handoff: "What parts 4 and 5 repeat").
2. `packages/core-protocol/src/operations.ts` (all of it) and `WithDefaults` in `packages/core-protocol/src/model.ts`.
3. Part 3's swap as the pattern: commit `7341b24` (`git show 7341b24 --stat`, then `packages/core-protocol/src/generated-model.test.ts` in it) and `2bb4b93` (`model.ts` re-exporting).
4. `crates/dbtablesketch-core/src/operations/mod.rs` (the `Operation` trait reading `&Map<String, Value>`, `OPERATIONS`) and one operation file to see how fields are read (`table_operations.rs`).
5. `scripts/ci/generated-protocol-types.ts` (the `--write` command).

## Known facts

1. The Rust core applies operations from JSON maps with hand-written checks and the TypeScript messages (CR-03.3 proves them). This part adds typed payloads for the protocol's types only: it must not change how operations are read or what they answer. Put the types in a new `src/operations/operation_types.rs` (one struct per payload, named after the operation, for example `TableAddOperation`, and `enum OperationPayload` or `Operation` with `#[serde(tag = "op")]` and `#[serde(rename = "table.add")]` per variant), so the trait named `Operation` can keep its name or the enum takes another name; the generated TypeScript name must be `Operation`.
2. Shapes to reproduce (verify each against the output): `Partial<Omit<X, "id">>` is a struct of every other field as optional (`ts(optional)`); a field that is nullable in `X` is `?: T | null` there (`Option<Option<T>>` with `ts(optional)`, or the form part 3 found); `WithDefaults<X, keys>` keeps `keys` required and makes the rest optional; `Record<Id, Id>` in `table.duplicate` needs the map override part 3 used; string unions (`"keep_members" | "delete_members"`) are Rust enums with `rename_all`.
3. `ts-rs` writes an internally tagged enum as a union of `{ "op": "x" } & Payload` members; `Exact` compares it with the hand-written `Operation`, so the member shapes must match exactly, including which fields are optional.
4. `OperationMap`, `OperationType` and `operationTypes` (a runtime list) stay in `operations.ts`: `OperationType` and `OperationMap` become derived from the generated `Operation` (`Operation["op"]`, and a mapped type over `Extract<Operation, { op: Type }>` without `op`), and the existing `operationListIsExact` check keeps the runtime list honest. Check that the app's uses of `OperationMap[...]` still compile.
5. A Rust test keeps the types honest against real payloads: every operation the conformance suite and the shared fixtures send deserializes into the typed enum (read them from the fixtures' `apply` batches where they exist, or from a list of one example per operation built from `operations.ts`'s doc), under `// AC: CR-03.13` above `#[test]`.

## Code

Files: new `crates/dbtablesketch-core/src/operations/operation_types.rs`, `src/operations/mod.rs` (module line, re-export), `packages/core-protocol/src/generated/` (new files), a type test `packages/core-protocol/src/generated-operations.test.ts` (committed, then removed in the swap commit, D9), `packages/core-protocol/src/operations.ts`, `packages/core-protocol/src/index.ts` (its comment), a Rust test file for fact 5, this plan's README.

1. The payload structs and the tagged enum per facts 1 to 3, every field with a doc comment (`ts-rs` copies them), `#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]` and `Deserialize` (for fact 5).
2. Generate with `bun scripts/ci/generated-protocol-types.ts --write`; write the type test (`true satisfies Exact<GeneratedOperation, Operation>`, plus the payload helper types `NewTable`, `NewColumn`, `Position` if they are exported); fix the Rust attributes until `bun run check` passes; commit (`feat:[#252] ...`).
3. Swap: `operations.ts` re-exports the generated `Operation` and keeps the derived `OperationMap`, `OperationType`, `operationTypes` and `operationListIsExact` (fact 4); remove the type test; `bun run check` and `bun run test` pass across the workspace; commit (`refactor:[#252] ...`).
4. Fact 5's test; the generation check passes.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; `cargo test -p dbtablesketch-core --locked` and with `--features typescript` after each step, `bun run check` after steps 2 and 3.
3. Local checks as in the README rules, plus `bun run test` in `packages/core-protocol`.
4. Commit as above with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke. The `performance` job's PF-01.5 at 2,000 tables fails often for reasons outside this task (#694): re-run it once; if it fails again, say so in Handoff and do not try to fix it here.

## Done when

- When `operations.ts` re-exports the generated `Operation` with `Exact` proven in a commit, every operation example deserializes in Rust, the generation check passes, `bun run check` passes, and every check on the head commit passes (or only #694's PF-01.5 after a re-run, noted).

## Review before ending

- No operation's behavior changed (`passing-checks.txt` and the Rust tests unchanged in what they check); `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the type names, the overrides used, the proving commit, what part 5 repeats).
