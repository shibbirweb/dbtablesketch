# Part 1: Envelope, session requests and harness

## Goal

The Rust core answers protocol messages: the envelope rules, `hello` with the capabilities it really has, and the session requests `new`, `open` (our own format), `close`, `serialize`, `stats`, `diagram.summary` and `cancel` with their events. A harness binary in its own crate speaks the protocol over standard input and output, a TypeScript transport drives it, and a Bun test runs the whole conformance suite against it in the Ubuntu `rust` CI job: no check fails, and every check named in `crates/dbtablesketch-core-harness/passing-checks.txt` passes.

## Read first

- `README.md` (rules, D1 to D3) and the Handoff.
- `docs/plans/09-core-interface.md` lines 1 to 123 (rules, pieces, the message envelope, error codes, session requests, capabilities, session details: revision, history and dirty events, read-only documents, `no_document`, `parse_error` and `unsupported` on `open`, `meta.updated_at`) and `## Events (core to UI)` (grep it, about 15 lines).
- `packages/core-protocol/src/envelope.ts` (47 lines), and in `requests.ts` and `events.ts` the types of the session requests and the events they send (grep `hello`, `new`, `open`, `close`, `serialize`, `stats`, `diagram.summary`, `cancel`, `history`, `dirty`).
- `packages/core-protocol/conformance/harness.ts` (`runConformance`, how capabilities decide what is skipped), `conformance-session.ts` lines 1 to 80, `transport.ts` (the `Transport` interface and `inProcessTransport`), `checks/envelope-checks.ts` and `checks/session-checks.ts` (what this part must pass), and `checks/index.ts`.
- `apps/web/src/lib/core/ts-core/requests/session-requests.ts` (197 lines), `requests/index.ts` and `request-handler.ts` (how the TypeScript core dispatches), `core-state.ts` lines 1 to 80 (revision, saved revision, the events it posts).
- `crates/dbtablesketch-core/src/lib.rs`, `src/file_format/mod.rs` and `src/file_format/read.rs` (only the public API: `read_document`, `ReadDocument`, `write_document`).
- `.github/workflows/ci.yml` lines 47 to 100 (the `rust` job; Bun is set up in it since #663) and `scripts/ci/changes.ts` (`rustPatterns`).

## Known facts

- (2026-12-12, adviser) Checks need capabilities: a check is skipped unless `hello` lists everything in its `requires` (for example `["open", "open:dbtablesketch", "stats"]`). So the Rust core lists exactly what it implements; this part's list is the session requests and `open:dbtablesketch`, `serialize:dbtablesketch`. `new`, `open` of a file and `serialize` alone are enough for several session checks.
- (2026-12-12, adviser) Bytes: the protocol sends `bytes` (and `base`, `other`) as `ArrayBuffer`s. JSON on a pipe cannot hold them, so the transport turns every `ArrayBuffer` or `Uint8Array` in a message into `{ "$bytes": "<base64>" }` on the way out and back into an `ArrayBuffer` on the way in. The core's message types read and write that shape through one `Bytes` type (decide whether base64 decoding lives in the core, with a small dependency such as `base64`, or in the harness by rewriting the JSON value before the core sees it; recommended: in the harness, so the core's types hold `Vec<u8>` and the WASM build in CR-04 can hand bytes over without base64). Record it.
- (2026-12-12, adviser) The core's entry point: a `Core` value with `handle_message(&mut self, request_json: &str) -> Vec<String>` (or typed in and out with a thin JSON layer), returning the response and any events in the order they happen, as the TypeScript core posts them. `meta.updated_at` needs the time: the core cannot read a clock (no I/O); the caller passes the current time in (for example a `now` argument or a clock trait the harness implements), so tests can fix it. Record it.
- (2026-12-12, adviser) `stats.wasm_memory_bytes`: natively there is no WASM memory; answer 0 (or the field's documented native meaning if `09-core-interface.md` gives one) and say so; CR-04.11 makes it real.
- (2026-12-12, adviser) The `rust` job runs only when Rust changes (`changes.ts`); since it now runs the conformance suite, it must also run when `packages/core-protocol/` changes. Add the pattern and its test case.
- (2026-12-12, adviser) `cancel` with no running job: follow what the TypeScript core answers.

## Code

Files: `crates/dbtablesketch-core/src/protocol/` (`mod.rs`, `envelope.rs`, `errors.rs`, `capabilities.rs`), `src/session/` (`mod.rs`, `requests.rs`, `events.rs`), `src/core.rs` (the `Core` type and dispatch), `crates/dbtablesketch-core-harness/` (`Cargo.toml`, `src/main.rs`, `passing-checks.txt`, `README.md` saying how to run it), `crates/dbtablesketch-core-harness/tests/native-rust-core.test.ts` (or under `packages/core-protocol/conformance/` if imports are simpler there; say which), a `processTransport(command)` in TypeScript next to that test, `.github/workflows/ci.yml` (steps in the Ubuntu `rust` job only), `scripts/ci/changes.ts` and its test, this plan's README.

1. Envelope (`09-core-interface.md`, Message envelope): `v` must be the protocol version, `id` echoed, `revision` on every response, errors `{ code, message, details }` with the ten codes; an unknown request type is `invalid_request`, a known request the core does not support yet is `unsupported`; a request needing a document fails `no_document` without one.
2. Session requests and their events, following `session-requests.ts` and the session details in `09-core-interface.md`. `open` reads our format with `file_format::read_document` (read-only documents refuse `apply`, `undo`, `redo`, `import.apply`, `serialize` with `unsupported`); SQL is not yet supported (no `open:sql` capability). `serialize` writes with `write_document`, marks saved unless `mark_saved: false`, and refuses read-only documents.
3. Harness: `crates/dbtablesketch-core-harness` (publish false, workspace lints), `main` reads one JSON message per line from standard input, converts `$bytes` to bytes, calls the core with the current time, writes each outgoing message as one line to standard output, flushing after each. It must not depend on anything but the core and `serde_json` (plus `base64` if needed).
4. TypeScript side: `processTransport(command: string[])` implementing `Transport` with `Bun.spawn`, line-buffered reading of standard output, the `$bytes` conversion both ways, `close()` ending the process. The test, named `test("CR-03.3 the native Rust core passes every conformance check it reports capabilities for", ...)`: runs `runConformance(() => processTransport([harnessBinary]))`, expects no failed check, expects every name in `passing-checks.txt` among the passed ones, and fails with the list of passed checks missing from the file (so a part adds them). The harness binary path comes from an environment variable set in CI and when run locally (document both in the harness README).
5. CI, in the Ubuntu `rust` job after the existing tests: `cargo build -p dbtablesketch-core-harness --locked`, then the Bun test with the binary's path. Then `changes.ts`: `packages/core-protocol/` also starts the Rust area.
6. Write `passing-checks.txt` with every check that passes now (sorted), and say the count in Handoff.
7. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, build the harness and run the Bun test, `bun test scripts/ci`, `bun run check`, then `cargo clean`.

## Steps

1. `git pull` on `feat/rust-core-editing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...` for the core, `test:[#252] ...` for the harness and test, `ci:[#252] ...` for the workflow) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CR-03.3 harness test runs in the Ubuntu `rust` job with no failed check and every check in `passing-checks.txt` passing, the envelope and session checks the Rust core has capabilities for pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, `.github/workflows/ci.yml`, `scripts/ci/` and this plan folder (and `packages/core-protocol/conformance/` only if the transport lives there).
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the core's entry point, how operations will plug in, the count of passing checks).
