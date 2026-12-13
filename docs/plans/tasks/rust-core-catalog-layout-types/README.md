# rust-core-catalog-layout-types The Rust core's catalog, auto layout and generated protocol types (#252, CR-03)

The sixth and last CR-03 task (#252, the Rust core crate). After the model (#663), editing (#670), viewing (#675), import (#681) and export (#686) tasks, every conformance check passes natively except the two that need `catalog.get` and `layout.auto`. This task adds `catalog.get`, `layout.auto` with the design preview's tidy layout, and generates the TypeScript protocol types in `packages/core-protocol` from Rust types with `ts-rs`. It covers CR-03.10 (auto layout within 1 pixel of the TypeScript core, 200 tables natively within the PF-03.1 budget), CR-03.13 (protocol types generated with `ts-rs`, committed, checked in CI) and, once no check is skipped, CR-03.3 (the conformance suite passes natively with no check skipped), in `docs/plans/acceptance/07-platform.md`.

The TypeScript core is the reference: `catalog.get` and `layout.auto` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts`, `auto-layout.ts`, the preview's `apps/web/src/lib/features/canvas-ui/auto-layout.ts` (`tidyLayout`), `type-catalog/`; the protocol types in `packages/core-protocol/src/` (about 1,080 lines: `model.ts`, `operations.ts`, `requests.ts`, `events.ts`, `render.ts`, `catalog.ts`, `palette.ts`, `envelope.ts`).

The work is six parts (D10). Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-catalog-layout-types part N from docs/plans/tasks/rust-core-catalog-layout-types/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/rust-core-catalog-layout-types` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-core-catalog-layout-types` from `origin/develop` at `ae9a9ab`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for tests and fixtures, `ci:` for the workflow, `refactor:` for the protocol package switching to generated types, `docs:` for the plan) | 2026-12-13 |
| Pull request | #693 (draft; part 6 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #252 (CR-03, the feature); part sub-issues #688 to #692 and #695 (label `part`) | 2026-12-13 |
| Criteria | CR-03.3, CR-03.10, CR-03.13 in `docs/plans/acceptance/07-platform.md` (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-catalog-layout-types`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI). `ts-rs` sits behind an optional cargo feature (`typescript`), off by default, so neither WebAssembly module carries it.
- The TypeScript core is the reference for behavior; never change its behavior. Parts 3 to 5 change `packages/core-protocol`'s type files only by replacing hand-written types with generated ones of exactly the same shape (checked with `Exact` before the swap).
- `crates/dbtablesketch-core-harness/passing-checks.txt` only grows.
- Rust tests name their criterion with `// AC: <ID>` on the line above `#[test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line). TypeScript tests name it in the test title.
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, build the harness with the `conformance` profile and run its Bun test (its README says how), then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes.
- Never read a file through a path with a glob or `..` outside the worktree. Never add a deliberately bad dependency to a real `Cargo.toml`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-catalog-layout-types/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: grows part by part.
- `packages/core-protocol/src/generated/`: the generated TypeScript, added part by part.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-catalog-get.md` | opus | #688 | `catalog.get` (types with aliases, params, families and attributes, default functions); the catalog checks pass natively |
| 2 | `part-02-auto-layout.md` | opus | #689 | `layout.auto` with the tidy layout as one undo step, within 1 pixel of TypeScript on shared fixtures and within the PF-03.1 budget natively (CR-03.10); no conformance check skipped (CR-03.3) |
| 3 | `part-03-typescript-types-setup-and-model.md` | opus | #690 | `ts-rs` behind the `typescript` feature, the model types generated into `packages/core-protocol/src/generated/`, checked `Exact` against `model.ts`, then `model.ts` re-exporting them; the CI check that a fresh generation matches (CR-03.13) |
| 4 | `part-04-typescript-types-operations.md` | opus | #691 | The 48 operation payloads as Rust types (`Operation` tagged by `op`), generated and swapped into `operations.ts` |
| 5 | `part-05-typescript-types-render-catalog-events.md` | opus | #692 | Render, catalog, event and envelope types generated and swapped into `render.ts`, `catalog.ts`, `events.ts` and `envelope.ts` |
| 6 | `part-06-typescript-types-requests.md` | opus | #695 | Request payloads and results as Rust types, generated and swapped into `requests.ts`; every protocol type generated (CR-03.13); the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 catalog.get (2026-12-13)
- [x] Part 2 layout.auto (CR-03.10, CR-03.3) (2026-12-13)
- [x] Part 3 ts-rs setup and model types (CR-03.13) (2026-12-13)
- [x] Part 4 Operation types (2026-12-13)
- [x] Part 5 Render, catalog, event and envelope types (2026-12-13)
- [x] Part 6 Request types, the pull request ready (2026-12-13)

## Decisions

- D1 (2026-12-13, adviser): the last CR-03 task holds catalog, auto layout and `ts-rs` in five parts: two requests first (they end the skipped checks), then the types in three slices by file. Reason: the 1,080 lines of protocol types need Rust types for request payloads and results the core now reads as JSON maps; a slice per session keeps each swap checkable.
- D2 (2026-12-13, adviser): generated files go to `packages/core-protocol/src/generated/` and the hand-written files re-export them, after a type test proves each pair `Exact`. Reason: the package's import paths stay the same for the app, and a mismatch shows as a compile error before anything is removed.
- D3 (2026-12-13, adviser): `ts-rs` behind an optional `typescript` feature. Reason: the WebAssembly modules (D11) must not carry it; the generation runs as a test with the feature on.
- D4 (2026-12-13, adviser): every part on Opus. Reason: layout parity within a pixel and exact type shapes are subtle.
- D5 (2026-12-13, part 1): `tests/catalog_fixtures.rs` compares the core's `catalog.get` answer with the file as parsed JSON, and checks the text byte for byte on `type_catalog(dialect)` (the `Serialize` struct) written as `JSON.stringify(catalog, null, 1)`. Reason: the core's answers are `serde_json::Value` maps without `preserve_order`, so their keys come out sorted; the struct keeps the TypeScript field order, which the `ts-rs` parts build on.
- D6 (2026-12-13, part 2): the auto layout fixtures compare operations from `auto_layout_operations` (public in `tools`) on the parsed document, and the files are checked byte for byte on the TypeScript side only; the 200-table case is generated with the seeded generator in the TypeScript test (not `tests/e2e/canvas-diagrams.ts`, which imports Playwright). Reason: the Rust side's numbers are compared as numbers (positions within 1 pixel, CR-03.10), and a Vitest file cannot import the Playwright helpers.
- D7 (2026-12-13, part 2): the CR-03.3 harness test now also fails when any check is skipped, and its title says so. Reason: CR-03.3 asks for no skipped check, and the core now reports every capability the suite needs.
- D8 (2026-12-13, part 3): the check is `scripts/ci/generated-protocol-types.ts` (its test names CR-03.13): it runs the `export_bindings` tests with `TS_RS_EXPORT_DIR` set to `target/generated-protocol-types/` and compares that folder with the committed one file by file, so a changed, new or left over file fails; `--write` empties and rewrites the committed folder. Reason: `git diff --exit-code` misses new files and `ts-rs` never deletes a file whose type is gone; a CR-03.13 test in Rust would be feature-gated and so never in the nextest JUnit report the acceptance check reads.
- D9 (2026-12-13, part 3): each type test (`Exact` per pair) is committed before the swap and removed in the swap commit, since afterwards it compares a type with itself; the model's proof is commit 7341b24 (`packages/core-protocol/src/generated-model.test.ts`). Generated types keep their Rust names; `model.ts` renames on re-export only where the names differ (`ColumnDefault as Default`) and re-exports only the names it already had (types such as `Identity` or `TableLayout` stay unexported, so `export *` in `index.ts` never meets a clash). Reason: no duplicated declarations to keep in step, and the package's names stay as they were.

- D10 (2026-12-13, adviser): the types are six parts, not five: operations alone (part 4), then render, catalog, events and envelope (part 5), then requests with the ready pull request (part 6, issue #695). Reason: the 48 operation payloads have no Rust types yet (the core reads them as JSON, TypeScript builds them with `Partial` and `Omit` over `OperationMap`), which is a session's work; requests are the largest file.
- D11 (2026-12-13, part 5): the envelope's message types (`RequestMessage`, `ResponseMessage`, `EventMessage`, `CoreMessage`) stay written in `envelope.ts`, built from the generated `CoreFailure` (re-exported as `ProtocolError`) and `ErrorCode`. Reason: the core writes its messages as JSON (`protocol/envelope.rs`), the TypeScript ones carry generic defaults and a `Type extends string` constraint, and `ResponseMessage` is a union on the boolean `ok`, which serde cannot tag by; `errorCodes` stays a runtime list with `errorCodeListIsExact` against the generated union.
- D12 (2026-12-13, part 5): the core builds every event it sends from the generated payload types (`ChangedEvent`, `HistoryStatus`, `DirtyStatus`, `IssueList`, `ProgressEvent`, `LogEvent`), and `failure_message` writes `CoreFailure` with serde, so no separate Rust test reads the events back. Reason: each was a few lines (part file, Known fact 2), and the JSON is the same since `serde_json::Value` sorts keys either way (conformance unchanged).
- D13 (2026-12-13, part 6): the request types live in `src/protocol/request_types.rs`, one `<Request>Payload` and `<Request>Result` per request (`Deserialize` only: the handlers still read JSON maps and write JSON, fact 6), reusing generated types where the shape is the same: `SettingsChanges` for `new`'s `Partial<Settings>`, `Position` for `import.apply`, `SearchMatch`/`SearchMatchKind`/`SearchMatchRule` and `DialectChangeReport`/`ColumnWithoutExactMatch` (now `TS` and `Deserialize`). `Empty` is a struct with the container override `ts(type = "Record<string, never>")`, since `ts-rs` writes an empty struct as `Record<symbol, never>`. Reason: one file a reviewer reads against `requests.ts`; no second copy of a type that exists.
- D14 (2026-12-13, part 6): `tests/request_payloads.rs` drives the core directly (part 4's pattern): an example of every request in `REQUEST_TYPES`, each payload read into its type and each answer into its result type, plus the `search` and `export` payloads of the shared fixtures; the render types and `IndexEntry` gained `Deserialize` and `deny_unknown_fields` for it (`stub` reads with `serde(default)`), and `Bytes` reads the `$bytes` marker with serde. `catalog.get`'s answer is compared with `type_catalog(dialect)` as written, since `TypeCatalog` holds `&'static` data and cannot be read. `diff`, `dbml.get` and `dbml.edit` have their payloads read and their answers checked as `unsupported`. Reason: the conformance suite is TypeScript, so recording its messages would need harness changes; the examples cover every request and the fixtures are the payloads the suite shares.
## Handoff

- Done: part 6, so every part. `requests.ts` re-exports the generated `CoreKind`, `InputFormat`, `ExportFormat`, `ColumnWithoutExactMatch`, `DialectChangeReport`, `EnumDetail`, `ObjectDetail` and `TextChange`, and `RequestMap` names each request's generated payload and result (`HelloPayload`, `HelloResult`, ..., `Empty`; `catalog.get` answers `TypeCatalog`, `validate` an `IssueList`). Unexported generated names (D9): every `<Request>Payload`/`<Request>Result`, `Empty`, `SerializeFormat`, `ImportStats`, `ImportWarning`, `SkippedStatement`, `ImportConflictChoice`, `SearchMatch`, `SearchMatchKind`, `SearchMatchRule`. 200 generated files (59 new).
- Proof: commit f4208f3 (`packages/core-protocol/src/generated-requests.test.ts`, `IsSameShape` per payload, result, nested object and named type); 13 deliberate mismatches in generated files (an optional made required, a missing or renamed field, an extra optional field, `Record<symbol, never>`, a wrong tag or literal) each failed `tsc` before it was committed. Swap: d4badcc removes the test.
- Rust test (D14): `crates/dbtablesketch-core/tests/request_payloads.rs`, three tests under `// AC: CR-03.13` above `#[test]`; removing a field from a result type fails it with the field named (checked twice).
- Criteria the tests name for the fold: CR-03.3 (harness test, no check skipped, part 2), CR-03.10 (auto layout fixtures and the 200-table case, part 2), CR-03.13 (`scripts/ci/generated-protocol-types.ts` and its test, `operation_payloads.rs`, `request_payloads.rs`). Conformance before this task 114 of 116 natively, now 116 of 116 with none skipped.
- What stays written in `packages/core-protocol/src/` and why: `RequestMap` and `EventMap` (maps over the generated payloads; a map type is not a Rust type), the envelope's messages (D11), the derived names and runtime lists with their `Exact` checks (`requestTypes`, `eventTypes`, `errorCodes`), `palette.ts` (UI data, not protocol), `exact.ts`, `index.ts`.
- Docs: `docs/plans/09-core-interface.md` (Types paragraph) now says the Rust types are the source of truth since 2026-12-13 and lists what stays written in TypeScript; the `index.ts` comment says the same.
- Local: `bun run check`, `bun run test` (whole workspace), `cargo fmt --check`, clippy both ways, `cargo test --locked` (also `-p dbtablesketch-core --features typescript` and `--no-default-features --lib`), the wasm32 build without import, the generation check (200 files match), the conformance harness (1 pass, `passing-checks.txt` unchanged at 116); `cargo clean` ran.
- CI on ccb9fe4 (the part's code head): all 29 checks pass, `rust` on all three systems with the generation step, `performance` (PF-01.5 passed), every e2e shard, CodeQL and `acceptance`. The commit that records this runs CI again; the adviser reads its head.
- Left: the adviser's checks, merge and fold.
- Decisions: D1 to D14.
- Files: `crates/dbtablesketch-core/src/protocol/request_types.rs` (new), `protocol/bytes.rs`, `protocol/mod.rs`, `rendering/mod.rs`, `geometry.rs`, `search/mod.rs`, `dialect_conversion/change_dialect.rs`, `tests/request_payloads.rs` (new), `packages/core-protocol/src/generated/` (59 new files), `requests.ts`, `index.ts`, `docs/plans/09-core-interface.md`, this README.
- Pull request: #693, ready for review with its description.
- Open questions: none.
