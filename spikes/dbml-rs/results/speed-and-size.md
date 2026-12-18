# Speed and size (part 2)

Measured 2026-12-19 on the owner's laptop (Apple M3), rustc 1.100.1, Bun 1.4.2,
wasm-bindgen 0.2.130 (crate and CLI, the CLI from `scripts/ci/install-wasm-bindgen.ts`),
`dbml-rs` 1.0.1, `logos` 0.16.2, `rowan` 0.17.0.

How to run it again (then `cargo clean` in `spikes/dbml-rs/` and in `spikes/dbml-rs/wasm-size/`):

```
cd spikes/dbml-rs
cargo run --release --bin measure-parse-speed -- ~/prefetch/dbtablesketch/dbml-rs-spike/generated
bun scripts/measure-wasm-size.ts <wasm-bindgen binary> ~/prefetch/dbtablesketch/dbml-rs-spike/generated ~/prefetch/dbtablesketch/dbml-rs-spike/wasm
```

## Generated DBML

`src/bin/measure-parse-speed.rs` writes DBML in our writer's shape: a Project, one enum, and per
table a comment line, `headercolor`, 11 columns (pk with increment, `varchar(255)` with a note,
unique, an enum column, `decimal(12,2)` with a default, int, boolean, `timestamp` with an
expression default, an inline `ref` to the table before it, `owner_id`, text), an `Indexes`
block (a composite unique index with a name, a single index) and a table `Note`; then one named
`Ref` per table with `delete` and `update` settings, a `TableGroup` with a color and a note per
50 tables and a nameless sticky note per 100 tables. Only forms `dbml-rs` reads (part 1):
`decimal(12,2)` without the space, no escapes, no exponents, nameless sticky notes. Every file
passes `parse_dbml` and reads every table.

| Tables | Bytes | Lines | Refs (inline plus named) |
|---:|---:|---:|---:|
| 500 | 346,736 | 12,072 | 998 |
| 1,000 | 693,634 | 24,132 | 1,998 |
| 2,000 | 1,389,434 | 48,252 | 3,998 |

1,000 tables is one more point than the plan asked for, to see how the time grows.

## Native parse time

`cargo run --release` (the default `release` profile), median of 10 timed runs after 2 warm-up
runs, milliseconds. Grammar is `parse_dbml_unchecked`; grammar plus checker is `parse_dbml`.

| Tables | Grammar median | Grammar min to max | Grammar plus checker median | Grammar plus checker min to max |
|---:|---:|---:|---:|---:|
| 500 | 24.24 | 16.61 to 33.83 | 263.33 | 252.14 to 318.07 |
| 1,000 | 35.08 | 33.06 to 52.03 | 1,289.03 | 967.17 to 1,705.55 |
| 2,000 | 66.17 | 63.03 to 69.40 | 3,784.32 | 3,687.41 to 3,866.46 |

An earlier run of the 500 and 2,000 rows alone gave 16.23 and 64.68 (grammar) and 269.87 and
3,755.09 (with checker).

The grammar grows with the size (about 48 ms per MiB). The checker grows with the square of the
relationship count: at `analyzer/mod.rs:402` it compares every ref with every other ref
(`occupy_same_column`) and runs `validate_ref_type` against the tables for each, so doubling the
tables multiplies its time by about 3 to 5.

## WebAssembly size

`wasm-size/`: one wasm-bindgen function, `summarize_dbml(source) -> String`, built four ways
with the `wasm-release` profile of D10 and D11 (inherits `release`, `opt-level = "z"`, `lto`,
`codegen-units = 1`, `panic = "abort"`, `strip`), target `wasm32-unknown-unknown`, wasm-bindgen
`--target web`, no `wasm-opt` (spike #307). Bytes of `dbml_rs_wasm_size_bg.wasm`: raw, gzip
level 9, brotli quality 11; added is against the build without `dbml-rs`.

| Build | Raw | Gzip | Brotli | Glue gzip | Raw added | Gzip added | Brotli added |
|---|---:|---:|---:|---:|---:|---:|---:|
| without `dbml-rs` (wasm-bindgen and string passing only) | 16,608 | 7,227 | 6,138 | 2,207 | 0 | 0 | 0 |
| `parse_dbml_unchecked` (grammar) | 221,430 | 82,031 | 69,200 | 2,207 | 204,822 | 74,804 | 63,062 |
| `parse_dbml` (grammar and checker) | 291,053 | 108,973 | 91,127 | 2,207 | 274,445 | 101,746 | 84,989 |
| `logos` and `rowan`: lossless tokens and brace-block tree, no `dbml-rs` | 51,908 | 20,514 | 17,598 | 2,207 | 35,300 | 13,287 | 11,460 |

- `pest_stack_guard`, `stacker` and `psm` are not in the WebAssembly build: `dbml-rs` uses `pest`
  with `default-features = false` (no `std`), and only the host-side `pest_derive` pulls them.
  Part 1's spike pulled them through its own direct `pest` dependency with default features.
  The build needs nothing beyond the pinned toolchain.
- wasm-bindgen warns that `strip = true` removes the `target_features` section; the same holds
  for the real modules (spike #307) and changes nothing here.
- The fourth build is not a DBML parser: `src/lossless_tokens.rs` lexes every DBML token
  (whitespace and both comment forms included) with `logos` and builds a `rowan` tree with a
  node per brace pair, then checks that the tree's text equals the source. It measures what
  the two libraries cost, the floor of a lossless parser of our own; the grammar, the typed
  AST, the checks and the mapping to the model come on top.

The real modules in CI on `da63036` (`docs/plans/archive/rust-core-wasm/README.md`, Handoff):
`core.wasm` 325,601 gzip against its budget of 360,000 (34,399 left), `import.wasm` 672,878
against 750,000 (77,122 left), total 998,479 against 1,100,000 (101,521 left).

## WebAssembly parse time

Each build loaded in Bun with `initSync`, `summarize_dbml` on the generated files, median of 10
timed runs after 2 warm-up runs, milliseconds. The time includes copying the text in.

| Build | Tables | Result | Median | Min to max |
|---|---:|---|---:|---:|
| `parse_dbml_unchecked` | 500 | tables 500 | 26.92 | 25.76 to 45.64 |
| `parse_dbml_unchecked` | 1,000 | tables 1000 | 51.65 | 50.27 to 52.62 |
| `parse_dbml_unchecked` | 2,000 | tables 2000 | 100.37 | 99.77 to 102.23 |
| `parse_dbml` | 500 | tables 500 | 159.45 | 156.71 to 164.27 |
| `parse_dbml` | 1,000 | tables 1000 | 578.59 | 567.31 to 598.38 |
| `parse_dbml` | 2,000 | tables 2000 | 2,161.62 | 2,148.91 to 2,222.89 |
| `logos` and `rowan` | 500 | tokens 103740, blocks 1017, lossless | 4.92 | 4.85 to 4.93 |
| `logos` and `rowan` | 1,000 | tokens 207480, blocks 2032, lossless | 9.82 | 9.72 to 10.08 |
| `logos` and `rowan` | 2,000 | tokens 414960, blocks 4062, lossless | 19.62 | 19.41 to 21.77 |

- The grammar in WebAssembly is about 1.5 times native (100 against 66 ms on 2,000 tables), in
  line with spike #307's 1.33 to 1.52 for sqlparser.
- The checker ran faster in WebAssembly than natively (2.16 s against 3.78 s on 2,000 tables);
  not chased (the allocators differ). Either way it is seconds and quadratic.
- Bun runs JavaScriptCore, not V8; the factors are pointers, not Chrome's numbers (spike #307).
- Checker panic: `fixtures/column-default-string.dbml` (`varchar [default: 'new']`, part 1)
  in the checked build throws `RuntimeError: Unreachable code should not be executed` (a trap,
  `panic = "abort"`). The next call on the same instance returned a result, but after a trap
  the instance's state is not to be trusted; D11 replaces the instance instead.
