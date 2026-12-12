# Part 1: Export request, scope and JSON export

## Goal

The Rust core answers `export` as the TypeScript core does: the scope cut with the same `build_clipboard` copying will use, the exporter registry with `export:<format>` capabilities, file names from `diagram_file_name`, and JSON export written with the file writer; a shared fixture proves the JSON bytes.

## Read first

1. This plan's README (Rules, Decisions).
2. `apps/web/src/lib/core/ts-core/export/` (`exporter.ts`, `export-scope.ts`, `export-file-name.ts`, `json-exporter.ts`, `index.ts`) and `requests/export-requests.ts`.
3. `apps/web/src/lib/core/ts-core/clipboard.ts` (`buildClipboard`).
4. `packages/file-format/src/file-name.ts` (`diagramFileName`) and `packages/file-format/src/format.ts` (`fileExtension`, `fileMimeType`).
5. `crates/dbtablesketch-core/src/clipboard.rs` (`ClipboardPayload`, `ClipboardSchema`, `ClipboardLayout`), `src/document_lookup.rs` (`collect_object_ids`), `src/file_format/write.rs` (`write_document`) and `src/file_format/mod.rs` (`CURRENT_FORMAT_VERSION`).
6. `crates/dbtablesketch-core/src/protocol/capabilities.rs` (`open_formats`, `import_formats`: the pattern for `export_formats`) and how a request registry is chained in `src/core.rs` (the `IMPORT_REQUESTS` pattern).
7. The conformance checks in `packages/core-protocol/conformance/checks/import-export-checks.ts` from "export json writes the document ..." to the end, and `fixtures/search/README.md` (the shared fixture pattern).

## Known facts

1. `export` (TypeScript): `requireDocument`; no exporter for the format is `unsupported`, `This core cannot export <format> yet`, details `{ format }`; options other than an object (missing means `{}`) is `invalid_request`, `export options must be an object`; the scope is cut (`"all"` is the document as it is; otherwise `{ ids }` through `buildClipboard(document, ids, "export")`, and anything else is `invalid_request`, `export needs a scope: "all" or { ids }`); the answer is `{ filename, mime, bytes }` with the text as UTF-8 bytes. Read-only diagrams export too (CR-06.3); only JSON refuses a newer `format_version`.
2. `buildClipboard` errors: no ids (or not an array) is `invalid_request`, `<requestType> needs at least one id`; an unknown id is `not_found`, `Object <id> does not exist`, details `{ id }`. A copied group brings its tables and notes; relationships come only when both tables are in; enums the tables use and the schemas of tables and enums come along; layout entries of the kept objects (relationship layouts of the kept relationships).
3. The scoped document keeps every other field of the diagram (`{ ...document, schema: cut.schema, layout: cut.layout }`).
4. JSON export: `format_version` other than the current one is `unsupported` with the exact TypeScript message; otherwise `filename` is `diagramFileName(name)`, `mime` the file's media type, `text` the file writer's bytes (`write_document` already gives them).
5. `exportFileName(name, extension)` replaces `.dbts.json` at the end of `diagramFileName(name)`; parts 2 and 3 use it for `.dbml` and `.sql`.
6. The check "export json writes the document ...; sql writes DDL" needs `export:sql` too, so it passes in part 3. "export of some tables leaves out relationships ..." needs only `export` and `export:json`, so it should pass now.
7. The Rust `ClipboardLayout` and `Layout` maps are `BTreeMap`s (sorted by id); TypeScript keeps the document's order. The file writer already matches TypeScript; check the scoped JSON export against the fixture to see whether order matters there, and say in Handoff what part 2's `clipboard.copy` `json` text must do about it.

## Code

Files: `crates/dbtablesketch-core/src/clipboard.rs` (add `build_clipboard`), new `src/export/` (`mod.rs` with the `Exporter` trait, `ExportInput`, `ExportOutput`, `EXPORTERS`, `exporter_for`; `export_scope.rs`; `export_file_name.rs`; `json_exporter.rs`; `export_requests.rs` with `EXPORT_REQUESTS`; `tests.rs`), `src/file_format/` (add `diagram_file_name`, `FILE_EXTENSION` and `FILE_MIME_TYPE` if missing), `src/protocol/capabilities.rs` (`export_formats`), `src/core.rs` (chain `EXPORT_REQUESTS`), `src/lib.rs`, `crates/dbtablesketch-core/tests/export_fixtures.rs`, `packages/core-protocol/fixtures/export/` (`README.md` and expected files), `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. `build_clipboard(document: &Diagram, ids: &[Value] or &[Id], request_type: &str) -> Result<ClipboardPayload, CoreFailure>` as fact 2, in `clipboard.rs` next to the reader (part 2's `clipboard.copy` calls it with `"clipboard.copy"`).
2. `diagram_file_name(name: &str) -> String`: port `file-name.ts` exactly (whitespace runs to one space, rejected and control characters to `-`, trim dots and whitespace, the 120-character limit counted as TypeScript counts, the empty fallback). Unit tests from the `diagramFileName` cases in `packages/file-format/src/file-format.test.ts`.
3. `trait Exporter: Sync { fn format(&self) -> &'static str; fn write(&self, input: &ExportInput) -> Result<ExportOutput, CoreFailure>; }`, `EXPORTERS: &[&dyn Exporter]` in the TypeScript order (sql, json, dbml; only `JsonExporter` now), `export_scope::scoped_document`, `export_file_name(name, extension)`.
4. `export` request (fact 1) in `export_requests.rs`; the answer's `bytes` travel as the core's bytes value (`Bytes`, as `open` reads them).
5. `export_formats()` in `capabilities.rs`: `export:<format>` per exporter; `export` listed as a request.
6. Shared fixture: `packages/core-protocol/fixtures/export/<case>.json` per input diagram with `{ "format": "json", "scope": "all" or { "ids": [...] }, "filename", "mime", "text" }` entries (one file per diagram, an array of entries, so parts 2 and 3 add `dbml` and `sql` entries). Inputs: every valid file format fixture in `packages/file-format/fixtures/valid/`, plus one scoped case. `export-fixtures.test.ts` writes them from the TypeScript core with `WRITE_EXPORT_FIXTURES=1` and checks them otherwise; `tests/export_fixtures.rs` compares the Rust exports byte for byte, with `// AC: CR-03.8` above its test for the JSON entries.
7. Unit tests for each error of facts 1, 2 and 4, a read-only diagram exporting, and the scope cut (a group bringing its members, a relationship to an outside table left out).
8. Run the harness test; add the newly passing check(s) to `passing-checks.txt`, sorted.

## Steps

1. `git pull` on `feat/rust-core-export`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus `bunx --bun vitest run src/lib/core/ts-core/export/export-fixtures.test.ts` in `apps/web`.
4. Commit (`feat:[#252] ...` for the crate, `test:[#252] ...` for the fixtures and tests) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `export` with JSON gives the TypeScript bytes on every valid file format fixture and the scoped case, "export of some tables ..." passes natively, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `packages/core-protocol/fixtures/export/`, the new Vitest file and this plan folder.
- `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the `Exporter` trait, `build_clipboard`'s signature, the fixture format, what fact 7 found, the passing check count).
