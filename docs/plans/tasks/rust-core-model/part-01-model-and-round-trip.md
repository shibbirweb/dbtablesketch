# Part 1: Model and round trip (CR-03.1)

## Goal

`crates/dbtablesketch-core` has the diagram model as Rust types with serde, a `file_format` module that reads a current-version diagram file into the model and writes it back, and a test naming CR-03.1 that reads every fixture in `packages/file-format/fixtures/valid/` and writes it back equal to the fixture as a JSON value.

## Read first

- `README.md` (rules, D1 to D3) and the Handoff.
- `crates/dbtablesketch-core/Cargo.toml` and `src/lib.rs` (25 lines today), the root `Cargo.toml` (workspace package and lints).
- Spike #307's port, without checking the branch out: `git show origin/spike/wasm-bundle-size:spikes/wasm-bundle-size/core-module/src/model.rs` (378 lines) and, for how it was used, the first 60 lines of `git show origin/spike/wasm-bundle-size:spikes/wasm-bundle-size/core-module/src/lib.rs`.
- `packages/core-protocol/src/model.ts` (194 lines, the reference types).
- `packages/file-format/src/format.ts` (`formatName`, `currentFormatVersion` 5), `write.ts` (121 lines: how a file is written, key order, what is left out), and `read.ts` lines 1 to 60 (the result shape and problem codes; part 2 does the rest).
- `packages/file-format/fixtures/README.md` and the three files in `fixtures/valid/`.
- `docs/plans/06-data-model.md` lines 446 to 520 (File format: the top-level keys and an example).

## Known facts

- (2026-12-12, adviser) Spike #307's `model.rs` uses untagged enums for `ColumnType`, `IndexPart`, `RecordValue` and type params, and a `kind`-tagged `Default`; it round tripped `every-field.dbts.json` and `blog.dbts.json` as JSON values. The spike found the untagged enums cost size in WASM (part 2 of #307); correctness comes first here, so keep them unless a fixture disagrees.
- (2026-12-12, adviser) The TypeScript reader validates with the JSON Schema (ajv) and refuses unknown fields (`fixtures/invalid/unknown-column-field.dbts.json`). Use `#[serde(deny_unknown_fields)]` where the schema has `additionalProperties: false`, so part 2 can refuse the same invalid files; check the schema (`packages/file-format/schema/dbtablesketch.schema.json`) for which objects allow extra keys.
- (2026-12-12, adviser) "Equal as a JSON value" means `serde_json::Value` equality: key order does not matter, but a field the fixture leaves out must stay out (use `skip_serializing_if` where `write.ts` omits it) and numbers must keep their form (integers stay integers).

## Code

Files: `crates/dbtablesketch-core/Cargo.toml` (add `serde` with `derive` and `serde_json`, exact-major versions as the workspace prefers), `src/lib.rs` (modules and their docs), `src/model.rs` (or `src/model/` split by area if it passes about 400 lines: `diagram.rs`, `table.rs`, `relationship.rs` and so on), `src/file_format.rs` (`FORMAT_NAME`, `CURRENT_FORMAT_VERSION`, `read_current_document(text) -> Result<Diagram, FileProblem>` for a current-version file, `write_document(&Diagram) -> String`), `tests/file_format_round_trip.rs`.

1. Copy the spike's `model.rs` into the crate; give every public item a doc comment (the workspace warns on missing docs and CI denies warnings); align names and optionality with `model.ts` and the schema, field by field.
2. `file_format.rs`: parse text to `serde_json::Value`, check `format` and `format_version` equal the current ones (part 2 adds upgrades and newer files; for now any other version is a `FileProblem` with the TypeScript code `invalid_version` or a placeholder the next part replaces, say which), deserialize into `Diagram`, and write with `serde_json` the way `write.ts` does (pretty printed with two spaces if `write.ts` does; check).
3. `tests/file_format_round_trip.rs`: for each file in `packages/file-format/fixtures/valid/` (found from `CARGO_MANIFEST_DIR`, so the test needs no hard-coded list beyond the folder), read, write, and compare as `serde_json::Value` with the original; name it `// AC: CR-03.1` above the test function. Also compare the written text with what `write.ts` would write if the fixtures are byte-identical to `write.ts` output (check one fixture by hand with a small Bun one-liner calling `writeDiagramFile`; if they are, add a byte-for-byte assertion too, and say so in Handoff).
4. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, then `cargo clean`. Push and wait for CI (the `rust (ubuntu-latest)`, `rust (macos-latest)` and `rust (windows-latest)` jobs run now that Rust changed; macOS runners are sometimes not picked up: re-run once if cancelled).

## Steps

1. `git pull` on `feat/rust-core-model`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CR-03.1 test round trips every valid fixture, `cargo clippy` and `cargo test` pass locally and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/dbtablesketch-core/`, `Cargo.lock` and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (modules and public types added).
