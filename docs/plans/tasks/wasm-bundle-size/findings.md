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

## Core module (part 2)

`spikes/wasm-bundle-size/core-module/`: a `core.wasm` stand-in. `model.rs` ports `packages/core-protocol/src/model.ts` to Rust types with serde derive (untagged enums for `ColumnType`, `IndexPart`, `RecordValue` and type params, `kind`-tagged `Default`), `envelope.rs` the request and response envelope, and one wasm-bindgen function, `handle_message(message_json) -> String`, keeps the open document in a `thread_local` and answers `open`, `serialize` and `stats` (step 1), `search` following `search.ts` (step 2) and `export` of PostgreSQL SQL following `write-sql.ts` and `postgresql-dialect.ts` behind a `SqlDialect` trait (step 3). Cargo features turn on one step each; step 0 is `handle_message` returning its input. Every step is built with build B's profile and measured with `wasm-opt -Oz` (as B) and without it (as E). Measured 2026-12-12 on the owner's laptop with rustc 1.100.1, wasm-bindgen 0.2.130, wasm-opt version 132, twiggy 0.8.0, serde 1.0.230, serde_json 1.0.157, Bun 1.4.2. Copied from `spikes/wasm-bundle-size/results/core-module.md`.

Each step's `wasm-opt` build was loaded in Bun and checked against the TypeScript core: `every-field.dbts.json` and `blog.dbts.json` open, count and round trip (the serialized JSON equals the input as values), 7 searches (fuzzy, contains, qualified; 36 matches) equal `searchDocument`, and the PostgreSQL export of both files, with default options and with records, drops, a transaction and no comments, equals `sqlExporter` byte for byte. All 15 checks pass. Where the port differs from the TypeScript (search counts characters where TypeScript counts UTF-16 code units, and sorts names by code point where TypeScript uses `localeCompare`), the fixtures give the same results. After opening a file the module's memory is 1,245,184 bytes (19 pages of 64 KiB).

### WASM steps

Added is the gzip over the step before.

| Step | Adds | wasm-opt raw | wasm-opt gzip | wasm-opt brotli | no wasm-opt raw | no wasm-opt gzip | no wasm-opt brotli | Added gzip (wasm-opt) | Added gzip (no wasm-opt) | Glue gzip |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | empty: `handle_message` returns its input | 14,757 | 6,687 | 5,768 | 16,170 | 7,190 | 6,191 |  |  | 2,164 |
| 1 | model and envelope: `open`, `serialize`, `stats` | 282,799 | 105,758 | 82,934 | 314,262 | 92,931 | 75,792 | 99,071 | 85,741 | 2,164 |
| 2 | search | 315,258 | 120,798 | 95,445 | 349,898 | 107,539 | 88,113 | 15,040 | 14,608 | 2,164 |
| 3 | PostgreSQL export | 355,446 | 137,721 | 109,303 | 393,570 | 123,148 | 100,528 | 16,923 | 15,609 | 2,164 |

### TypeScript counterparts

`Bun.build` with `minify: true`, `target: "browser"`; gzip 9. Step 1 is the open path as data: `readDiagramFile` and `writeDiagramFile` from `@dbtablesketch/file-format` and the counts, in a small entry that answers the same requests as the stand-in. The plan asked for the open and stats path of `core-state.ts` and `requests/session-requests.ts`; those two files pull in almost the whole core (`core-state.ts` imports render data, validation and history, `session-requests.ts` the importers), 78,530 bytes gzip against 79,274 for the whole core without `import/`, so they are listed but the estimate uses the narrow step 1. TypeScript step 1 is 158 KB of its 166 KB minified in ajv, its dependencies, ajv-formats and the file format's JSON Schema; the Rust stand-in checks the same shapes through its serde types instead (but not patterns such as UUIDs and colors). The whole core without `import/` replaces each `import/` module with a stub that exports the same names.

| Bundle | Step | Minified | Gzip |
|---|---:|---:|---:|
| step 1: open, stats, serialize (file-format read and write) | 1 | 165,761 | 48,732 |
| step 1 as the core wires it (core-state.ts and session-requests.ts) | 1 | 270,352 | 78,530 |
| step 2: step 1 and search | 2 | 167,630 | 49,479 |
| step 3: step 2 and PostgreSQL export | 3 | 177,627 | 52,974 |
| whole TypeScript core without import/ |  | 270,696 | 79,274 |
| whole TypeScript core with import/ |  | 304,883 | 89,562 |

### Fixed cost

- **Step 0, the runtime and the boundary**: 7,190 bytes gzip and 6,191 brotli without `wasm-opt` (6,687 and 5,768 with it), plus 2,164 bytes gzip of glue (`core_module.js`). Nothing to save there.
- **Step 1, model and envelope**: the protocol's types with serde, `open`, `serialize` and `stats` add 85,741 bytes gzip without `wasm-opt` (99,071 with it): 92,931 gzip and 75,792 brotli in total (E), 105,758 and 82,934 (B). This is the floor of any core that reads and writes the document as JSON, before a single feature.
- **`wasm-opt -Oz` again makes the served file larger** at every step but the empty one: step 3 is 14,573 bytes larger gzip (137,721 against 123,148) and 8,775 larger brotli (109,303 against 100,528), while 38,124 bytes smaller raw (355,446 against 393,570). The same as part 1 on the import module.

### What serde and serde_json cost

Step 3 rebuilt with names and read with twiggy (shallow bytes, each item counted once; percent of the served bytes):

| Crate | Shallow bytes | Percent |
|---|---:|---:|
| debug names (not served) | 142,084 | not served |
| serde and serde_json, instantiated for our types (derived impls) | 122,798 | 34.56 |
| core_module (our code, with what it inlines) | 77,532 | 21.82 |
| std, core and alloc | 63,959 | 18.00 |
| serde and serde_json (parser, writer, `Value`, number formatting) | 48,549 | 13.66 |
| data segments (strings, tables) | 32,886 | 9.25 |
| other (glue shims, tables, unnamed code) | 9,606 | 2.70 |
| wasm_bindgen | 5 | 0.00 |

- **Serialization is about half of the module.** The derived `Deserialize` and `Serialize` code for our types, with serde_json's deserializer instantiated for each of them, is 122,798 bytes (34.56%) and the rest of serde and serde_json (the parser, writer, `Value`, error and number formatting code, including the zmij and itoa crates) 48,549 (13.66%): 171,347 bytes, 48.22% of step 3. If it compresses like the rest of the file that is roughly 59,000 bytes gzip of step 3 without `wasm-opt` (48.22% of 123,148); an estimate by share, not a measure. The largest single items are the `SchemaSection` visitor (85,894 bytes retained) and the `Vec<Table>` visitor (51,910): the untagged and internally tagged enums (`ColumnType`, `IndexPart`, `RecordValue`, `Default`) buffer their input before they choose a variant, which costs code for every place they appear.
- **Every protocol type adds derived code.** The TypeScript types are erased and cost nothing; in Rust each request payload, result, operation and render data type the real core reads or writes brings its own derived impls. That cost grows with the protocol, not with the features' logic, and is the main reason the estimate below is rough.
- **Both modules carry their own copy.** `import.wasm` (part 1) links serde_json too, for its JSON summary. The generic part of serde_json here is 48,549 bytes raw (13.66%, roughly 16,800 bytes gzip by share); a separate `import.wasm` repeats at most that much plus its own derived impls, since each module is linked on its own. The real copy in `import.wasm` was not measured; sharing one copy would need one module or a shared WebAssembly library, which wasm-bindgen does not offer (verify).
- Smaller levers, not tried: fewer untagged enums (a tag in the wire format, or a hand-written `Deserialize` for the hot types), `serde_json::from_slice` with borrowed strings, or a smaller JSON crate; and `f64` formatting (`<f64 as Display>::fmt`, 18,372 bytes retained) could be replaced where the protocol only writes whole numbers.

### Estimate of the whole core.wasm

The WASM bytes a feature step added divided by the gzip bytes its TypeScript counterpart added: search 747 bytes of TypeScript gzip, export 3,495. The whole `core.wasm` is WASM step 1 plus the rest of the TypeScript core (79,274 for the whole core without `import/`, minus 48,732 for TypeScript step 1, so 30,542) times the ratio; low with the smaller ratio, high with the larger.

| WASM build | Served as | Step 1 | Search adds | Ratio | Export adds | Ratio | Low: step 1 + rest x low ratio | High: step 1 + rest x high ratio | With import.wasm, low | With import.wasm, high | Share of 2 MB, high |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| wasm-opt -Oz (B) | gzip | 105,758 | 15,040 | 20.134 | 16,923 | 4.842 | 253,644 | 720,687 | 815,800 | 1,282,843 | 64.1% |
| wasm-opt -Oz (B) | brotli | 82,934 | 12,511 | 16.748 | 13,858 | 3.965 | 204,036 | 594,461 | 638,554 | 1,028,979 | 51.4% |
| no wasm-opt (E) | gzip | 92,931 | 14,608 | 19.556 | 15,609 | 4.466 | 229,334 | 690,197 | 759,651 | 1,220,514 | 61.0% |
| no wasm-opt (E) | brotli | 75,792 | 12,321 | 16.494 | 12,415 | 3.552 | 184,284 | 579,551 | 588,616 | 983,883 | 49.2% |

For example, without `wasm-opt` and gzip: search ratio 14,608 / 747 = 19.556, export ratio 15,609 / 3,495 = 4.466; low 92,931 + 30,542 x 4.466 = 229,334, high 92,931 + 30,542 x 19.556 = 690,197. Every row's arithmetic is in the results file.

**How rough this is.** Very. The two ratios differ by four times, and both rest on small TypeScript differences (747 and 3,495 bytes gzip). The search step's ratio is inflated by one-time costs it is the first to reach: `f64` formatting, `to_lowercase` with its Unicode tables and `HashMap`; export reuses them, so its ratio is closer to what further logic costs. Against that, the rest of the core (operations, history, validation, layout, render data, DBML, the dialect conversions and the type catalog) brings many protocol types, and each brings derived serde code the TypeScript core does not pay for, which pushes toward the high end. Take the range, not a point: about 230 to 690 KB gzip, 184 to 580 KB brotli for `core.wasm` without `wasm-opt`.

### Against D11's 2 MB target

With part 1's `import.wasm` (build E, 530,317 gzip and 404,332 brotli without `wasm-opt`; build B, 562,156 and 434,518 with it), the two modules together, from the table above:

| Build | Gzip, low to high | Share of 2 MB | Brotli, low to high | Share of 2 MB |
|---|---:|---:|---:|---:|
| no `wasm-opt` (E) | 759,651 to 1,220,514 | 38.0% to 61.0% | 588,616 to 983,883 | 29.4% to 49.2% |
| `wasm-opt -Oz` (B) | 815,800 to 1,282,843 | 40.8% to 64.1% | 638,554 to 1,028,979 | 31.9% to 51.4% |

Even the high estimate, gzip with `wasm-opt`, stays at about two thirds of the 2 MB target, and brotli at about half. The startup cost is `core.wasm` alone, about 230 to 690 KB gzip (184 to 580 KB brotli) plus 2 KB of glue; `import.wasm` (about 400 to 560 KB compressed) is the larger of the two modules unless the core lands at the high end. Part 3 judges the split boundary and the budgets from these numbers.
