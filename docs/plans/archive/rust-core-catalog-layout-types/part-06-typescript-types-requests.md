# Part 6: request types, the pull request ready

## Goal

Request payloads and results become Rust types that generate the TypeScript in `requests.ts`, swapped the same way; every protocol type is generated (CR-03.13) and the pull request is ready with its description.

## Read first

1. This plan's README (Rules, Decisions, Handoff: the patterns parts 3 to 5 used, what stayed hand-written and why).
2. `packages/core-protocol/src/requests.ts` (all of it).
3. Part 5's proof and swap commits, `580de94` and `162f235`, as the pattern.
4. Rust: the request handlers, to see what each reads and answers: `src/session/requests.rs`, `src/editing/`, `src/viewing/`, `src/validation/validate_request.rs`, `src/import/import_requests.rs` and `open_imported.rs`, `src/export/export_requests.rs`, `src/tools/`, and `src/protocol/envelope.rs` (`REQUEST_TYPES`).

## Known facts

1. Part 5 generated `Scope`, `Detail`, `Rect`, `IndexEntry`, `RenderData`, `TypeCatalog`, `IssueList`, `TextChange` and `CoreFailure`, and part 4 `Operation` and its payload types: request types reference those, never redeclare them. Part 5's attribute patterns (Handoff) cover `u64` as `number`, `serde_json::Map` as `Record<string, unknown>` and booleans left out when false.
2. `RequestMap` maps each request name to `{ payload, result }`; `RequestType`, `RequestPayload`, `RequestResult`, `requestTypes` and `requestListIsExact` derive from it. Generate one payload struct and one result struct per request (`HelloPayload`, `HelloResult`, ...; `Empty` as an empty struct or the type parts 3 to 5 chose), plus the named types the file declares (`CoreKind`, `InputFormat`, `ExportFormat`, `ColumnWithoutExactMatch`, `DialectChangeReport`, `EnumDetail`, `ObjectDetail`); `TextChange` was generated in part 5. `RequestMap` then stays in `requests.ts` as a hand-written map over the generated payload and result types (a map type is not a Rust type), with the derived names and runtime list kept.
3. Payloads of bytes (`ArrayBuffer` in `open`, `import.parse`, and `export`'s result) are `ArrayBuffer` in TypeScript and `{ "$bytes": ... }` only on the harness pipe; override them to `ArrayBuffer` (`ts(type = "ArrayBuffer")`).
4. `EnumDetail = Enum & { column_count: number }`: a Rust struct with `#[serde(flatten)] enum: Enum` and `column_count` may come out as an intersection or as a flat object; either is fine if `Exact` holds (verify).
5. The two `dbml.*` requests are Phase 2: generate their types now; nothing answers them yet.
6. Requests the Rust core reads as JSON maps keep their hand-written checks and messages: the new types are for the protocol only, plus a Rust test that every request payload the conformance suite sends reads into its struct and every answer the core gives reads into its result struct, under `// AC: CR-03.13` above `#[test]` (part 4's `operation_payloads.rs` pattern, driven through the harness or the core directly).
7. After this part every file in `packages/core-protocol/src/` but `exact.ts`, `palette.ts` and `index.ts` re-exports generated types; update the comment in `index.ts` (it still says TypeScript is the source of truth) and the paragraph on `ts-rs` in `docs/plans/09-core-interface.md` (Rust is now the source of truth for the types).

## Code

Files: new Rust request type files (for example `src/protocol/request_types.rs`, or one per area next to the handlers), `packages/core-protocol/src/generated/` (new files), a committed type test `packages/core-protocol/src/generated-requests.test.ts` (removed in the swap commit, D9), `requests.ts`, `index.ts`, `docs/plans/09-core-interface.md`, the Rust test of fact 6, this plan's README.

1. Payload and result types with the derive line and the attributes parts 3 to 5 found; generate with `bun scripts/ci/generated-protocol-types.ts --write`.
2. Type test (`Exact` plus the field-name check, per request's payload and result and per named type); fix the Rust attributes until `bun run check` passes; commit (`feat:[#252] ...`).
3. Swap `requests.ts` to re-exports and the hand-written `RequestMap` over them; remove the type test; `bun run check` and `bun run test` pass across the workspace; commit (`refactor:[#252] ...`).
4. Fact 6's test and fact 7's comment and doc; commit (`test:[#252] ...`, `docs:[#252] ...`).
5. Pull request description (`gh pr edit 693 --body-file ...`): what the Rust core now does (`catalog.get`, `layout.auto`, every protocol type generated with `ts-rs` behind the `typescript` feature and checked in CI), the decisions a reviewer should know (from this README), the criteria the tests name (CR-03.3, CR-03.10, CR-03.13), conformance before (114 of 116) and after (116 of 116, none skipped), a test plan as plain bullet points (no checkboxes); no `Closes #252`. Then `gh pr ready 693`.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; `cargo test -p dbtablesketch-core --locked` and with `--features typescript` after each step, `bun run check` after steps 2 and 3.
3. Local checks as in the README rules, plus `bun run test` in `packages/core-protocol`.
4. Commit as above with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke. PF-01.5 at 2,000 tables in `performance` fails often for reasons outside this task (#694): re-run it once; if it fails again, say so in Handoff and the pull request.

## Done when

- When `requests.ts` re-exports generated types with `Exact` proven in a commit, the generation check covers every protocol file, the pull request is ready with its description, and every check on the head commit passes.

## Review before ending

- No behavior changed (`passing-checks.txt` lists all 116; the app compiles unchanged); `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (for the adviser's fold: criteria the tests name, what stayed hand-written in the protocol package and why, the 09-core-interface.md change).
