# Part 1: Import module

## Goal

An `import.wasm` stand-in in `spikes/wasm-bundle-size/import-module/` (spike #306's statement splitter and extraction on sqlparser `=0.64.0`, behind one wasm-bindgen function) builds for `wasm32-unknown-unknown` with several settings. `results/import-module.md` gives each build's raw, gzip and brotli size, and the time to read the 13 fixture dumps and the generated 1 MiB dump in WebAssembly on Bun against the same code native. `findings.md` gets its Import module section.

## Read first

- `README.md` (rules, D1 to D4) and the Handoff.
- `docs/plans/04-decisions.md` lines 47 to 90 (D3, the SQL DDL parsing row and the spike #306 paragraph) and the D11 lines on WASM (grep `wasm-opt`, `2 MB`, `Single-threaded`).
- From the spike branch, without checking it out (`git show origin/spike/sqlparser-coverage:<path>`): `spikes/sqlparser-coverage/src/statement_splitter.rs`, `src/extraction.rs` (`extract`, `ExtractedDump`), `src/speed.rs` (`generate_sql`, the 1 MiB generator), `src/fixtures.rs` (the 13 paths), `Cargo.toml`.
- `docs/plans/archive/sqlparser-coverage/findings.md`, only the Speed and Crate sections (native times to compare with; `recursive-protection` and `psm`).
- `scripts/bundle-size.ts` lines 70 to 105 (how the app's JavaScript is measured: gzip level 9 per file).

## Known facts

- (2026-12-12, adviser) Latest on 2026-12-12: wasm-bindgen 0.2.130 (the CLI must be the same version as the crate), serde_json 1.0.157, binaryen 132.0.0 on npm (its package runs `wasm-opt` on Bun: `bunx --bun binaryen` or the package's `bin/wasm-opt`; check which works and say so). None is installed on the laptop; no `wasm32-unknown-unknown` target either.
- (2026-12-12, adviser) Spike #306 measured, native release build: the generated 1 MiB dump in 75.39 ms (split 27.46, parse 36.27, extract 8.04); AdventureWorks (272 KB) in 11.08 ms; the TypeScript importer on Bun: 52.69 ms on 1 MiB. PF-03.1's budget is the whole import in the browser under 1000 ms.
- (2026-12-12, adviser) sqlparser's default feature `recursive-protection` pulls `recursive`, `stacker` and `psm`; `psm` ships a precompiled object for `wasm32`. `default-features = false, features = ["std"]` leaves only `log`. Whether deep nesting still parses safely without it is part of what to record (try a deeply nested expression, for example 2,000 nested parentheses in a `DEFAULT`, on both builds).
- (2026-12-12, adviser) GitHub Pages and the live site at shibbir.me serve the app; whether `.wasm` responses are compressed there is for part 3.

## Code

Files: `spikes/wasm-bundle-size/README.md` (what the spike is, how to run it, never merged), `spikes/wasm-bundle-size/.gitignore`, `spikes/wasm-bundle-size/import-module/Cargo.toml`, `import-module/src/lib.rs`, `import-module/src/statement_splitter.rs` and `import-module/src/extraction.rs` (copied from the #306 branch with a first-line comment naming the source), `spikes/wasm-bundle-size/build-and-measure.ts`, `spikes/wasm-bundle-size/time-import.ts`, `results/import-module.md`, this plan's `findings.md`.

1. `import-module/Cargo.toml`: package `import-module`, edition 2024, `license = "AGPL-3.0-only"`, `publish = false`, empty `[workspace]`, `crate-type = ["cdylib", "rlib"]`; dependencies `sqlparser = { version = "=0.64.0" }` (features chosen per build, below), `wasm-bindgen = "=0.2.130"`, `serde_json = "1"`, `serde = { version = "1", features = ["derive"] }` if the counts are serialized with derive. A `[[bin]]` or example `native-timing` that runs the same function natively for the comparison.
2. `lib.rs`: `#[wasm_bindgen] pub fn import_sql(text: &str, dialect_name: &str) -> String`: split, parse each statement, `extract`, and return JSON with the counts (tables, columns, relationships, indexes, comments, enums, statements, failed) and the names of failed statement kinds. The extraction result stays inside; only the JSON crosses the boundary, as the real module will return a payload.
3. Builds (one row each in the results; script them in `build-and-measure.ts`, which calls `cargo build --release --target wasm32-unknown-unknown` with `CARGO_PROFILE_RELEASE_*` environment variables and `--no-default-features`/`--features` per build, then `wasm-bindgen --target web --out-dir pkg/<build>`, then `wasm-opt`):
   - A: sqlparser default features; profile `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; then `wasm-opt -Oz`.
   - B: as A with sqlparser `default-features = false, features = ["std"]`.
   - C: as B with `opt-level = "s"`.
   - D: as B with `opt-level = 3` and `wasm-opt -O3` (the fast build, to weigh size against speed).
   - E: as B without `wasm-opt` (what `wasm-opt` saves).
   For each: the `_bg.wasm` file raw, gzip 9, brotli 11, and the JavaScript glue file's gzip size apart. If `twiggy` is easy to install into the tools folder, list the top 15 items of build B by retained size; if not, say so and skip it.
4. `time-import.ts` (Bun): load each build's `pkg/<build>` (`--target web` output, initialized with the `.wasm` bytes read from disk), run `import_sql` on the 13 fixtures and on the generated 1 MiB dump (port `generate_sql` to TypeScript or call a wasm export that generates it; the bytes must be the same as #306's 1,049,883), 2 warm-up runs then 15 timed runs, median and slowest. Also time the native build of the same crate the same way. Check that the counts from WebAssembly equal the native counts on every dump.
5. `results/import-module.md`, rewritten on every run: the sizes table (build, settings, raw, gzip, brotli, glue gzip, build time), the speed table (dump, bytes, native median, WebAssembly median per build, factor), the deep nesting result per build, and the tool versions.
6. `findings.md`: `## Import module (part 1)`, the two tables copied from the output, the factor WebAssembly on Bun against native, a note that Bun runs JavaScriptCore and the browser where users import is mostly V8 or another engine, so the factor is a pointer, not a measure of Chrome (verify), what `recursive-protection` costs in size and what dropping it does to deep nesting, and which build is the candidate for the real `import.wasm`.
7. Run: `rustup target add wasm32-unknown-unknown`, install the tools into `~/prefetch/dbtablesketch/wasm-bundle-size/tools/` (`cargo install --locked wasm-bindgen-cli --version 0.2.130 --root ...`), `bun spikes/wasm-bundle-size/build-and-measure.ts`, `bun spikes/wasm-bundle-size/time-import.ts`, then `cargo clean` in `import-module/`. `cargo fmt` and `cargo clippy --release` on the crate before committing.

## Steps

1. `git pull` on `spike/wasm-bundle-size`.
2. Follow the Code section.
3. Commit (`chore:[#307] ...` for the spike, `docs:[#307] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row), commit and push.

## Done when

- When `results/import-module.md` lists builds A to E with raw, gzip and brotli sizes, the 1 MiB dump and the 13 fixtures are timed in WebAssembly on Bun and natively with equal counts, `findings.md` has the Import module section, and `cargo clean` has run.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/wasm-bundle-size/` (no `target/`, no `pkg/`, no `.wasm`) and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
