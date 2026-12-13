# Part 5: render, catalog, event and envelope types

## Goal

The render, catalog, event and envelope types generate from Rust and replace the hand-written ones in `render.ts`, `catalog.ts`, `events.ts` and `envelope.ts` the same way part 3 did for the model; `palette.ts` holds a value, not types, and stays.

## Read first

1. This plan's README (Rules, Decisions D8 to D10, Handoff: part 4's patterns and proof).
2. `packages/core-protocol/src/render.ts`, `catalog.ts`, `events.ts`, `envelope.ts` (all of each), and `TextChange` in `requests.ts`.
3. Part 4's proof and swap as the pattern: commits `c3b3c05` (`packages/core-protocol/src/generated-operations.test.ts`: `Exact` plus the `IsSameShape` field-name check) and `11ff42b`.
4. Rust: `crates/dbtablesketch-core/src/rendering/mod.rs` and `render_scope.rs` (`ColumnRender` ... `RenderData`, `Rect`, `Detail`), `src/geometry.rs` (`IndexEntry`), `src/document_lookup.rs` (`ObjectKind`), `src/type_catalog/` (`TypeCatalog`, `CatalogType`, `TypeParam`, `TypeFamily`, `TypeAttribute`), `src/protocol/envelope.rs` (`PROTOCOL_VERSION`, `ErrorCode`, how responses and events are written), `src/validation/` (the issue types), and where the core writes each event (`changed`, `history`, `issues`, `dirty`, `progress`, `log`).

## Known facts

1. Most render and catalog types already exist in Rust with `Serialize`; add the derive line (`#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]`) and the attributes part 3 and part 4 found (`ts(optional)`, the nullable patterns). Catalog types hold `&'static str` and `&'static [T]`, which `ts-rs` writes as `string` and `T[]` (verify).
2. Events: the core writes event payloads as JSON today. Add one Rust struct per payload in `EventMap` (`ChangedEvent`, `HistoryEvent`, `DirtyEvent`, `ProgressEvent`, `LogEvent` with its level enum, `DbmlEditsEvent`, `DbmlDiagnosticsEvent`, and `IssueList`, `Issue`, `SuggestedLink` where they are not types yet), generated; `EventMap` stays in `events.ts` as a mapped type over the generated payloads (`changed: ChangedEvent`, ...), with `EventType`, `EventPayload`, `eventTypes` and `eventListIsExact` kept. The two `dbml.*` events are Phase 2 (code mode): their types are generated now, nothing emits them yet. Use the structs where the core builds the payload only if it is a small change; otherwise a Rust test (as part 4's `operation_payloads.rs`) reads every event the conformance harness sees into its struct.
3. `TextChange` is in `requests.ts` but `events.ts` uses it: generate it in this part and let `requests.ts` re-export it now (part 6 does the rest of `requests.ts`).
4. Envelope: `ErrorCode` is the union of `errorCodes` (a runtime list kept by hand with an `Exact` check against the generated union, as `operationTypes`), `ProtocolError` (`details?: Record<string, unknown>`: check how `ts-rs` writes a `serde_json::Map` and override to match), and the generic `RequestMessage<Type, Payload>`, `ResponseMessage<Result>` (a union on `ok`), `EventMessage<Event, Payload>` and `CoreMessage`. `ts-rs` supports generics, but defaults (`= string`, `= unknown`) and a union tagged by a boolean may not come out as written (verify): when a generic message type cannot be generated `Exact`, keep it hand-written in `envelope.ts` built from generated parts, and record which and why as a Decision. `PROTOCOL_VERSION` and `isEvent` are values and stay.
5. `palette.ts` exports only the `tableColorPalette` value: no change.

## Code

Files: the Rust files of Read first 4 (derives and attributes; new payload structs in a new `src/protocol/event_types.rs` or next to where each event is written), `packages/core-protocol/src/generated/` (new files), a committed type test `packages/core-protocol/src/generated-render-catalog-events.test.ts` (removed in the swap commit, D9), `render.ts`, `catalog.ts`, `events.ts`, `envelope.ts`, `requests.ts` (only `TextChange`), `src/index.ts` (its comment), a Rust test for event payloads if fact 2 needs one, this plan's README.

1. Derives and payload structs; generate with `bun scripts/ci/generated-protocol-types.ts --write`.
2. The type test: `Exact` and the field-name check per type (part 4's pattern); fix the Rust attributes until `bun run check` passes; commit (`feat:[#252] ...`).
3. Swap the four files (and `TextChange`) to re-exports, keeping the derived maps, runtime lists and values; remove the type test; `bun run check` and `bun run test` pass across the workspace; commit (`refactor:[#252] ...`).
4. The event payload test if needed (`// AC: CR-03.13` above `#[test]`); the generation check passes.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; `cargo test -p dbtablesketch-core --locked` and with `--features typescript` after each step, `bun run check` after steps 2 and 3.
3. Local checks as in the README rules, plus `bun run test` in `packages/core-protocol`.
4. Commit as above with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke. PF-01.5 at 2,000 tables in `performance` fails often for reasons outside this task (#694): re-run it once; if it fails again, say so in Handoff.

## Done when

- When those four files re-export generated types with `Exact` proven in a commit, the generation check passes, `bun run check` passes, and every check on the head commit passes.

## Review before ending

- No behavior changed (`passing-checks.txt` unchanged; the app compiles unchanged); `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the new type names, what stayed hand-written and why, the proving commit, what part 6 repeats for `requests.ts`).
