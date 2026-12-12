# Core module (`core.wasm` stand-in)

Written by `spikes/wasm-bundle-size/measure-core-module.ts` and `measure-typescript-core.ts`; rewritten on every run. The module is `core-module/`: the protocol's model types (serde derive), the message envelope and one wasm-bindgen function, `handle_message(message_json)`, that answers `open`, `serialize` and `stats` (step 1), `search` (step 2) and `export` of PostgreSQL SQL (step 3), with the document kept in WebAssembly memory.

## WASM steps

Measured 2026-12-12. Bytes of `core_module_bg.wasm` as served: raw, gzip level 9, brotli quality 11. Every step is built with build B's Cargo profile (`opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`), then wasm-bindgen `--target web`; "wasm-opt" adds `wasm-opt -Oz` with rustc's feature flags (build B), "no wasm-opt" is the wasm-bindgen output (build E). Glue is `core_module.js` gzip 9. Added is the gzip over the step before.

| Step | Adds | Features | wasm-opt raw | wasm-opt gzip | wasm-opt brotli | no wasm-opt raw | no wasm-opt gzip | no wasm-opt brotli | Added gzip (wasm-opt) | Added gzip (no wasm-opt) | Glue gzip | Cargo s |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | empty: `handle_message` returns its input | none | 14,757 | 6,687 | 5,768 | 16,170 | 7,190 | 6,191 |  |  | 2,164 | 0.2 |
| 1 | model and envelope: `open`, `serialize`, `stats` | `steps-open` | 282,799 | 105,758 | 82,934 | 314,262 | 92,931 | 75,792 | 99,071 | 85,741 | 2,164 | 0.0 |
| 2 | search | `steps-search` | 315,258 | 120,798 | 95,445 | 349,898 | 107,539 | 88,113 | 15,040 | 14,608 | 2,164 | 0.0 |
| 3 | PostgreSQL export | `steps-export` | 355,446 | 137,721 | 109,303 | 393,570 | 123,148 | 100,528 | 16,923 | 15,609 | 2,164 | 0.0 |

Tools:

- rustc: rustc 1.100.1 (20ddd0171 2026-11-25)
- Rust target: wasm32-unknown-unknown
- wasm-bindgen (crate and CLI): 0.2.130, CLI wasm-bindgen 0.2.130
- wasm-opt: wasm-opt version 132 (version_132) (npm binaryen 132.0.0, run as `bun node_modules/binaryen/bin/wasm-opt`)
- twiggy: twiggy-opt 0.8.0
- serde: 1.0.230
- serde_json: 1.0.157
- Bun: 1.4.2

## Checks

Each step's `wasm-opt` build loaded in Bun with `initSync` and driven through `handle_message`.

| Check | Result | Detail |
|---|---|---|
| step 0: echo | pass | `handle_message` returns its input |
| step 1: open, stats and round trip of `every-field.dbts.json` | pass | stats 4 tables, 13 columns, 3 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 1: open, stats and round trip of `blog.dbts.json` | pass | stats 2 tables, 4 columns, 1 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 2: open, stats and round trip of `every-field.dbts.json` | pass | stats 4 tables, 13 columns, 3 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 2: search on `every-field.dbts.json` equals the TypeScript core | pass | 7 queries, 28 matches, all equal |
| step 2: open, stats and round trip of `blog.dbts.json` | pass | stats 2 tables, 4 columns, 1 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 2: search on `blog.dbts.json` equals the TypeScript core | pass | 7 queries, 8 matches, all equal |
| step 3: open, stats and round trip of `every-field.dbts.json` | pass | stats 4 tables, 13 columns, 3 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 3: search on `every-field.dbts.json` equals the TypeScript core | pass | 7 queries, 28 matches, all equal |
| step 3: PostgreSQL export of `every-field.dbts.json`, default options, equals the TypeScript exporter | pass | 1753 characters, `Shop- every field.sql` |
| step 3: PostgreSQL export of `every-field.dbts.json`, records, drops, transaction, no comments, equals the TypeScript exporter | pass | 1925 characters, `Shop- every field.sql` |
| step 3: open, stats and round trip of `blog.dbts.json` | pass | stats 2 tables, 4 columns, 1 relationships, 1245184 bytes of WASM memory; serialized JSON equals the input as values |
| step 3: search on `blog.dbts.json` equals the TypeScript core | pass | 7 queries, 8 matches, all equal |
| step 3: PostgreSQL export of `blog.dbts.json`, default options, equals the TypeScript exporter | pass | 474 characters, `Blog.sql` |
| step 3: PostgreSQL export of `blog.dbts.json`, records, drops, transaction, no comments, equals the TypeScript exporter | pass | 535 characters, `Blog.sql` |

## Where the bytes go (step 3)

Step 3 rebuilt with names (`strip = false`, `wasm-opt -Oz --debuginfo`), read with twiggy.

Shallow bytes by owner, each item counted once (`crateOf` in `measure-core-module.ts`): an item whose name mentions serde, serde_json or their number formatting crates (zmij, itoa, ryu) is serialization code, split by whether it is instantiated for one of our types; then our crate, wasm_bindgen, the standard library and data segments. Percent is of the served bytes (the debug names exist only in this build):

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

Top 15 by retained size (retained sizes overlap):

| Item | Retained bytes | Percent |
|---|---:|---:|
| `export "handle_message"` | 263,251 | 52.92 |
| `handle_message multivalue shim` | 263,233 | 52.92 |
| `<std::thread::local::LocalKey<core::cell::RefCell<core_module::core_state::CoreState>>>::with::<<std::thread::local::LocalKey<core::cell::RefCell<core_module::core_state::CoreState>>>::with_borrow_mut<core_module::core_state::handle_message` | 229,962 | 46.23 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_struct::<<core_module::model::SchemaSection as serde_core::de::Deserialize>::deserialize::__Visitor>` | 85,894 | 17.27 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_seq::<<alloc::vec::Vec<_> as serde_core::de::Deserialize>::deserialize::VecVisitor<core_module::model::Table>>` | 51,910 | 10.44 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_struct::<<core_module::model::Layout as serde_core::de::Deserialize>::deserialize::__Visitor>` | 27,710 | 5.57 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_seq::<<alloc::vec::Vec<_> as serde_core::de::Deserialize>::deserialize::VecVisitor<core_module::model::Column>>` | 21,540 | 4.33 |
| `<f64 as core::fmt::Display>::fmt` | 18,372 | 3.69 |
| `<core::option::Option<core_module::model::Default> as serde_core::de::Deserialize>::deserialize::<&mut serde_json::de::Deserializer<serde_json::read::StrRead>>` | 15,380 | 3.09 |
| `<core_module::sql_export::SqlWriter>::write` | 14,892 | 2.99 |
| `table[0]` | 14,518 | 2.92 |
| `elem[0]` | 14,512 | 2.92 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_seq::<<alloc::vec::Vec<_> as serde_core::de::Deserialize>::deserialize::VecVisitor<core_module::model::Index>>` | 13,552 | 2.72 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_seq::<<alloc::vec::Vec<_> as serde_core::de::Deserialize>::deserialize::VecVisitor<core_module::model::Relationship>>` | 10,472 | 2.11 |
| `<&mut serde_json::de::Deserializer<serde_json::read::StrRead> as serde_core::de::Deserializer>::deserialize_map::<<alloc::collections::btree::map::BTreeMap<_, _> as serde_core::de::Deserialize>::deserialize::MapVisitor<alloc::string::String` | 10,321 | 2.07 |

## TypeScript bundles

Measured 2026-12-12 with `Bun.build` (`minify: true`, `target: "browser"`, one ES module), Bun 1.4.2; gzip level 9 of the minified output.

| Bundle | Step | Files | Minified | Gzip | Note |
|---|---:|---|---:|---:|---|
| step 1: open, stats, serialize (file-format read and write) | 1 | `packages/file-format/src/index.ts` (`readDiagramFile`, `writeDiagramFile`), `PROTOCOL_VERSION`, the counts | 165,761 | 48,732 | 109 files; minified bytes by area: ajv 117,559, ajv's dependencies 20,133, file-format schema JSON 10,863, ajv-formats 10,149, file-format code 5,608, other 789, core-protocol 9 |
| step 1 as the core wires it (core-state.ts and session-requests.ts) | 1 | `apps/web/src/lib/core/ts-core/core-state.ts`, `apps/web/src/lib/core/ts-core/requests/session-requests.ts` | 270,352 | 78,530 | 168 files; minified bytes by area: ajv 117,770, ts-core/import 33,168, ts-core/operations 27,251, ts-core (other files) 22,847, ajv's dependencies 20,148, file-format schema JSON 10,863, ajv-formats 10,149, ts-core/validation 8,796, ts-core/type-catalog 7,570, file-format code 5,618, ts-core/dialect-conversion 4,995, core-protocol 508 |
| step 2: step 1 and search | 2 | step 1 and `apps/web/src/lib/core/ts-core/search.ts` | 167,630 | 49,479 | 111 files; minified bytes by area: ajv 117,559, ajv's dependencies 20,133, file-format schema JSON 10,863, ajv-formats 10,149, file-format code 5,608, ts-core (other files) 1,807, other 851, core-protocol 9 |
| step 3: step 2 and PostgreSQL export | 3 | step 2 and `apps/web/src/lib/core/ts-core/export/sql/write-sql.ts`, `apps/web/src/lib/core/ts-core/export/sql/postgresql-dialect.ts`, `apps/web/src/lib/core/ts-core/export/export-file-name.ts` | 177,627 | 52,974 | 115 files; minified bytes by area: ajv 117,559, ajv's dependencies 20,133, file-format schema JSON 10,863, ajv-formats 10,149, ts-core/export 8,509, file-format code 6,124, ts-core (other files) 2,250, other 1,380, core-protocol 9 |
| whole TypeScript core without import/ |  | `apps/web/src/lib/core/ts-core/index.ts`, every `import/` module replaced by a stub | 270,696 | 79,274 | 180 files; minified bytes by area: ajv 117,820, ts-core (other files) 35,721, ts-core/operations 27,248, ajv's dependencies 20,165, ts-core/export 11,744, file-format schema JSON 10,863, ajv-formats 10,149, ts-core/validation 8,795, ts-core/type-catalog 7,683, file-format code 6,156, ts-core/dialect-conversion 4,995, ts-core/dbml 3,750, app lib (outside ts-core) 3,275, core-protocol 1,602, ts-core/import 72 |
| whole TypeScript core with import/ |  | `apps/web/src/lib/core/ts-core/index.ts` | 304,883 | 89,562 | 189 files; minified bytes by area: ajv 117,820, ts-core (other files) 36,812, ts-core/import 33,168, ts-core/operations 27,248, ajv's dependencies 20,165, ts-core/export 11,744, file-format schema JSON 10,863, ajv-formats 10,149, ts-core/validation 8,795, ts-core/type-catalog 7,683, file-format code 6,156, ts-core/dialect-conversion 4,995, ts-core/dbml 3,750, app lib (outside ts-core) 3,275, core-protocol 1,602 |

## Estimate of the whole core.wasm

For each feature step, the WASM bytes it added divided by the gzip bytes its TypeScript counterpart added gives a ratio. The whole `core.wasm` is then estimated as WASM step 1 plus the rest of the TypeScript core (the whole core without `import/`, minus TypeScript step 1) times the ratio; the low estimate takes the smaller of the two ratios, the high one the larger.

TypeScript (gzip): step 1 48,732, step 2 49,479 (search adds 747), step 3 52,974 (export adds 3,495), whole core without `import/` 79,274, so the rest is 79,274 - 48,732 = 30,542.

| WASM build | Served as | Step 1 | Search adds | Ratio | Export adds | Ratio | Low: step 1 + rest x low ratio | High: step 1 + rest x high ratio | With import.wasm, low | With import.wasm, high | Share of 2 MB, high |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| wasm-opt -Oz (B) | gzip | 105,758 | 15,040 | 20.134 | 16,923 | 4.842 | 253,644 | 720,687 | 815,800 | 1,282,843 | 64.1% |
| wasm-opt -Oz (B) | brotli | 82,934 | 12,511 | 16.748 | 13,858 | 3.965 | 204,036 | 594,461 | 638,554 | 1,028,979 | 51.4% |
| no wasm-opt (E) | gzip | 92,931 | 14,608 | 19.556 | 15,609 | 4.466 | 229,334 | 690,197 | 759,651 | 1,220,514 | 61.0% |
| no wasm-opt (E) | brotli | 75,792 | 12,321 | 16.494 | 12,415 | 3.552 | 184,284 | 579,551 | 588,616 | 983,883 | 49.2% |

Arithmetic:

- wasm-opt -Oz (B), gzip: search ratio 15,040 / 747 = 20.134, export ratio 16,923 / 3,495 = 4.842; low 105,758 + 30,542 x 4.842 = 253,644, high 105,758 + 30,542 x 20.134 = 720,687; with import.wasm (B, 562,156): 815,800 to 1,282,843 of the 2,000,000 target.
- wasm-opt -Oz (B), brotli: search ratio 12,511 / 747 = 16.748, export ratio 13,858 / 3,495 = 3.965; low 82,934 + 30,542 x 3.965 = 204,036, high 82,934 + 30,542 x 16.748 = 594,461; with import.wasm (B, 434,518): 638,554 to 1,028,979 of the 2,000,000 target.
- no wasm-opt (E), gzip: search ratio 14,608 / 747 = 19.556, export ratio 15,609 / 3,495 = 4.466; low 92,931 + 30,542 x 4.466 = 229,334, high 92,931 + 30,542 x 19.556 = 690,197; with import.wasm (E, 530,317): 759,651 to 1,220,514 of the 2,000,000 target.
- no wasm-opt (E), brotli: search ratio 12,321 / 747 = 16.494, export ratio 12,415 / 3,495 = 3.552; low 75,792 + 30,542 x 3.552 = 184,284, high 75,792 + 30,542 x 16.494 = 579,551; with import.wasm (E, 404,332): 588,616 to 983,883 of the 2,000,000 target.

import.wasm (part 1, `results/import-module.md`): B 562,156 gzip, 434,518 brotli; E 530,317 gzip, 404,332 brotli. The 2 MB target is taken as 2,000,000 bytes.
