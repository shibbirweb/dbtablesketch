# Part 2: the import boundary (D1)

## Goal

The `import` module is split so `core.wasm` keeps the import sessions (`import.parse`, `import.apply`, `import.discard`, `open` of an imported format) without the parsers, and `import.wasm` exports only the sliced parse: `core.wasm` starts an import job that waits for a parsed result handed in from outside, and `import.wasm` turns input bytes into that result in slices with progress. Natively nothing changes: the core still parses in process and the conformance suite passes all 116 checks.

## Read first

1. This plan's README (Rules, Decisions D1 to D6, Handoff: the entry points and the bytes shape).
2. `crates/dbtablesketch-core/src/import/mod.rs`, `parse_import.rs`, `import_requests.rs`, `open_imported.rs` (all of them), `src/jobs.rs` (`JobWork`, `JobStep`, `RunningJob`, `run_slice`), `src/session/mod.rs` and `src/session/requests.rs` (the `#[cfg(feature = "import")]` places: `imports`, `detect_open_format`), `src/protocol/capabilities.rs` (`import:<format>` from `IMPORTERS`), `src/core.rs` (`handle_message`, `has_pending_work`, `run_pending_work`).
3. `crates/dbtablesketch-wasm/src/lib.rs`, `src/bytes.rs`, `tests/wasm-core.test.ts`, `scripts/build-wasm.ts`.
4. The `rust` job in `.github/workflows/ci.yml` (the step "Core builds without the import feature (D11)").

## Known facts

1. Today the whole `import` module sits behind the `import` feature, so a core without it has no `import.parse`, `import.apply`, `import.discard` and no `open` of SQL, and `hello` lists no `import:` format. `core.wasm` must answer all of these, since the app's worker talks only to it (D1).
2. The parse is the only part that needs the parsers: `Importer::detects`, `Importer::start` and `ImportParse::advance`. Everything else (request checks, `text_of`, `check_import_size`, `ParsedImport` and its log types, `finish_import_parse` with conflicts, `import.apply` with `paste_operation`, `import.discard`, `open_parsed_import`, the import job's sorting of the log) has no parser dependency and can be always built. Detection (`JsonImporter::detects`, `looks_like_sql`) is cheap text checks; if `looks_like_sql` needs no `sqlparser`, keep detection always built too, so `core.wasm` can pick a format for `open` and `import.parse` without `format` and fail `parse_error` the same way; otherwise record why in a Decision.
3. The shape (D1): in a core without the `import` feature the import job's parse is a waiting parse: `start_import_parse` starts the job with a parse that does not read the input itself, emits its first `progress` event as now, and then waits. The host (the worker, part 3 and 5) sends the input to the import worker and hands the outcome back with new `Core` entry points, for example `deliver_import_progress(job_id, done, total)`, `deliver_import_result(job_id, parsed_json)` and `deliver_import_failure(job_id, failure_json)`, which the next `run_pending_work` turns into the same messages the native job gives (progress events, then the answer through the same completion). While a job only waits, `has_pending_work` is false (a new `JobStep::Waiting`, or a waiting flag), so the worker does not spin. `cancel` and a replaced diagram still fail the job `cancelled` (`stop_reason`), and a result that arrives for a cancelled or unknown job is dropped.
4. `ParsedImport` crosses the boundary as JSON: it needs `Deserialize` as well as `Serialize` (`format` is a `&'static str` today; map it back to the static name or make it a `String`), and a test proves a native parse of every SQL fixture and the JSON fixtures round-trips unchanged (`ParsedImport` equal after serialize and deserialize). The model types already read from JSON (the file format reader).
5. `import.wasm` exports a parser, not a core (replacing part 1's D5): for example `WasmImportParser` with `new(format_or_null, dialect_or_null, diagram_dialect_or_null, bytes)` (detection when no format), `advance()` running one slice of about 20 ms and returning `{ "working": { done, total } }`, `{ "finished": <ParsedImport> }` or `{ "failed": <CoreFailure> }` as JSON. It needs a slice clock: the `WorkSlice` the core uses takes the environment's time, so give the parser the same `Date.now` binding. Name and shape are yours; record them in D1's final form.
6. `hello`'s capabilities keep listing `import:dbtablesketch` and `import:sql` in `core.wasm` (the app can import through the import worker); take the format names from an always-built list, not from `IMPORTERS`.
7. Native behavior and the conformance suite stay exactly as they are: the native core keeps parsing in process with the built-in importers (`passing-checks.txt` lists all 116). The waiting parse exists only without the `import` feature (or behind a constructor the wasm crate uses), so the native harness never sees it.
8. Part 1's Handoff notes that bytes go into the core as a JSON list of byte values. In the WASM build the import input does not need to pass through `core.wasm` at all: the worker can send the request's `ArrayBuffer` straight to the import worker and give `core.wasm` only what it checks (size, format, dialect). If that keeps the core's request checks identical, prefer it and say so in Handoff; otherwise leave the bytes path as it is (part 8 measures CR-04.9).

## Code

Files: `crates/dbtablesketch-core/src/import/` (split, for example `import/sessions/` always built and `import/parsers/` behind the feature, or `#[cfg]` on the parser items only), `src/jobs.rs`, `src/core.rs`, `src/session/`, `src/protocol/capabilities.rs`, `crates/dbtablesketch-core/tests/` (round trip and waiting job tests), `crates/dbtablesketch-wasm/src/lib.rs` (and a new `src/import_parser.rs`), `crates/dbtablesketch-wasm/tests/wasm-core.test.ts`, `scripts/build-wasm.ts` if the export names change, this plan's README.

1. Make the non-parser import code always built (fact 2), `ParsedImport` deserializable (fact 4).
2. The waiting parse and the deliver entry points (fact 3); `WasmCore` exposes them (`deliverImportProgress`, `deliverImportResult`, `deliverImportFailure`, camelCase per D6).
3. `WasmImportParser` (fact 5) as the only export of the `import` build.
4. Tests: Rust unit tests for the waiting job (progress relayed, result answers `import.parse` with an `import_id` and the conflicts, `import.apply` then works, failure answers the request, cancel drops a late result, a replaced diagram cancels); the round trip of fact 4; `cargo test -p dbtablesketch-core --no-default-features --locked` covers the core without parsers. The Bun module test runs the whole path across both modules: `core.wasm` opens a diagram, `import.parse` waits, `import.wasm` parses the same bytes, the result is delivered, `import.apply` adds the tables; and `open` of SQL the same way.
5. Record D1's final interface (entry point names, message shapes) in the README's Decisions.

## Steps

1. `git pull` on `feat/rust-core-wasm`.
2. Follow the Code section; after each step `cargo test -p dbtablesketch-core --locked` and with `--no-default-features`.
3. Local checks as in the README rules: fmt, clippy, `cargo test --locked`, the harness's conformance run (all 116), `bun scripts/build-wasm.ts`, `bun test crates/dbtablesketch-wasm/tests/`, `bun run check`, then `cargo clean`. Note both modules' gzip sizes (`import` should shrink: it no longer carries the request code).
4. Commit (`feat:[#253] ...`, `test:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (29 check runs) and fix what this part broke.

## Done when

- When the core builds and passes its tests with and without the `import` feature, the conformance suite still passes all 116 checks natively, the Bun module test imports and opens SQL across `core.wasm` and `import.wasm`, D1 records the final interface, and every check on the head commit passes.

## Review before ending

- `passing-checks.txt` lost nothing; `dbtablesketch-core` still pure; `// AC:` markers (if any) above `#[test]`; `cargo clean` ran after the last cargo command; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (the interface, what moved where, both module sizes, whether the bytes skip `core.wasm` per fact 8).
