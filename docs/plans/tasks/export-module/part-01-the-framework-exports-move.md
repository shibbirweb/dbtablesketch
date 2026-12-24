# Part 1: The framework exports move

## Goal

The Laravel and Blueprint exports are written by `export.wasm`, and `import.wasm` only imports.

## Read first

1. This plan's README.
2. D11 in `docs/plans/04-decisions.md` (`grep -n 'import.wasm'`) and the Decisions of `docs/plans/archive/dbml-import/README.md` and `docs/plans/archive/laravel-migrations/README.md` that name modules.
3. The files the Code section names.

## Known facts

- The crate feature `framework-exports` builds the exporters and `WasmExportWriter` (`export_writer.rs`); today the feature `import` of `dbtablesketch-wasm` turns it on. In a core without it `outside_export.rs` hands the request and the open document to the host and waits for the file.
- `import-worker.ts` and `import-module-host.ts` run parses and exports in the import worker; `import-module-loading.ts` loads `import.wasm` at idle and `dbml.wasm` when asked for. The DBML import's part 1 (#942) is the pattern for a new module: every place that names one.
- Measured on CI's modules on 2026-12-24: the file format's schema is compiled in as published, with its indentation and descriptions (23,203 bytes); without them `core.wasm` is about 1,380 bytes smaller and `import.wasm` about 1,860. The full build paths of the crates in panic messages cost about 200 to 320 more (`--remap-path-prefix`). `wasm-opt --duplicate-function-elimination` alone saves 475 in `core.wasm`, the full `-Oz` makes it larger: not worth a new tool.

## Code

Files: `crates/dbtablesketch-core/Cargo.toml`, `crates/dbtablesketch-wasm/` (`Cargo.toml`, `lib.rs`, tests), `scripts/build-wasm.ts`, `scripts/bundle-size.ts`, `performance-budgets.json`, `apps/web/src/lib/core/` (the files above, `start-core-worker.ts`, `core-worker` tests), `vite.config.ts`, `app-prefetch.ts`, the workflows and the Dockerfile where they name a module.

1. **The module**: `export.wasm` from `dbtablesketch-wasm` with the feature `export`, exporting only `WasmExportWriter`; `import` no longer has it. It has no parser and no `sqlparser`.
2. **Loading** (D4): the import worker runs it; its fetch at idle comes after `import.wasm`'s, and one failed load is tried again by the next export. A parse and an export do not wait for each other's module.
3. **The small savings**, in every module: the schema's text without indentation and descriptions, made when the crate is built (no second file to keep, and a test that it means the same as the published one); the build paths shortened for the WebAssembly builds only.
4. **Budgets** (D3): `exportGzipBytes` from CI's size, in the bundle check, its tests and the comment that explains the file.
5. **Tests**: the built modules' tests for each module's exports; loading, failure and restart as for `dbml.wasm`; `core-wasm-*.spec.ts` for what is fetched when; Laravel and Blueprint through the new module, byte for byte; offline.

## Steps

1. `git pull` on `feat/export-module`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `import.wasm` exports no writer, and Laravel and Blueprint come out of `export.wasm` the same byte for byte.
- The sizes of the four modules are in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no approved budget changed.
- Tick this part in README Status and rewrite README Handoff.
