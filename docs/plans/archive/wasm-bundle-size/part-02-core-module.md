# Part 2: Core module

## Goal

A `core.wasm` stand-in (the protocol's model types, the message envelope, opening a diagram and answering a few requests through serde_json and wasm-bindgen) builds with the settings part 1 found best. `results/core-module.md` gives its size step by step as features are added, the same features' size as minified JavaScript from the TypeScript core, and from that ratio an estimate of the whole `core.wasm`. `findings.md` says how far the two modules together reach toward D11's 2 MB target.

## Read first

- `README.md` (rules, D1 to D4) and the Handoff.
- `findings.md`, the Import module section (build B's settings, the `wasm-opt` feature flags, the tools in `~/prefetch/dbtablesketch/wasm-bundle-size/tools/`).
- `spikes/wasm-bundle-size/build-and-measure.ts` (how part 1 builds and measures; reuse its helpers rather than copying them, moving shared ones into a small module if needed).
- `packages/core-protocol/src/model.ts` (194 lines, the diagram model), `envelope.ts` (47 lines, the message envelope), and in `requests.ts` only the `open`, `stats`, `search` and `export` request and response types (grep their names).
- `docs/plans/09-core-interface.md` lines 50 to 123 (envelope and session requests) and the Export section (grep `## Export`, about 50 lines).
- `apps/web/src/lib/core/ts-core/search.ts` (170 lines) and `export/sql/` (`sql-exporter.ts`, `sql-dialect.ts`, `postgresql-dialect.ts`, `write-sql.ts`; 568 lines together): the TypeScript code the stand-in's search and PostgreSQL export follow.
- `packages/file-format/fixtures/valid/every-field.dbts.json` and `blog.dbts.json` (the documents the stand-in opens).

## Known facts

- (2026-12-12, adviser) Part 1's candidate settings (build B): `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`, then `wasm-opt -Oz` with rustc's feature flags; part 1 found `wasm-opt -Oz` makes the compressed file about 30 KB larger on the import module, so measure each step both with and without `wasm-opt`.
- (2026-12-12, adviser) D11 plans `core.wasm` for model, validation, layout, export and search, loaded at startup, and the target of about 2 MB compressed for WASM in total. Part 1's `import.wasm` is 562,156 bytes gzip and 434,518 brotli (B), or 530,317 and 404,332 without `wasm-opt` (E).
- (2026-12-12, adviser) The real core will hold the whole diagram in WASM memory and answer protocol messages as JSON (`09-core-interface.md`); the TypeScript core in `apps/web/src/lib/core/ts-core/` does all of it today and is the size reference for the rest (validation, layout, history, the other dialects, DBML, render data).
- (2026-12-12, adviser) serde with derive and serde_json are the obvious way to read and write the protocol's JSON; part 1 already pays for serde_json in `import.wasm`, so the two modules would each carry a copy. Say what that copy costs.

## Code

Files: `spikes/wasm-bundle-size/core-module/Cargo.toml`, `core-module/src/lib.rs`, `core-module/src/model.rs`, `core-module/src/envelope.rs`, `core-module/src/search.rs`, `core-module/src/sql_export.rs`, `spikes/wasm-bundle-size/measure-core-module.ts`, `spikes/wasm-bundle-size/measure-typescript-core.ts`, `results/core-module.md`, this plan's `findings.md`.

1. `core-module/Cargo.toml`: package `core-module`, edition 2024, `license = "AGPL-3.0-only"`, `publish = false`, empty `[workspace]`, `crate-type = ["cdylib", "rlib"]`; `wasm-bindgen = "=0.2.130"`, `serde = { version = "1", features = ["derive"] }`, `serde_json = "1"`. Cargo features `steps-open`, `steps-search`, `steps-export` (each turning on one more step below) so one crate builds every step.
2. Steps, each built and measured on its own:
   - Step 0, empty: a wasm-bindgen function that returns its input, so the runtime and glue cost is known.
   - Step 1, model and envelope: `model.rs` ports `model.ts` to Rust structs and enums with serde derive (field names as the wire format, `#[serde(rename_all = ...)]` where the TypeScript names need it); `envelope.rs` the request and response envelope; `#[wasm_bindgen] pub fn handle_message(message_json: &str) -> String` answers `open` (parse a document into the model, keep it in a `thread_local` core state) and `stats` (tables, columns, relationships counts). Opening `every-field.dbts.json` and `blog.dbts.json` must round trip: serialize the model back and compare with the input as JSON values (ignoring key order).
   - Step 2, search: `search.rs` follows `search.ts` (table, column and note names, case-insensitive) behind a `search` request.
   - Step 3, PostgreSQL export: `sql_export.rs` follows `write-sql.ts` and `postgresql-dialect.ts` for tables, columns, primary keys, unique, indexes, foreign keys and comments behind an `export` request; its output on `blog.dbts.json` should equal the TypeScript exporter's output (get that with a small Bun script calling the TypeScript exporter, as `typescript-counts.ts` did on the #306 branch; report any difference rather than chasing it).
3. `measure-core-module.ts`: build each step for `wasm32-unknown-unknown` with build B's profile, run `wasm-bindgen --target web` and `wasm-opt -Oz` with part 1's feature flags, and record raw, gzip 9 and brotli 11 of the `.wasm` with and without `wasm-opt`, plus the glue's gzip. Run twiggy on the last step (top 15 by retained size) to see what serde and serde_json take.
4. `measure-typescript-core.ts`: with `Bun.build` (`minify: true`, `target: "browser"`), bundle the TypeScript files that do the same as each step (step 1: the protocol types are erased, so the open and stats path of `core-state.ts` and `requests/session-requests.ts`; step 2 adds `search.ts`; step 3 adds `export/sql/` with only the PostgreSQL dialect), and the whole TypeScript core (`ts-core/index.ts`) without and with `import/`. Record minified and gzip 9 bytes. If a step's TypeScript files pull in most of the core through their imports, say so and measure what they pull.
5. `results/core-module.md`: one table per side (WASM steps; TypeScript steps and the whole core), then the estimate: the WASM bytes each feature step added divided by the gzip bytes its TypeScript counterpart added, and the whole `core.wasm` estimated as step 1 plus (the whole TypeScript core without `import/` minus TypeScript step 1) times that ratio. Show the arithmetic; give a low and a high estimate from the smallest and largest step ratio.
6. `findings.md`: `## Core module (part 2)`, the tables copied from the output, the fixed cost (step 0 and step 1), what serde and serde_json cost and that both modules carry them, the estimate with its range, and the sum with part 1's `import.wasm` against the 2 MB target, compressed both ways (gzip and brotli). Say plainly how rough the estimate is.
7. Run: `bun spikes/wasm-bundle-size/measure-core-module.ts`, `bun spikes/wasm-bundle-size/measure-typescript-core.ts`, then `cargo clean` in `core-module/`. `cargo fmt` and `cargo clippy --release` on the crate before committing. A `cargo test` with the round trip and the export comparison is welcome but not required; if written, run it natively and `cargo clean` after.

## Steps

1. `git pull` on `spike/wasm-bundle-size`.
2. Follow the Code section.
3. Commit (`chore:[#307] ...` for the spike, `docs:[#307] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row), commit and push.

## Done when

- When `results/core-module.md` lists the core stand-in's sizes with the build settings part 1 recommends, `findings.md` has the Core module section with the two modules' sum against the 2 MB target, and `cargo clean` has run.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/wasm-bundle-size/` (no `target/`, no `pkg/`, no `.wasm`) and this plan folder; nothing in `apps/` or `packages/` changed.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
