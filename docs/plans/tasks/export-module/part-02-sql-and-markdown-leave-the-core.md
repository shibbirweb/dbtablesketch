# Part 2: SQL and Markdown leave the core

## Goal

SQL and Markdown for AI are written by `export.wasm` too, and `core.wasm` has room again.

## Read first

1. This plan's README and part 1's Handoff.
2. `export` in `docs/plans/09-core-interface.md`.
3. The files the Code section names.

## Known facts

- `export/export_requests.rs` checks the request and either writes the file with `exporter_for` or starts the outside job (`outside_export.rs`), which already gives the host the request and the open document, and handles `progress`, `cancel` and failures. A framework export goes this way today, so SQL and Markdown need no new protocol.
- `EXPORTERS` (SQL, our file, DBML, Markdown) is in every build, `FRAMEWORK_EXPORTERS` behind `framework-exports`; `export_formats()` chains `FRAMEWORK_EXPORT_FORMATS`. The order of the formats is the TypeScript core's and `hello` lists it: `sql`, `json`, `dbml`, `markdown_ai`, `laravel`, `laravel_blueprint` (read the exact names). It stays.
- `WasmExportWriter` (`crates/dbtablesketch-wasm/src/export_writer.rs`) looks only in `FRAMEWORK_EXPORTERS`.
- Outside `export/`, only `operations/enum_casts.rs` uses the exporters: `PostgreSqlDialect` through `SqlDialect`, to write an enum's name in a cast. A trait object or the whole dialect there would keep the SQL writer in `core.wasm`. DBML and the clipboard use `crate::dbml::write_dbml`, not `export/sql`.
- `markdown_ai_exporter.rs` uses `sql::referential_action_words`; `refused_by_database.rs`, `primary_key.rs`, `table_order.rs` and `zip_file.rs` serve the SQL and framework exporters.
- The native core, the server and the conformance harness have the default features and write every format themselves. The conformance checks also run in the WebAssembly worker, where a check exports SQL from a read-only document of a newer version: `read_written_document` reads such a document as it is.
- The export dialog has no text preview: `editor-export-source.ts` asks for one file when Download is pressed, and the button is disabled while it is written. Nothing overtakes an export there.
- CI builds, lints and tests the core with `--no-default-features` (`ci.yml`, "Core builds without the import feature"), so tests of moved exporters need the feature's `cfg`.

## Code

Files: `crates/dbtablesketch-core/` (`Cargo.toml`, `src/export/mod.rs`, `export_requests.rs`, `outside_export.rs` and its tests, `src/operations/enum_casts.rs`, tests with a `cfg`), `crates/dbtablesketch-wasm/` (`Cargo.toml`, `export_writer.rs`, `tests/`), `scripts/ci/wasm-build.test.ts`, `performance-budgets.json`, comments that say "framework exports" where it is now more (`apps/web/src/lib/core/`), `core-wasm-export-loading.spec.ts`.

1. **The feature**: rename `framework-exports` to `file-exports`, one feature for SQL, Markdown for AI, Laravel and Blueprint. Two lists: `CORE_EXPORTERS` (our file, DBML), always built, and `FILE_EXPORTERS` behind the feature, with their format names in a constant every build has. `export_formats()` keeps today's order whatever the build, and a test in both builds checks it against the names written out.
2. **The request**: the core checks the format, the options and the scope with the same words as before, then starts the outside job. What an exporter itself refuses (a dialect without SQL, wrong options) is now said by `export.wasm`: the same code, message and details, by a test that compares both builds over every refusal in `export/tests.rs`.
3. **What stays**: move the quoting of a PostgreSQL name out of `PostgreSqlDialect` into a small function both use, so that `enum_casts.rs` no longer reaches `export/sql`. Then look at what else of `export/` is still in `core.wasm` (build it with names, or compare sizes step by step) and write in Handoff what each step freed.
4. **`export.wasm`**: `WasmExportWriter` looks in `FILE_EXPORTERS`. No `sqlparser` and no import code in it.
5. **Budget** (D3): `exportGzipBytes` from CI's module of this commit and 5% on top; the comment in `performance-budgets.json` says so. No other budget changes.
6. **Tests**: every file of `fixtures/export/` and `fixtures/export-files/` through the built modules, byte for byte with the native core; a read-only document of a newer version; an empty scope; an unknown id; an edit made while an export waits is not in the file; `cancel` while the module loads; SQL and Markdown downloaded offline after the idle fetch, and under Save-Data (`core-wasm-export-loading.spec.ts` has the steps for Blueprint).
7. **The size**: `core.wasm` at least 20,000 bytes under its 400,000, or Handoff says why not and what is left to move.

## Steps

1. `git pull` on `feat/export-module`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every export fixture passes through the built modules.
- `core.wasm` has room, and the number is in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no fixture changed.
- Tick this part in README Status and rewrite README Handoff.
