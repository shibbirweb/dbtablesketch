# Part 2: Upgrades, newer and invalid files (CR-03.2)

## Goal

The Rust reader reads a diagram file of any version as `readDiagramFile` does: it upgrades every fixture in `packages/file-format/fixtures/upgrade/` to the same document as the TypeScript upgrade, opens the `newer/` fixtures read-only or refuses them exactly where the TypeScript reader does, and refuses every `invalid/` fixture with the TypeScript reader's problem code. Tests name CR-03.2.

## Read first

- `README.md` (rules, D1 to D6) and the Handoff (part 1's notes for this part: which invalid fixtures the strict model already refuses, which constraints it cannot see, the lenient read newer files need).
- `crates/dbtablesketch-core/src/file_format.rs` (part 1: `read_current_document`, `FileProblem`, `FileProblemCode`, the D6 placeholder this part replaces) and `src/model/mod.rs`.
- `packages/file-format/src/read.ts` (154 lines: the order of checks, every message, `readOnly`, `upgradedFrom`, `warnings`), `upgrade.ts` (49 lines), `upgrade-steps/` (index and the four steps, 83 lines together), `schema.ts` (75 lines: the strict and the lenient validator; the lenient one drops `additionalProperties: false` and accepts any `format_version`).
- `packages/file-format/src/file-format.test.ts` lines 255 to 520 (the CR-06.1 invalid fixture test, every CR-06.2 and CR-06.3 test: what each asserts, including the synthetic version 0 step and the "steps in any order", "missing step", "broken result refused" cases).
- `packages/file-format/fixtures/README.md` and the file names in `upgrade/`, `newer/`, `invalid/`.
- `packages/file-format/schema/dbtablesketch.schema.json`: grep it for `"pattern"`, `"format"`, `"minimum"`, `"exclusiveMinimum"`, `"minLength"`, `"minItems"`, `"minProperties"`, `"const"`, `"oneOf"`, `"not"` (42 such keywords) rather than reading all 23 KB.

## Known facts

- (2026-12-12, adviser) The shipped steps start at version 1 (`from-1-to-2` to `from-4-to-5`); `blog-version-0.dbts.json` upgrades only with the test's synthetic step from 0, so the Rust test brings its own synthetic step the same way. Every upgrade test ends by writing the result and comparing it with `fixtures/valid/blog.dbts.json` byte for byte (or the assertion the TypeScript test makes); do the same with part 1's `write_document`.
- (2026-12-12, adviser) Upgrade steps are a registry (AGENTS.md: new formats and rules are new types in a registry, never a growing `match`): one item per step with `from_version`, `summary` and a pure function on `serde_json::Value`, applied in version order whatever the list order, stopping with `missing_upgrade` on a gap, refusing a result that breaks the current format (`invalid_document`), and leaving the caller's value unchanged.
- (2026-12-12, adviser) Constraints serde cannot express (hex colors, `date-time`, a `length` of at least 1, `minProperties`, `const` values, `array_dims` as an integer written as `1.0` and the like): recommended, a small hand-written check on the `Value` before deserializing, one function per constraint, plus a guard test that reads the schema JSON, lists every JSON pointer carrying one of the keywords above, and fails when a pointer is not in the Rust check list, so a schema change cannot slip past the Rust reader. The alternative, a JSON Schema crate, adds size to `core.wasm` (spike #307) and a regex engine; take it only if the hand-written checks grow past about 150 lines, and record the choice.
- (2026-12-12, adviser) Newer files: the TypeScript reader validates them with the lenient schema and returns the parsed document as it is, read-only, with a warning. The Rust reader must give the same outcome per `newer/` fixture (open read-only or `unreadable_newer_version`). Recommended: prune keys the current schema does not know (walking the schema's `properties`, `include_str!` of the schema file is a compile-time read, not I/O), then the strict model and the constraint checks; record what the pruned diagram keeps and that saving a read-only diagram is never offered.
- (2026-12-12, adviser) Problem `details` need not match Ajv's wording; codes, messages (the one sentence) and `readOnly`, `upgradedFrom`, `warnings` must match the TypeScript reader word for word.

- (2026-12-12, adviser) A first run of this part stopped on a permission prompt when it read an ajv source file through a path with a glob and `..` in it. Ajv's own code is not needed: the schema file and `file-format.test.ts` say what each keyword checks. If a file under `node_modules` must be read, find its exact path first (`find node_modules -path '*ajv/dist/vocabularies/validation/pattern.js' | head -1`) and read that path, never a glob.

## Code

Files: `crates/dbtablesketch-core/src/file_format.rs` (or a `file_format/` folder: `mod.rs`, `read.rs`, `write.rs`, `upgrade.rs`, `upgrade_steps.rs`, `constraint_checks.rs`, `lenient.rs`), `tests/file_format_upgrades.rs`, `tests/file_format_invalid_and_newer.rs`, this plan's README.

1. `read_document(text) -> Result<ReadDocument, FileProblem>` with `ReadDocument { diagram, is_read_only, upgraded_from: Option<u32>, warnings: Vec<String> }`, following `readDiagramFile` step by step (text, JSON, `format`, version, newer, upgrade, checks, model). Keep `read_current_document` only if something uses it; otherwise replace it.
2. The upgrade registry and `upgrade_document(value, target_version, steps)` with the behavior in Known facts; port the four steps one to one, each with a comment naming its TypeScript file.
3. The constraint checks and their guard test (or the crate, per Known facts).
4. The lenient path for newer files.
5. Tests, each naming `// AC: CR-03.2` (and `// AC: CR-03.1` for the invalid fixture parity, which completes the reader's contract): every `upgrade/` fixture to the current version (version 0 with a synthetic step), written equal to `valid/blog.dbts.json`; steps in any order; a missing step gives `missing_upgrade`; a step producing a broken document gives `invalid_document`; the input value is unchanged; every `newer/` fixture gives the TypeScript outcome; every `invalid/` fixture gives the TypeScript code (list the expected code per file in the test, taken from `file-format.test.ts` or by running the TypeScript reader once with a Bun one-liner); bytes that are not UTF-8 and a byte order mark behave as in "reading bytes".
6. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, then `cargo clean`.

## Steps

1. `git pull` on `feat/rust-core-model`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CR-03.2 tests pass on every upgrade, newer and invalid fixture, `cargo clippy` and `cargo test` pass locally and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/dbtablesketch-core/`, `Cargo.lock` and this plan folder; nothing in `packages/` changed.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (public API of the reader, the constraint check list and its guard).
