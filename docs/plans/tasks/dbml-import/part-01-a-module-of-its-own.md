# Part 1: A module of its own

## Goal

`dbml.wasm` is built, has its budget, is fetched when a DBML text is read, and gives the text's tables.

## Read first

1. This plan's README.
2. The Handoff of `docs/plans/archive/dbml-parser/README.md`.
3. The files the Code section names.

## Known facts

- `scripts/build-wasm.ts` lists the modules with their crate features (`core` none, `import` with `import`); each gets its folder in `apps/web/src/lib/core/wasm-modules/`. `crates/dbtablesketch-wasm` exports `WasmImportParser` and `WasmExportWriter` behind `import`, and `WasmCore` without it.
- A parse goes from `core.wasm` as a request with its `format` (`import/outside_parse.rs`) to the import worker (`import-module-host.ts`, `import-worker.ts`), which calls `WasmImportParser.advance` until it ends. The page compiles `import.wasm` once at idle and posts it to the worker, or when the worker asks (`import-module-loading.ts`); a crash or a parse over its time makes the page start a new worker (`import-worker-restarts.ts`).
- The chain is `parse`, `map_to_schema(&parsed, dialect)`, `diagnose`, from `dbtablesketch_core::dbml`. An `Importer` has its name and `detects` in every build and `start` only behind a feature; a new format is an entry of `IMPORTERS`.
- `scripts/bundle-size.ts` measures `core_bg` and `import_bg` and adds them; `performance-budgets.json` has the numbers. `vite.config.ts` names both glue files; the offline prefetch is `app-prefetch.ts`; the server embeds the built app.
- `ci.yml` lints and builds the wasm crate for each set of features, and passes `wasm-modules/` to the other jobs as one artifact.

## Code

Files: `crates/dbtablesketch-core/Cargo.toml` and `src/import/` (new `dbml_importer.rs`), `crates/dbtablesketch-wasm/` (features, `lib.rs`), `scripts/build-wasm.ts`, `scripts/bundle-size.ts`, `performance-budgets.json` and their tests; `apps/web/vite.config.ts`, `apps/web/src/lib/core/` `import-worker.ts`, `import-module-loading.ts`, `import-module-host.ts`, `start-core-worker.ts`; `.github/workflows/ci.yml` and `release.yml` where they name the modules; `docs/plans/04-decisions.md` (D11, D15) and `09-core-interface.md`; this README.

1. **Measure first:** a feature `dbml-import` on both crates, which gives `WasmImportParser` with the DBML importer alone; build it, write its size gzip in Handoff. Above 250,000 bytes stop and end the part as blocked with what is in it (`twiggy` or the name section): the adviser decides.
2. **The importer:** format `dbml`, `start` behind `dbml-import`, which is on in the core's default features (the native core reads it in process). This part maps the text and gives the schema's tables with the start layout the SQL builder gives; the rest is part 2. Which formats a module has is asked of the importers, not listed twice.
3. **Detection** (IM-02.1), in every build, asked after our JSON and Rails and before SQL: outside comments and strings a line starts with `Table`, `Ref`, `Enum`, `TableGroup` or `Project`, a name and its `{` or `:`. Every DBML fixture is DBML and none of the SQL, Rails and JSON fixtures is. A few lines, no lexer.
4. **The build:** `dbml` as a third entry of `wasmModules`; the budgets get `dbmlGzipBytes` by D3, and "both" stays what it is, the two that load with the editor.
5. **The worker:** it picks the module by the request's format and instantiates `dbml.wasm` beside `import.wasm` the first time; the page fetches it only when the worker asks for it, keeps it compiled, and gives it to a new worker after a restart. The time limit and the crash rules hold for it as they are; DBML has no statements to skip, so a crash ends the parse with `internal`.
6. **Tests:** the module built from `bun test crates/dbtablesketch-wasm/tests/`; the worker with both modules; that no DBML text means no fetch of `dbml.wasm` (in `core-wasm-loading.spec.ts`, CI only); the size script; the capability `import:dbml` where the lists of capabilities are tested; the conformance suite with one small DBML text, `unsupported` in the TypeScript core.

## Steps

1. `git pull` on `feat/dbml-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `dbml.wasm` is under its new budget and the other budgets are unchanged.
- The first load and the idle prefetch fetch no byte more than before, but for the page's own code.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL, Rails and JSON import as before.
- Tick this part in README Status and rewrite README Handoff.
