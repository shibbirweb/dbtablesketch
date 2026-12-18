# Part 1: coverage and the tree

## Goal

`spikes/dbml-rs/` is a standalone Cargo package that parses one fixture per Phase 2 DBML construct with the latest `dbml-rs` release, and `findings.md` has the Coverage section (a table: construct, parsed or failed, what the result holds, what is lost) and the Lossless tree section (whether the parser keeps comments, whitespace, formatting and source spans, and what a canvas-to-code edit would need on top).

## Read first

- `README.md` (rules, D1, D2).
- `docs/plans/05-code-mode.md` lines 36 to 100 (Phase 2 DBML coverage and how sync works).
- `docs/plans/04-decisions.md` lines 474 to 488 (D15).
- `crates/dbtablesketch-core/src/dbml/every-branch-schema.dbml` (53 lines: what our DBML writer already writes; a fixture to parse as it is).
- `dbml-rs` on crates.io and its repository (`https://github.com/apskhem/dbml-rs`, fetch with `curl`): the latest version, its README, its public types (the AST), and whether it records spans or trivia.

## Known facts

- (2026-12-19, adviser) `05-code-mode.md` names `dbml-rs` v1.0.1, MIT OR Apache-2.0 (verify the latest version and license).
- (2026-12-19, adviser) The constructs to cover are the Phase 2 list in `05-code-mode.md` (Project, tables with schema, alias and settings, every column setting including inline `ref` and `check`, indexes with expressions and sort order, the Checks block, every Ref form and operator with `?` optional sides, composite and cross-schema refs, ref settings, enums with schema and value notes, every note kind and multi-line strings, sticky notes, TableGroup with color and note, Records, `//` and `/* */` comments). Some constructs (Checks blocks, `?` sides, Records, sticky notes) are newer in the DBML spec; check each against the spec page and against `@dbml/core`'s test inputs.

## Code

Files: `spikes/dbml-rs/Cargo.toml` (package `dbml-rs-spike`, `[workspace]` empty, `dbml-rs` at its latest version), `spikes/dbml-rs/src/main.rs`, `spikes/dbml-rs/fixtures/*.dbml`, `spikes/dbml-rs/results/coverage.md`, `spikes/dbml-rs/findings.md`, this README.

1. One fixture per construct (about 25 to 35 small files) plus `every-branch-schema.dbml` copied in, and one invalid fixture per common error (missing brace, unknown setting, a Ref to a missing column) to see the error position.
2. `main.rs`: parse each fixture, print parsed or the error with its line and column, and for parsed files a short summary of what the AST holds for that construct (for example the ref's operator and optional sides); write `results/coverage.md`.
3. Lossless check: does the AST carry spans (byte ranges) for every node? comments? whitespace? Can the original text be rebuilt from it? Try: parse a fixture with comments, change one column name in the AST, and see whether anything can write the text back with the comments kept. Write what is possible and what is missing.
4. `findings.md`: the Coverage section (the table, the counts parsed and failed) and the Lossless tree section.
5. `cargo run --release`, then `cargo clean` in `spikes/dbml-rs/`.

## Steps

1. `git pull` on `spike/dbml-rs-spike`.
2. Follow the Code section.
3. Commit (`chore:[#308] ...` for code, `docs:[#308] ...` for findings) with this README's Status and Handoff, push.

## Done when

- When every Phase 2 construct has a fixture and a row in the Coverage table, the Lossless tree section answers the four questions (spans, comments, whitespace, rebuild), and the branch is pushed.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/dbml-rs/` and this plan folder; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the counts and the lossless answer, "CI not checked").
