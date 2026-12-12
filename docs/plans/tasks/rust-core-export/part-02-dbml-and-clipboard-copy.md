# Part 2: DBML writer, DBML export and clipboard.copy (CR-03.8)

## Goal

The Rust core writes DBML byte for byte as the TypeScript `writeDbml`, exports it as `dbml`, and answers `clipboard.copy` with the same `json` and `dbml` text; the clipboard conformance checks pass natively.

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `apps/web/src/lib/core/ts-core/dbml/write-dbml.ts` (all of it) and `export/dbml-exporter.ts`.
3. `clipboard.copy` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts`, and `clipboardFormat`, `clipboardFormatVersion` and `ClipboardPayload` in `apps/web/src/lib/core/ts-core/clipboard.ts`.
4. `crates/dbtablesketch-core/src/rendering/render_context.rs` (`format_type` and the helpers it calls), `src/clipboard.rs` (`build_clipboard`, `CLIPBOARD_FORMAT`, `CLIPBOARD_FORMAT_VERSION`), `src/file_format/write.rs` (`FileFormatter`, `javascript_number_text`).
5. `crates/dbtablesketch-core/src/export/` (part 1's registry) and `crates/dbtablesketch-core/tests/export_fixtures.rs`, `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`.
6. The checks in `packages/core-protocol/conformance/checks/clipboard-checks.ts`, and "import.apply with override ..." in `import-export-checks.ts`.

## Known facts

1. `writeDbml` writes, in order: enums (`Enum <qualified> {`, values with `[note: ...]`), tables (columns, then a blank line and `  Indexes {` when there are indexes, then a blank line and `  Note: ...` when there is a comment, `}` and a blank line), all relationships as `Ref` lines then one blank line, groups as `TableGroup` with their tables in schema order, notes as `Note <name or note_<n>> { '<content>' }`; trailing blank lines dropped; the text ends with one newline, or is empty for an empty schema.
2. Names: `dbmlName` keeps `^[A-Za-z_][A-Za-z0-9_]*$` bare, else double-quoted with `\` and `"` escaped. Strings: `dbmlString` uses `'''...'''` when the text has a newline (escaping `\` and `'''`), else `'...'` (escaping `\` and `'`). Expression defaults in backticks with backticks escaped. Number defaults as JavaScript's `String(number)` (the file writer's `javascript_number_text` rule). Referential actions with `_` as spaces.
3. Column types come from `formatType` (`RenderContext.formatType` in TypeScript, `RenderContext::format_type` in Rust), which only needs the schema's enum names; a type that is not `^[A-Za-z_][A-Za-z0-9_]*(\([^()]*\))?$` is double-quoted with `"` escaped. `column_type_text.rs` is a different rule (`decimal(19,2)` without the space): do not use it here.
4. Unknown column ids in an index or relationship write the id itself; a relationship whose table is missing is left out.
5. `clipboard.copy` answers `{ json: JSON.stringify(clipboard), dbml: writeDbml(clipboard.schema) }` where `clipboard` is `{ format, format_version, dialect, schema, layout }` from `buildClipboard(document, payload.ids)`. Part 1's `build_clipboard` gives schema and layout; this part adds the other three fields around it.
6. Part 1 found (Handoff, fact 7) that TypeScript's `json` text keeps the document's in-memory key order, while the Rust layout maps are sorted `BTreeMap`s. No criterion asks for `clipboard.copy` bytes (CR-03.8 is JSON and DBML export); the checks parse the text. So the `json` text is compact JSON with JavaScript number text (no `40.0`) and the TypeScript field order inside each object, and layout map order may differ. Record this as a Decision.
7. The clipboard checks need `clipboard.copy` (and `apply`, `op:objects.paste`, which exist); the override import check needs `clipboard.copy` listed. All four should pass after this part.

## Code

Files: new `crates/dbtablesketch-core/src/dbml/` (`mod.rs`, `write_dbml.rs`, `tests.rs`) or `src/export/write_dbml.rs` if it reads better next to the exporters (DBML import, later, will live in `src/dbml/`, so prefer that), `src/export/dbml_exporter.rs`, `src/export/mod.rs` (`EXPORTERS`: `JsonExporter`, then `DbmlExporter`), `src/rendering/render_context.rs` (extract `format_type` into a function both use), `src/clipboard.rs` or a new `src/tools/clipboard_copy.rs` with the `clipboard.copy` request in the request registry, `src/file_format/write.rs` (a compact JavaScript-style JSON writer if needed), `src/lib.rs`, `src/core.rs`, `crates/dbtablesketch-core/tests/export_fixtures.rs`, `packages/core-protocol/fixtures/export/`, `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. `pub fn format_column_type(column_type: &ColumnType, enum_names: &HashMap<&str, &str>) -> String` holding `format_type`'s body; `RenderContext::format_type` calls it. No change to rendering output (the render fixtures and tests stay green).
2. `pub fn write_dbml(schema: &SchemaSection) -> String`: a `DbmlWriter` struct with `lines: Vec<String>`, `schema_names`, `tables` and `enum_names`, and the TypeScript methods one by one (`qualified`, `column_type`, `write_column`, `write_index`, `write_table`, `endpoint`, `write_relationship`, `write`). `dbml_name` and `dbml_string` public (DBML import and code mode will use them).
3. `DbmlExporter` (format `dbml`, file name `export_file_name(name, ".dbml")`, mime `text/plain`, text `write_dbml(&document.schema)`).
4. `clipboard.copy`: `require_document`, `build_clipboard(document, ids, "clipboard.copy")` (a non-list `ids` passes `&[]`), then the answer per facts 5 and 6.
5. Fixtures: add a `dbml` entry per case to `exportRequestsByCase` (the whole diagram and one scoped), regenerate with `WRITE_EXPORT_FIXTURES=1`, and call `check_exports(&["json", "dbml"])` under the existing `// AC: CR-03.8` test (or a second test with its own `// AC: CR-03.8` above `#[test]`). Add `dbml` cases for every fact 1 and 2 branch the three diagrams do not cover (multi-line strings, quoted names, expression and number defaults, notes without names) as unit tests next to the writer.
6. Run the harness test; add the four checks of fact 7 (whichever pass) to `passing-checks.txt`, sorted.

## Steps

1. `git pull` on `feat/rust-core-export`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus `bunx --bun vitest run src/lib/core/ts-core/export/export-fixtures.test.ts` in `apps/web`.
4. Commit (`feat:[#252] ...`, `test:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When DBML export gives the TypeScript bytes on every export fixture (CR-03.8), the clipboard checks pass natively, and every check on the head commit passes.

## Review before ending

- `passing-checks.txt` lost nothing; `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the writer's public functions, the clipboard decision, the passing check count, what part 3's SQL entries add to the fixtures).
