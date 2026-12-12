# wasm-bundle-size findings

What the spike measured, part by part. Numbers are copied from `spikes/wasm-bundle-size/results/`.

## Import module (part 1)

`spikes/wasm-bundle-size/import-module/`: spike #306's statement splitter and extraction (copied unchanged from `origin/spike/sqlparser-coverage` at `88494fc`) on sqlparser 0.64.0, behind one wasm-bindgen function `import_sql(text, dialect_name)` that returns a JSON summary. Measured 2026-12-12 on the owner's laptop (Apple silicon) with rustc 1.100.1, target `wasm32-unknown-unknown`, wasm-bindgen 0.2.130 (crate and CLI), wasm-opt version 132 (npm binaryen 132.0.0), twiggy 0.8.0, serde_json 1.0.157, Bun 1.4.2. Copied from `spikes/wasm-bundle-size/results/import-module.md`.

`wasm-opt` from npm runs on Bun as `bun node_modules/binaryen/bin/wasm-opt`; `bunx --bun binaryen` starts `wasm-shell`, not `wasm-opt`. wasm-bindgen drops the module's target features section, so `wasm-opt` must be told the features rustc 1.100 turns on for `wasm32-unknown-unknown` (`--enable-bulk-memory --enable-bulk-memory-opt --enable-multivalue --enable-mutable-globals --enable-nontrapping-float-to-int --enable-reference-types --enable-sign-ext`); without them it rejects the module (`memory.copy operations require bulk memory`).

### Sizes

Bytes of `import_module_bg.wasm`: raw, gzip level 9, brotli quality 11; glue is `import_module.js` gzip 9. Cargo seconds are a clean build with every dependency.

| Build | Settings | Raw | Gzip | Brotli | Glue gzip | Cargo s | wasm-opt s |
|---|---|---:|---:|---:|---:|---:|---:|
| A | sqlparser default features; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1589692 | 564703 | 436062 | 2295 | 19.9 | 17.3 |
| B | sqlparser `std` only; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1587113 | 562156 | 434518 | 2295 | 16.1 | 16.5 |
| C | sqlparser `std` only; `opt-level = "s"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1887336 | 664060 | 499683 | 2295 | 19.4 | 21.9 |
| D | sqlparser `std` only; `opt-level = 3`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -O3` | 3026763 | 977269 | 686292 | 2295 | 32.0 | 42.6 |
| E | sqlparser `std` only; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; no `wasm-opt` | 1721409 | 530317 | 404332 | 2295 | 16.3 | none |

### Speed

One `import_sql` call (split, parse, extract, JSON summary), 2 warm-up runs then 15 timed runs, median in ms. Native is the same crate, `cargo build --release` with sqlparser's default features, as spike #306. WebAssembly is each build loaded in Bun with `initSync`. Factor B is build B over native. Every build read exactly the same counts as native on all 14 dumps.

| Dump | Bytes | Native | A | B | C | D | E | Factor B | Counts equal |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| online shop (`shop-mysql.sql`) | 3384 | 0.19 | 0.70 | 0.60 | 0.46 | 0.46 | 0.82 | 3.09 | yes |
| online shop (`shop-postgresql.sql`) | 3627 | 0.25 | 0.55 | 0.56 | 0.43 | 0.35 | 0.63 | 2.28 | yes |
| PlanetScale (`hosted-dumps/planetscale.sql`) | 1937 | 0.11 | 0.18 | 0.18 | 0.18 | 0.12 | 0.19 | 1.61 | yes |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | 7591 | 0.43 | 1.04 | 0.93 | 0.62 | 0.86 | 0.85 | 2.16 | yes |
| Neon (`hosted-dumps/neon.sql`) | 5159 | 0.24 | 0.36 | 0.38 | 0.29 | 0.34 | 0.43 | 1.57 | yes |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | 5594 | 0.26 | 0.42 | 0.47 | 0.53 | 0.28 | 0.45 | 1.84 | yes |
| Supabase (`hosted-dumps/supabase.sql`) | 7905 | 0.43 | 0.67 | 0.67 | 0.52 | 0.44 | 0.73 | 1.55 | yes |
| Sakila (`real-dumps/sakila/mysql.sql`) | 44058 | 2.24 | 3.32 | 3.26 | 2.65 | 2.34 | 3.57 | 1.45 | yes |
| Chinook (`real-dumps/chinook/mysql.sql`) | 10986 | 0.56 | 0.80 | 0.77 | 0.61 | 0.54 | 0.84 | 1.36 | yes |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | 49650 | 2.79 | 3.95 | 3.81 | 3.19 | 2.77 | 4.19 | 1.36 | yes |
| Pagila (`real-dumps/pagila/postgresql.sql`) | 134729 | 5.37 | 8.08 | 8.14 | 6.47 | 5.74 | 8.60 | 1.52 | yes |
| Chinook (`real-dumps/chinook/postgresql.sql`) | 11429 | 0.49 | 0.71 | 0.70 | 0.55 | 0.49 | 0.75 | 1.44 | yes |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | 272373 | 11.02 | 15.45 | 15.57 | 12.47 | 11.19 | 16.46 | 1.41 | yes |
| generated 1 MiB (PF-03.1 `generateSql`) | 1049883 | 71.54 | 95.82 | 94.88 | 77.00 | 69.16 | 98.70 | 1.33 | yes |

- **WebAssembly on Bun against native.** Build B takes 1.33 times native on the generated 1 MiB dump (94.88 against 71.54 ms) and 1.36 to 1.52 times on the real dumps of 10 KB and more; the smallest dumps (under 8 KB, under half a millisecond) show 1.5 to 3.1 times, where the fixed cost of a call and of copying the text in dominates. `opt-level = "s"` (C) is 1.08 times native on 1 MiB, `opt-level = 3` with `wasm-opt -O3` (D) 0.97 times. Native here is 71.54 ms against spike #306's 75.39 ms for the same work. Every build reads 1 MiB in under 100 ms, a tenth of PF-03.1's 1000 ms budget for the whole import.
- **Bun is not the browser.** Bun runs JavaScriptCore; most users import in Chrome or another V8 browser, and Firefox has its own engine, each with its own WebAssembly compiler tiers. The factor is a pointer, not a measure of Chrome (verify in the browser when the real module exists, for example in the CI performance job).
- **`recursive-protection` costs almost nothing in size**: A is 2,579 bytes raw, 2,547 gzip and 1,544 brotli larger than B, and no faster or slower (95.82 against 94.88 ms on 1 MiB).
- **Deep nesting.** Nested parentheses are stopped by sqlparser's own recursion limit (50, `DEFAULT_REMAINING_DEPTH`) on every build, native or WebAssembly, with or without `recursive-protection`: 40 levels parse, 60 and 2,000 give `recursion limit exceeded`, a normal statement error. A long chain of one operator (`1 + 1 + ...`) is not counted by that limit: natively both builds (with and without `recursive-protection`, 8 MiB main thread stack) read 100,000 terms; in WebAssembly every build, A included, dies with `RangeError: Maximum call stack size exceeded` from about 5,000 to 7,000 terms (C reached 10,000, every build failed at 100,000), and the point moves between runs (a probe run before the recorded one read 5,000 terms on B). So `recursive-protection` does not protect the WebAssembly build (`stacker` cannot grow the WebAssembly stack, which would explain it (verify)); dropping it changes nothing there. The real import worker needs its own guard: catch the `RangeError`, report the statement as failed and start a fresh module instance, or refuse expressions past a length before parsing. All 13 fixture dumps read without a crash on every build. For the native server build, whether its threads (Tokio's default worker stack is 2 MiB (verify)) survive the same chains without `recursive-protection` is not measured here.
- **`wasm-opt -Oz` makes the served file larger.** It cuts the raw file by 134,296 bytes (E against B) but B is 31,839 bytes larger gzip and 30,186 larger brotli than E, which skips it; E is about 4% slower (98.70 against 94.88 ms on 1 MiB). Whether a smaller compressed file or a smaller raw file counts depends on whether the live site compresses `.wasm` (part 3). Other `wasm-opt` settings were not tried.
- **Speed for size.** C costs 101,904 bytes more gzip (65,165 brotli) than B for 1.08 instead of 1.33 times native; D costs 415,113 more gzip (251,774 brotli) for native speed. At 95 ms per MiB the import is far inside its budget, so size wins.
- **Where the bytes go** (twiggy on build B rebuilt with names, retained sizes, which overlap): `Parser::parse_statement` retains 318,632 bytes and `parse_subexpr` 176,008; sqlparser's `Spanned::span` implementations for `Expr`, `Query`, `SetExpr` and `Statement` retain 145,970, 126,409, 117,226 and 83,780, and `Clone` of `Expr` and `Query` 93,865 and 75,214. The span and clone code is generated for the whole SQL grammar, so a smaller module would come from fewer sqlparser types reached, not from our own code (the extraction does not show in the top 15).
- **Candidate for the real `import.wasm`: build B's settings** (sqlparser `std` only, `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`), 562,156 bytes gzip and 434,518 brotli with `wasm-opt -Oz`, or 530,317 gzip and 404,332 brotli without it (E). Part 3 settles the `wasm-opt` step once it knows whether the site serves `.wasm` compressed. Either way the import module alone is about a quarter of D11's 2 MB compressed target.
