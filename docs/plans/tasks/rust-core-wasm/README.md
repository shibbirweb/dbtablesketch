# rust-core-wasm The app runs the Rust core as WebAssembly (#253, CR-04)

CR-04: the Rust core (CR-03, complete: 116 of 116 conformance checks natively) compiled to two WebAssembly modules, `core.wasm` (the document, every request, import jobs) and `import.wasm` (only the import parsers), loaded in the app's worker in place of the TypeScript core. It covers CR-04.1 to CR-04.12 in `docs/plans/acceptance/07-platform.md`: the two builds in CI with the pinned `wasm-bindgen` CLI, loading by relative URL with `instantiateStreaming` under the static base path, the conformance suite in a real Web Worker, equal results with the TypeScript core, `import.wasm` prefetched when idle and awaited by an import, recovery from a parser that overflows the stack or runs too long, the 1 MiB import within budget, size budgets, the memory panel's WASM memory, and the TypeScript core out of the app build.

Decisions D10 and D11 (`docs/plans/04-decisions.md`) and spike #307 (`docs/plans/archive/wasm-bundle-size/findings.md`, Build, Split, Recommendation) settle the build: `[profile.wasm-release]` (inherits `release`; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`), no `wasm-opt`, `wasm-bindgen = "=0.2.130"` with the CLI release binary checked by sha256, sizes as gzip level 9.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-wasm part N from docs/plans/tasks/rust-core-wasm/README.md.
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
| Worktree | `worktrees/rust-core-wasm` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-core-wasm` from `origin/develop` at `e6ff929`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#253] summary` | 2026-12-13 |
| Pull request | #713 (draft; part 8 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #253 (CR-04, the feature); part sub-issues #705 to #712 (label `part`) | 2026-12-13 |
| Criteria | CR-04.1 to CR-04.12 (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-wasm`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`) (a part that adds a CI job says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11). The parsers stay behind the `import` feature; `core.wasm` is built without it.
- The app keeps working on every commit: until part 7 switches the app to the WASM core, the TypeScript core stays the app's core and the WASM core runs in tests only.
- Never run Playwright locally; e2e, performance and the worker conformance run in CI.
- Rust tests name criteria with `// AC: <ID>` on the line above `#[test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line); TypeScript tests name them in their titles.
- Only part 7 changes what users see (the app on the WASM core): it adds the line under `## [Unreleased]` in `CHANGELOG.md`; earlier parts add none.
- Never read a file through a path with a glob or `..` outside the worktree.
- Rust: fmt, clippy, `cargo test --locked`, the harness, then `cargo clean`. WASM builds go to `target/`, cleaned the same way.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/rust-core-wasm/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: only grows.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-wasm-crate-and-builds.md` | opus | #705 | `crates/dbtablesketch-wasm` with the core's message entry points, `[profile.wasm-release]`, the wasm32 target in `rust-toolchain.toml`, both modules built in CI with the sha256-checked `wasm-bindgen` CLI (CR-04.1) |
| 2 | `part-02-import-boundary.md` | opus | #706 | The import boundary (D1): the `import` module split into parsers (feature `import`, `import.wasm`) and sessions and apply (always built, `core.wasm`), with `core.wasm` taking a parsed result from outside and `import.wasm` exporting the sliced parse; native behavior and conformance unchanged |
| 3 | `part-03-worker-loads-wasm.md` | opus | #707 | A WASM `CoreClient` in the worker: both modules by relative URL with `instantiateStreaming`, content-hashed, under the `/dbtablesketch/` base path (CR-04.2), behind a switch the tests use |
| 4 | `part-04-conformance-in-worker.md` | opus | #708 | The conformance suite against the WASM core in a real Web Worker in CI with no check skipped (CR-04.3), and the equal-results checks against the TypeScript core (CR-04.4) |
| 5 | `part-05-import-module-loading.md` | opus | #709 | The import worker running `import.wasm`: fetched at low priority once the editor is idle, only on import under Save-Data (CR-04.5), and an import that waits for it (CR-04.6) |
| 6 | `part-06-import-recovery.md` | opus | #710 | A stack overflow or trap in `import.wasm` reported as a failed statement with a fresh instance (CR-04.7), and the time limit that terminates and restarts the import worker (CR-04.8) |
| 7 | `part-07-app-on-wasm.md` | opus | #711 | The app on the WASM core, the TypeScript core out of the app build with a CI check (CR-04.12), the memory panel's WASM memory (CR-04.11) |
| 8 | `part-08-budgets-and-speed.md` | opus | #712 | The `wasm` size budgets in `performance-budgets.json` checked by `scripts/bundle-size.ts` (CR-04.10), the 1 MiB import on the WASM core within budget in Chrome (CR-04.9); the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 WASM crate and builds (CR-04.1)
- [x] Part 2 The import boundary
- [ ] Part 3 The worker loads the WASM core (CR-04.2)
- [ ] Part 4 Conformance in a Web Worker (CR-04.3, CR-04.4)
- [ ] Part 5 import.wasm loading (CR-04.5, CR-04.6)
- [ ] Part 6 Import recovery (CR-04.7, CR-04.8)
- [ ] Part 7 The app on WASM (CR-04.11, CR-04.12)
- [ ] Part 8 Budgets and speed (CR-04.9, CR-04.10)

## Decisions

- D1 (2026-12-13, adviser): `import.wasm` runs in its own import worker, not in the core's worker, and the core keeps the import sessions. Reason: CR-04.8 asks for a time limit on the import worker (D3, upstream sqlparser #3000), and a WebAssembly call that never returns can only be stopped by terminating its worker, which must not hold the document; a stack overflow or trap (CR-04.7) then costs only the import worker's instance. So the parse is asynchronous from `core.wasm`'s side: the core worker sends the input to the import worker, which runs the existing sliced parse (`start_import_parse`, 20 ms slices, `progress`, `cancel` between slices) on `import.wasm` and sends back progress and the parsed result; `core.wasm` keeps the import session for `import.apply` and `import.discard`. The Rust side splits the `import` module into the parsers (behind the `import` feature, in `import.wasm` and native) and the sessions and apply (always built, in `core.wasm`); natively the core still parses in process, so the harness and conformance do not change. Part 2 makes the split and records the final interface (message names and payloads) here.
  Final interface (part 2, 2026-12-13): (1) `core.wasm` answers `import.parse` and `open` of SQL with the first `progress` event and waits (`hasPendingWork()` false). (2) `WasmCore.takeImportParseRequests()` returns, once per job, a JSON array of `{ job_id, request_id, format, dialect, diagram_dialect }` (`format` always set: the core detects it as natively, so unknown text fails `parse_error` at once; `dialect` and `diagram_dialect` are names or null). (3) The import worker runs `new WasmImportParser(parseRequestJson, bytes)` with the request JSON as given and the bytes of the request `request_id` names, then `advance()` until it ends; each call reads about 20 ms (`WorkSlice` on `Date.now`) and returns JSON text `{ "working": { done, total } }`, `{ "finished": <ParsedImport> }` or `{ "failed": <CoreFailure> }`. (4) `core.wasm` takes each step with `deliverImportProgress(jobId, done, total)`, `deliverImportResult(jobId, parsedJson)` or `deliverImportFailure(jobId, failureJson)` (each returns false and drops the step when no job `jobId` waits); the next `runPendingWork()` calls send the progress events and the answer as a parse in process does (warnings and skipped sorted by line in the core, conflicts found against the diagram as it is then). A cancel or a replaced diagram fails the job `cancelled` on its next slice (`hasPendingWork()` turns true for it); the host learns the parse is no longer wanted from that response and stops the import worker's parse itself (parts 5 and 6). Natively (`Core`) the same entry points exist: `take_import_parse_requests`, `deliver_import_progress`, `deliver_import_result(job_id, Value)`, `deliver_import_failure(job_id, CoreFailure)`; with the `import` feature they find no waiting job.
- D2 (2026-12-13, adviser): the app switches to the WASM core only in part 7, after the worker conformance and equal-results checks pass (part 4). Reason: every commit keeps a working app.
- D3 (2026-12-13, adviser): every part on Opus. Reason: WASM loading, worker messaging, recovery and size budgets are subtle.
- D4 (2026-12-13, part 1): no lint change. `#[wasm_bindgen]` builds under the workspace's `forbid(unsafe_code)` (natively and for `wasm32-unknown-unknown`, clippy clean), so the wasm crate keeps `[lints] workspace = true` and fact 3's fallback was not needed.
- D5 (2026-12-13, part 1): `import.wasm` exports the same `WasmCore` as `core.wasm` (built with the `import` feature) instead of a separate `WasmImportParser`. Reason: `import.parse` needs an open document, so a one-call parser would have to open one itself; the full `WasmCore` already proves the build carries the parsers (`new`, then `import.parse` run to the end) with no extra Rust for part 2 to delete. Part 2 replaces the export with the sliced parse (D1).
- D6 (2026-12-13, part 1): the JavaScript names of the entry points are camelCase (`handleMessage`, `hasPendingWork`, `runPendingWork`, `memoryBytes`, `messagesJson`, `byteLengths`) through `js_name`, so the worker's TypeScript reads as the rest of the app; the Rust names stay snake case.

- D7 (2026-12-13, part 2): the boundary is a `#[cfg(feature = "import")]` on `Importer::start`, the JSON and SQL parses (`json_importer.rs` `JsonParse`, the new `import/sql/sql_parse.rs`) and the sqlparser modules, not a folder split. `IMPORTERS` stays always built with each importer's `format`, `is_reported` and `detects` (detection, `looks_like_sql` in `dialect_detection.rs`, needs no sqlparser), so it is the always-built list fact 6 asks for. Reason: the smallest change that keeps one registry.
- D8 (2026-12-13, part 2): in `core.wasm` every format waits for `import.wasm`, our JSON format too, though its parse needs no sqlparser. Reason: one path for the host and the time limit (CR-04.8) on every parse.
- D9 (2026-12-13, part 2): the job's waiting is a `JobWork` hook, not a `JobStep::Waiting`: `take_outside_request`, `is_waiting_outside` and `receive_outside_step` (default no-ops) with `OutsideStep { Working, Finished(Value), Failed(CoreFailure) }` in `jobs.rs`, and `RunningJob::is_runnable` (not waiting, or stopped). Steps queue in `import/outside_parse.rs` and each slice takes one, so progress then result gives the same events as natively. Reason: a waiting job never runs a slice, so `run_pending_work` picks the oldest runnable job instead of the first.
- D10 (2026-12-13, part 2): `tests/request_payloads.rs` needs the `import` feature now (`#![cfg(feature = "import")]`): without it its import requests wait for a parse it cannot run. The no-feature build is covered by the 10 tests in `import/outside_parse_tests.rs` (`cargo test -p dbtablesketch-core --no-default-features --lib`, in CI) and CI now also runs clippy on the core without the feature and on `dbtablesketch-wasm --features import`.

## Handoff

- Done: part 2. The import boundary (D1 final interface, D7 to D10). `dbtablesketch-core`: the `import` module is always built; only the parses sit behind the feature (`Importer::start`, `ImportParse`, `ImportInput`, `json_importer.rs` `JsonParse`, `import/sql/sql_parse.rs` and the sqlparser modules). New `import/outside_parse.rs` (the waiting parse) and `import/outside_parse_tests.rs` (10 tests, no-feature build), `jobs.rs` outside steps, `Core::take_import_parse_requests` and `deliver_import_progress`/`_result`/`_failure`, `ParsedImport` with `Deserialize` and `format: String`, `CoreFailure` and `ErrorCode` with `Deserialize` (generated `CoreFailure.ts` changed only in its doc comment), `hello` lists `import.parse`, `import.apply`, `import.discard`, `import:dbtablesketch`, `import:sql` and `open:sql` in both builds. `tests/parsed_import_round_trip.rs`: all 13 SQL fixtures and the valid file format fixtures read back from JSON unchanged. Native behavior unchanged: `cargo test --locked` and the conformance suite pass, `passing-checks.txt` still 116.
- WASM: `core.wasm` exports `WasmCore` with the new `takeImportParseRequests`, `deliverImportProgress`, `deliverImportResult`, `deliverImportFailure`; `import.wasm` exports only `WasmImportParser` (`src/import_parser.rs`; part 1's D5 is replaced). The Bun module test (`tests/wasm-core.test.ts`, 8 tests) runs `import.parse` then `import.apply`, `open` of SQL, and a refused parse across both modules. `scripts/build-wasm.ts` needed only its comment changed.
- Bytes (fact 8): the bytes still enter `core.wasm` with the request, so its checks stay identical (bytes present, size first, dialect), but the parse request carries none: the worker hands its own copy of the request's `ArrayBuffer` to `import.wasm`, and `core.wasm` drops its copy once it has detected the format. Part 3 keeps each `import.parse` and `open` request's buffer until `takeImportParseRequests()` has been read after its `handleMessage`. The JSON list of byte values inside the core is still there for part 8 to measure.
- Sizes (gzip level 9, local build 2026-12-13): `core` 297,285 bytes (978,056 raw; was 270,605: it now has the import requests, sessions, detection and `ParsedImport` reading), `import` 668,866 bytes (2,131,880 raw; was 830,202), total 966,151 (was 1,100,807).
- CI: the step "Core builds without the import feature (D11)" also runs `cargo clippy -p dbtablesketch-core --all-targets --no-default-features` and `cargo clippy -p dbtablesketch-wasm --all-targets --features import`. No new job, so `sync-required-checks.ts` is not needed.
- Left: parts 3 to 8.
- Decisions: D1's final interface, D7 to D10 (part 2).
- Files: `crates/dbtablesketch-core/` (`Cargo.toml`, `src/core.rs`, `src/jobs.rs`, `src/lib.rs`, `src/import/mod.rs`, `json_importer.rs`, `parse_import.rs`, `outside_parse.rs`, `outside_parse_tests.rs`, `sql/mod.rs`, `sql/sql_parse.rs`, `sql/tests.rs`, `src/protocol/capabilities.rs`, `src/protocol/errors.rs`, `src/session/mod.rs`, `src/session/requests.rs`, `tests/request_payloads.rs`, `tests/parsed_import_round_trip.rs`), `crates/dbtablesketch-wasm/` (`Cargo.toml`, `README.md`, `src/lib.rs`, `src/import_parser.rs`, `tests/wasm-core.test.ts`), `packages/core-protocol/src/generated/CoreFailure.ts`, `scripts/build-wasm.ts`, `.github/workflows/ci.yml`, this README.
- Pull request: #713 (draft).
- Open questions: none.
