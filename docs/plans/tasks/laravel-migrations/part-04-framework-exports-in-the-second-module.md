# Part 4: Framework exports in the second module

## Goal

`core.wasm` is under its budget again: the browser writes the framework exports (Laravel now, Blueprint and AdonisJS later) in `import.wasm`, the module that loads after the page, with the same answers.

## Read first

1. This plan's README and part 3's Handoff.
2. `docs/plans/04-decisions.md`, D11 (`grep -n "import.wasm"`).
3. The files the Code section names.

## Known facts

- `core.wasm` is 381,607 bytes gzip with the exporter, its budget 360,000; `import.wasm` 676,646 of 750,000 and both 1,058,602 of 1,100,000 (built locally, 2026-12-23). The exporter with part 2's columns is about 37,700.
- Imports go this way already: a core built without the `import` feature gives the host a request (`import/outside_parse.rs`, `Core::take_import_parse_requests`, `jobs.rs`), `wasm-core.ts` hands it to an `ImportParserHost` (`import-parser-host.ts`), the import worker runs `WasmImportParser` in `import.wasm` (`import-worker.ts`, `crates/dbtablesketch-wasm/src/import_parser.rs`), and the answer comes back to the job. The worker waits for the module when it is not there yet, and is replaced when it fails hard.
- The SQL writer stays in `core.wasm` (the SQL export); the Laravel exporter needs it too, so `import.wasm` gets a copy.
- An export is asked for once and answered with bytes; it needs no slices.

## Code

Files: `crates/dbtablesketch-core/` (`Cargo.toml`, `src/export/mod.rs`, `export_requests.rs`, new `outside_export.rs`, `src/core.rs`, `jobs.rs` as needed), `crates/dbtablesketch-wasm/` (`Cargo.toml`, `src/lib.rs`, new `export_writer.rs`, `README.md`, its tests), `apps/web/src/lib/core/` (`wasm-core.ts`, `import-parser-host.ts`, `import-worker.ts` and their tests); `scripts/build-wasm.ts` when it names features; `docs/plans/04-decisions.md` (D11), `09-core-interface.md`; this README.

1. **A feature** `framework-exports` in the core crate, on by default as `import` is, off in `core.wasm`, on in `import.wasm`. The `laravel` module and its entry in `EXPORTERS` stand behind it. Check that nothing else in `core.wasm` still pulls it in.
2. **Without the feature** the core still lists `export:laravel` in `hello` and takes the request: the scope is checked first, as today, then a job waits for the host. The host gets `{ job_id, format, scope, options, exported_at }` and the open document as the file's JSON bytes, in one go. A cancelled job drops the answer. The answer of `export` and every failure are the same as in process: `not_found` for a wrong scope, `invalid_request` for options.
3. **`WasmExportWriter`** in `import.wasm`: `write(requestJson, documentBytes)` reads the document, cuts the scope and calls the exporter through the same function `export_request` uses, and returns the file name, media type and bytes, or the failure as JSON.
4. **The host.** The import worker takes a second kind of message for it. Parses and exports run in the order they come, an export never ends a parse that is running. A module that cannot be loaded, or one that fails hard, answers with the same kind of failure as an import does, with words that fit an export.
   Rename what is now wrong by its name only where both kinds use it (for example `ImportParserHost`), in a commit of its own; the file `import.wasm` keeps its name.
5. **Sizes:** build both modules and write them in Handoff. No budget changes. If `import.wasm` passes its own, say so and stop there.
6. **Tests:**
   - The core without the features (the harness or `cargo test --no-default-features`, as imports are tested): the request for the host, the answer handed back, a cancel, a failure, a second export while one waits.
   - `wasm-core.test.ts` and the module's own tests: `laravel` through both modules gives the golden files' zip byte for byte; an unknown scope; an export while a parse runs; the module missing.
   - `core-equal-results.test.ts` (or its like) takes the format in.
   - The size check (`bun scripts/bundle-size.ts` on a build) passes.
7. **Docs:** D11 in `04-decisions.md`: `import.wasm` holds the parsers and the framework exports, since both are used after the first moments and only now and then; `09-core-interface.md`: how such an export travels.
8. No CHANGELOG line.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every check on the head commit passes, the size budgets unchanged, and `core.wasm` is back near the 343,929 bytes it had before the exporter.
- An export through both modules gives the bytes of the golden files.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
