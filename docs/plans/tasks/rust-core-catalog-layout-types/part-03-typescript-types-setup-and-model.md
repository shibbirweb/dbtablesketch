# Part 3: ts-rs setup and the model types (CR-03.13)

## Goal

`ts-rs` sits behind an optional `typescript` cargo feature; the model types generate TypeScript into `packages/core-protocol/src/generated/`, a type test proves each generated type `Exact` with its hand-written one in `model.ts`, `model.ts` then re-exports the generated types, and a CI step fails when a fresh generation differs from the committed files (CR-03.13).

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `packages/core-protocol/src/model.ts` (all of it), `src/exact.ts`, `src/index.ts`, `src/protocol.test.ts` (how type tests are written), `package.json`, `tsconfig.json` and `tsconfig.test.json`, and `tsconfig.base.json` at the root (`moduleResolution: bundler`, `verbatimModuleSyntax`).
3. `crates/dbtablesketch-core/Cargo.toml` and `src/model/` (every file: the serde attributes decide the TypeScript shape).
4. The `rust` job in `.github/workflows/ci.yml` (the steps next to "sqlparser is pinned exactly (CR-03.12)") and `scripts/ci/crate-licenses.ts` (new crates must pass it).
5. `docs/plans/09-core-interface.md`, the paragraph on `ts-rs` under the protocol types.

## Known facts

1. `ts-rs` is 12.0.1 on crates.io (2026-12-13), MIT. Pin it exactly (`=12.0.1`) like sqlparser, as an optional dependency enabled only by `typescript = ["dep:ts-rs"]`. The derive goes on as `#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]` with `#[cfg_attr(feature = "typescript", ts(export))]`, so neither WebAssembly module nor the default build carries it.
2. `ts-rs` writes files when its generated tests run (`cargo test --features typescript export_bindings`, output folder from `TS_RS_EXPORT_DIR` or `#[ts(export_to = ...)]`), one file per type with `import type` lines between them and a header comment. Check the exact command, file layout and import style against the 12.0.1 docs before relying on them (verify).
3. Shapes that need care (verify each against the generated output): maps (`BTreeMap<Id, V>`) come out as `{ [key in string]?: V }`, which is not `Exact` with `Record<Id, V>` in `model.ts`: use `#[ts(type = ...)]` or `#[ts(as = ...)]` so it matches; `Diagram.format` is a Rust `String` but the literal `"dbtablesketch"` in TypeScript: override it; `u32` and `f64` give `number`, but `u64` and `i64` give `bigint`: override any such field to `number`; `Option<T>` fields with `skip_serializing_if` are optional (`?:`) in TypeScript, plain `Option<T>` is `T | null`; untagged enums (`ColumnType`) and tagged ones (`Default` with `kind`) must come out as the same unions; `Id` and `Color` are `string` aliases in TypeScript, and a generated `string` is `Exact` with them.
4. The package's own imports have no file extension (`./model`) under `moduleResolution: bundler`; generated `import type` lines must resolve the same way.
5. `Exact<A, B>` in `exact.ts` is `true` only when each type is assignable to the other; a type test assigns `true` to it per pair, so a mismatch fails `bun run check` (the package's `typecheck`).

## Code

Files: `crates/dbtablesketch-core/Cargo.toml`, `Cargo.lock`, `crates/dbtablesketch-core/src/model/*.rs` (derive and `ts` attributes only, no behavior change), `packages/core-protocol/src/generated/` (the generated model files), `packages/core-protocol/src/generated-model.test.ts` (or a `.test-d.ts` file the test tsconfig checks) with one `Exact` assertion per model type, `packages/core-protocol/src/model.ts` (re-exports once proven), `scripts/ci/generated-protocol-types.ts` and its test (or a CI step running the commands directly), `.github/workflows/ci.yml`, `.prettierignore` if the generated files must stay as written, `docs/plans/09-core-interface.md` if the generation command needs recording, this plan's README.

1. Add `ts-rs` per fact 1; `cargo build -p dbtablesketch-core --target wasm32-unknown-unknown --locked` and the `--no-default-features` builds still succeed without it; `cargo tree` shows no `ts-rs` without the feature.
2. Derive `TS` on every type `model.ts` declares (Diagram, Settings, Meta, SchemaSection, Schema, Enum, EnumValue, Table, ColumnType, Default, Column, Index, IndexPart, Check, Records, Relationship and its ends, Group, Note, Layout and its entries, Dialect, RelationshipStyle, and the rest of the file), with the overrides fact 3 needs; generate into `packages/core-protocol/src/generated/`.
3. The type test: `const diagramMatches: Exact<GeneratedDiagram, Diagram> = true;` per type, importing the generated ones under other names. Fix the Rust attributes until it compiles; never loosen `Exact`.
4. Then `model.ts` becomes re-exports of the generated types (keeping its doc comments on the exported names where TypeScript allows, or moving them to the Rust doc comments, which `ts-rs` copies), so the app's imports stay the same; `bun run check` and `bun run test` pass across the workspace.
5. CI: a step in the `rust` job, "Protocol types match their Rust source (CR-03.13)", that regenerates into the committed folder and fails on any difference (`git diff --exit-code packages/core-protocol/src/generated`), with a message saying which command to run. Name CR-03.13 in a test: the script's test, or a Rust test under `// AC: CR-03.13` above `#[test]` that generates into a temp folder and compares with the committed files.
6. Commit the generated files.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` (and with `--features typescript`) after each step, `bun run check` after steps 3 and 4.
3. Local checks as in the README rules, plus `bun run test` in `packages/core-protocol`.
4. Commit (`feat:[#252] ...` for the derives, `refactor:[#252] ...` for `model.ts` switching to generated types, `ci:[#252] ...` for the step) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the generated model types are committed and re-exported with `Exact` proven, the CI step compares a fresh generation, `bun run check` passes, and every check on the head commit passes.

## Review before ending

- `ts-rs` is absent from the default and WebAssembly builds; `passing-checks.txt` lost nothing; `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the generation command, the overrides used and why, the folder layout, the CI step's name, what parts 4 and 5 repeat).
