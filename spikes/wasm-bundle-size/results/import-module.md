# Import module

Written by `spikes/wasm-bundle-size/build-and-measure.ts` and `time-import.ts`; rewritten on every run. The module is `import-module/`: spike #306's statement splitter and extraction on sqlparser 0.64.0 behind one wasm-bindgen function, `import_sql(text, dialect_name)`, returning a JSON summary.

## Sizes

Measured 2026-12-12 by `bun spikes/wasm-bundle-size/build-and-measure.ts`. Each build is a clean `cargo build --release --target wasm32-unknown-unknown --lib` in its own target folder, then `wasm-bindgen --target web`, then `wasm-opt` where the settings name it. Bytes of `import_module_bg.wasm` as served: raw, gzip level 9 (`Bun.gzipSync`), brotli quality 11 (`brotliCompressSync`). Glue is `import_module.js` (gzip 9). Cargo time is the clean build of the module and every dependency; wasm-opt time apart.

| Build | Settings | Raw | Gzip | Brotli | Glue gzip | Cargo s | wasm-opt s |
|---|---|---:|---:|---:|---:|---:|---:|
| A | sqlparser default features; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1589692 | 564703 | 436062 | 2295 | 19.9 | 17.3 |
| B | sqlparser `std` only; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1587113 | 562156 | 434518 | 2295 | 16.1 | 16.5 |
| C | sqlparser `std` only; `opt-level = "s"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -Oz` | 1887336 | 664060 | 499683 | 2295 | 19.4 | 21.9 |
| D | sqlparser `std` only; `opt-level = 3`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; `wasm-opt -O3` | 3026763 | 977269 | 686292 | 2295 | 32.0 | 42.6 |
| E | sqlparser `std` only; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`; no `wasm-opt` | 1721409 | 530317 | 404332 | 2295 | 16.3 | none |

### Largest items of build B (twiggy, retained size)

Build B rebuilt with `strip = false` and `wasm-opt -Oz -g` so function names stay; the code is the same as B, the name section is extra and not counted in B's sizes above. `twiggy top --retained -n 15`.

| Item | Retained bytes | Retained % |
|---|---:|---:|
| `"function names" subsection` | 595068 | 27.27 |
| `export "import_sql"` | 409025 | 18.74 |
| `import_sql multivalue shim` | 409011 | 18.74 |
| `import_module[71eda798571204d7]::summarize_import` | 392061 | 17.96 |
| `table[0]` | 359882 | 16.49 |
| `elem[0]` | 359876 | 16.49 |
| `<sqlparser[95729f6bd2f4ad00]::parser::Parser>::parse_statement` | 318632 | 14.60 |
| `<sqlparser[95729f6bd2f4ad00]::parser::Parser>::parse_subexpr` | 176008 | 8.06 |
| `<sqlparser[95729f6bd2f4ad00]::ast::Expr as sqlparser[95729f6bd2f4ad00]::ast::spans::Spanned>::span` | 145970 | 6.69 |
| `<sqlparser[95729f6bd2f4ad00]::ast::query::Query as sqlparser[95729f6bd2f4ad00]::ast::spans::Spanned>::span` | 126409 | 5.79 |
| `<sqlparser[95729f6bd2f4ad00]::ast::query::SetExpr as sqlparser[95729f6bd2f4ad00]::ast::spans::Spanned>::span` | 117226 | 5.37 |
| `<sqlparser[95729f6bd2f4ad00]::ast::Expr as core[6a51abefd5362b2]::clone::Clone>::clone` | 93865 | 4.30 |
| `<sqlparser[95729f6bd2f4ad00]::ast::Statement as sqlparser[95729f6bd2f4ad00]::ast::spans::Spanned>::span` | 83780 | 3.84 |
| `<alloc[e55a19737d9c830c]::boxed::Box<sqlparser[95729f6bd2f4ad00]::ast::query::Query> as core[6a51abefd5362b2]::clone::Clone>::clone` | 75314 | 3.45 |
| `<sqlparser[95729f6bd2f4ad00]::ast::query::Query as core[6a51abefd5362b2]::clone::Clone>::clone` | 75214 | 3.45 |

### Tool versions

- rustc: rustc 1.100.1 (20ddd0171 2026-11-25)
- Rust target: wasm32-unknown-unknown
- wasm-bindgen (crate and CLI): 0.2.130, CLI wasm-bindgen 0.2.130
- wasm-opt: wasm-opt version 132 (version_132) (npm binaryen 132.0.0, run as `bun node_modules/binaryen/bin/wasm-opt`)
- twiggy: twiggy-opt 0.8.0
- sqlparser: 0.64.0
- serde_json: 1.0.157
- Bun: 1.4.2

## Speed

Measured 2026-12-12 by `bun spikes/wasm-bundle-size/time-import.ts`. Each run is one `import_sql` call (split, parse every statement, extract, JSON summary): 2 warm-up runs, then 15 timed runs, median shown (slowest in the second table). Native is `cargo build --release` of the same crate with sqlparser's default features (as spike #306), timed in Rust with `Instant`. WebAssembly is each build's `pkg/<build>` loaded in Bun with `initSync` and timed with `performance.now()`, the text crossing the boundary included. Factor is build B's median over native.

Generated 1 MiB dump: the TypeScript port of `generate_sql` wrote 1049883 bytes, equal byte for byte to spike #306's Rust `generate_sql`, with 673 tables; the import read 673 tables and 672 relationships.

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

Slowest run, ms:

| Dump | Native | A | B | C | D | E |
|---|---:|---:|---:|---:|---:|---:|
| online shop (`shop-mysql.sql`) | 0.24 | 2.00 | 1.35 | 1.19 | 2.04 | 2.35 |
| online shop (`shop-postgresql.sql`) | 0.26 | 1.39 | 1.13 | 1.11 | 0.89 | 1.34 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | 0.12 | 0.23 | 0.25 | 0.40 | 0.19 | 0.90 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | 0.44 | 2.60 | 2.17 | 1.51 | 1.67 | 2.38 |
| Neon (`hosted-dumps/neon.sql`) | 0.25 | 0.50 | 0.64 | 0.36 | 0.48 | 0.64 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | 0.27 | 0.61 | 0.95 | 1.46 | 1.10 | 0.69 |
| Supabase (`hosted-dumps/supabase.sql`) | 0.46 | 0.80 | 0.78 | 0.64 | 0.49 | 0.81 |
| Sakila (`real-dumps/sakila/mysql.sql`) | 2.34 | 3.56 | 3.73 | 3.03 | 2.58 | 3.90 |
| Chinook (`real-dumps/chinook/mysql.sql`) | 0.57 | 0.96 | 0.81 | 0.65 | 0.56 | 0.97 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | 2.87 | 4.13 | 4.11 | 3.53 | 2.92 | 4.40 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | 5.42 | 8.52 | 8.43 | 6.96 | 7.55 | 9.20 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | 0.50 | 0.75 | 0.78 | 0.56 | 0.50 | 0.81 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | 12.47 | 15.77 | 15.84 | 12.63 | 11.32 | 17.05 |
| generated 1 MiB (PF-03.1 `generateSql`) | 72.68 | 97.48 | 98.74 | 80.12 | 73.35 | 105.36 |

Counts each dump read (native; every build must give the same JSON):

- online shop (`shop-mysql.sql`): `{"tables":3,"columns":17,"relationships":2,"indexes":3,"table_comments":1,"column_comments":1,"enums":0,"statements":23,"failed":3,"failed_kinds":{"CONDITIONAL COMMENT ALTER TABLE":2,"CREATE PROCEDURE":1},"first_errors":{"CONDITIONAL COMMENT ALTER TABLE":"sql parser error: Expected: ROW LEVEL SECURITY, RULE, or TRIGGER after DISABLE, found: KEYS at Line: 1, Column: 34","CREATE PROCEDURE":"sql parser error: Expected: AS, found: BEGIN at Line: 2, Column: 1"}}`
- online shop (`shop-postgresql.sql`): `{"tables":3,"columns":15,"relationships":2,"indexes":4,"table_comments":1,"column_comments":1,"enums":1,"statements":35,"failed":3,"failed_kinds":{"ALTER SEQUENCE":1,"ALTER TABLE":1,"ALTER TYPE":1},"first_errors":{"ALTER SEQUENCE":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: SEQUENCE at Line: 1, Column: 7","ALTER TABLE":"sql parser error: Expected: ), found: SEQUENCE at Line: 2, Column: 5","ALTER TYPE":"sql parser error: Expected: {RENAME TO | { RENAME | ADD } VALUE}, found: OWNER at Line: 1, Column: 32"}}`
- PlanetScale (`hosted-dumps/planetscale.sql`): `{"tables":4,"columns":18,"relationships":3,"indexes":3,"table_comments":0,"column_comments":0,"enums":0,"statements":4,"failed":0,"failed_kinds":{},"first_errors":{}}`
- RDS MySQL (`hosted-dumps/rds-mysql.sql`): `{"tables":3,"columns":15,"relationships":2,"indexes":2,"table_comments":0,"column_comments":0,"enums":0,"statements":84,"failed":3,"failed_kinds":{"CONDITIONAL COMMENT CREATE TRIGGER":1,"CREATE DATABASE":1,"CREATE PROCEDURE":1},"first_errors":{"CONDITIONAL COMMENT CREATE TRIGGER":"sql parser error: Expected: an SQL statement, found: SIGNAL at Line: 3, Column: 5","CREATE DATABASE":"sql parser error: Expected: end of statement, found: DEFAULT at Line: 1, Column: 121","CREATE PROCEDURE":"sql parser error: Expected: AS, found: BEGIN at Line: 2, Column: 1"}}`
- Neon (`hosted-dumps/neon.sql`): `{"tables":3,"columns":14,"relationships":3,"indexes":3,"table_comments":0,"column_comments":0,"enums":0,"statements":39,"failed":5,"failed_kinds":{"ALTER SEQUENCE":2,"ALTER TABLE":1,"PSQL META COMMAND":2},"first_errors":{"ALTER SEQUENCE":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: SEQUENCE at Line: 1, Column: 7","ALTER TABLE":"sql parser error: Expected: ), found: SEQUENCE at Line: 2, Column: 5","PSQL META COMMAND":"sql parser error: Expected: an SQL statement, found: \\ at Line: 1, Column: 1"}}`
- RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`): `{"tables":3,"columns":14,"relationships":2,"indexes":3,"table_comments":0,"column_comments":0,"enums":0,"statements":43,"failed":5,"failed_kinds":{"ALTER TABLE":3,"PSQL META COMMAND":2},"first_errors":{"ALTER TABLE":"sql parser error: Expected: ), found: SEQUENCE at Line: 2, Column: 5","PSQL META COMMAND":"sql parser error: Expected: an SQL statement, found: \\ at Line: 1, Column: 1"}}`
- Supabase (`hosted-dumps/supabase.sql`): `{"tables":4,"columns":19,"relationships":5,"indexes":3,"table_comments":0,"column_comments":0,"enums":1,"statements":89,"failed":4,"failed_kinds":{"ALTER PUBLICATION":2,"ALTER TABLE":1,"ALTER TYPE":1},"first_errors":{"ALTER PUBLICATION":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: PUBLICATION at Line: 1, Column: 7","ALTER TABLE":"sql parser error: Expected: ), found: SEQUENCE at Line: 2, Column: 5","ALTER TYPE":"sql parser error: Expected: {RENAME TO | { RENAME | ADD } VALUE}, found: OWNER at Line: 1, Column: 35"}}`
- Sakila (`real-dumps/sakila/mysql.sql`): `{"tables":16,"columns":90,"relationships":22,"indexes":27,"table_comments":0,"column_comments":0,"enums":0,"statements":343,"failed":7,"failed_kinds":{"CREATE DATABASE":1,"CREATE FUNCTION":3,"CREATE PROCEDURE":3},"first_errors":{"CREATE DATABASE":"sql parser error: Expected: end of statement, found: DEFAULT at Line: 1, Column: 121","CREATE FUNCTION":"sql parser error: Expected: an object type after CREATE, found: FUNCTION at Line: 1, Column: 35","CREATE PROCEDURE":"sql parser error: Expected: AS, found: READS at Line: 2, Column: 5"}}`
- Chinook (`real-dumps/chinook/mysql.sql`): `{"tables":11,"columns":64,"relationships":11,"indexes":12,"table_comments":0,"column_comments":0,"enums":0,"statements":75,"failed":1,"failed_kinds":{"CREATE DATABASE":1},"first_errors":{"CREATE DATABASE":"sql parser error: Expected: end of statement, found: DEFAULT at Line: 1, Column: 122"}}`
- MediaWiki (`real-dumps/mediawiki/mysql.sql`): `{"tables":66,"columns":400,"relationships":0,"indexes":146,"table_comments":0,"column_comments":0,"enums":0,"statements":350,"failed":1,"failed_kinds":{"CREATE DATABASE":1},"first_errors":{"CREATE DATABASE":"sql parser error: Expected: end of statement, found: DEFAULT at Line: 1, Column: 124"}}`
- Pagila (`real-dumps/pagila/postgresql.sql`): `{"tables":69,"columns":461,"relationships":31,"indexes":135,"table_comments":0,"column_comments":0,"enums":1,"statements":604,"failed":132,"failed_kinds":{"ALTER DOMAIN":2,"ALTER INDEX":110,"ALTER SEQUENCE":13,"ALTER TYPE":1,"CREATE MATERIALIZED VIEW":1,"CREATE TABLE":1,"CREATE TRIGGER":1,"CREATE UNIQUE INDEX":1,"PSQL META COMMAND":2},"first_errors":{"ALTER DOMAIN":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: DOMAIN at Line: 1, Column: 7","ALTER INDEX":"sql parser error: Expected: RENAME after ALTER INDEX, found: ATTACH at Line: 1, Column: 33","ALTER SEQUENCE":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: SEQUENCE at Line: 1, Column: 7","ALTER TYPE":"sql parser error: Expected: {RENAME TO | { RENAME | ADD } VALUE}, found: OWNER at Line: 1, Column: 31","CREATE MATERIALIZED VIEW":"sql parser error: Expected: end of statement, found: WITH at Line: 12, Column: 3","CREATE TABLE":"sql parser error: Expected: STORED, found: ) at Line: 17, Column: 1","CREATE TRIGGER":"sql parser error: Expected: a data type name, found: 'fulltext' at Line: 1, Column: 131","CREATE UNIQUE INDEX":"sql parser error: Expected: a list of columns in parentheses, found: public at Line: 1, Column: 46","PSQL META COMMAND":"sql parser error: Expected: an SQL statement, found: \\ at Line: 1, Column: 1"}}`
- Chinook (`real-dumps/chinook/postgresql.sql`): `{"tables":11,"columns":64,"relationships":11,"indexes":12,"table_comments":0,"column_comments":0,"enums":0,"statements":70,"failed":2,"failed_kinds":{"PSQL META COMMAND":2},"first_errors":{"PSQL META COMMAND":"sql parser error: Expected: an SQL statement, found: \\ at Line: 1, Column: 1"}}`
- AdventureWorks (`real-dumps/adventureworks/postgresql.sql`): `{"tables":68,"columns":456,"relationships":89,"indexes":23,"table_comments":68,"column_comments":359,"enums":0,"statements":1169,"failed":152,"failed_kinds":{"ALTER DOMAIN":6,"ALTER SEQUENCE":72,"ALTER TABLE":68,"CREATE DOMAIN":2,"CREATE MATERIALIZED VIEW":2,"PSQL META COMMAND":2},"first_errors":{"ALTER DOMAIN":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: DOMAIN at Line: 1, Column: 7","ALTER SEQUENCE":"sql parser error: Expected: one of VIEW or MATERIALIZED VIEW or TYPE or COLLATION or TABLE or INDEX or FUNCTION or AGGREGATE or ROLE or POLICY or TRIGGER or CONNECTOR or ICEBERG or FOREIGN TABLE or SCHEMA or USER or OPERATOR, found: SEQUENCE at Line: 1, Column: 7","ALTER TABLE":"sql parser error: Expected: ADD, RENAME, PARTITION, SWAP, DROP, REPLICA IDENTITY, SET, or SET TBLPROPERTIES after ALTER TABLE, found: CLUSTER at Line: 1, Column: 39","CREATE DOMAIN":"sql parser error: Expected: end of statement, found: NOT at Line: 1, Column: 40","CREATE MATERIALIZED VIEW":"sql parser error: Expected: end of statement, found: WITH at Line: 11, Column: 3","PSQL META COMMAND":"sql parser error: Expected: an SQL statement, found: \\ at Line: 1, Column: 1"}}`
- generated 1 MiB (PF-03.1 `generateSql`): `{"tables":673,"columns":20190,"relationships":672,"indexes":673,"table_comments":0,"column_comments":4038,"enums":0,"statements":5384,"failed":0,"failed_kinds":{},"first_errors":{}}`

## Deep nesting

One `CREATE TABLE` whose column default is a deeply nested expression, read natively (8 MiB main thread stack; `native` with sqlparser's default features, `native std only` without `recursive-protection`) and by each build in its own Bun process. sqlparser's parser stops at a recursion depth of 50 (`DEFAULT_REMAINING_DEPTH`) whatever the features; a left-associative chain of binary operators is built in a loop, not counted by that limit, and walked recursively afterwards. Parsed means the statement read with no failure; an error is sqlparser's message; crashed is the process dying, with its error line.

| Case | native | native std only | A | B | C | D | E |
|---|---|---|---|---|---|---|---|
| 40 nested parentheses | parsed | parsed | parsed | parsed | parsed | parsed | parsed |
| 60 nested parentheses | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded |
| 2,000 nested parentheses | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded | error: sql parser error: recursion limit exceeded |
| chain of 1,000 `+` | parsed | parsed | parsed | parsed | parsed | parsed | parsed |
| chain of 5,000 `+` | parsed | parsed | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | parsed | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. |
| chain of 7,000 `+` | parsed | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. |
| chain of 10,000 `+` | parsed | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. |
| chain of 100,000 `+` | parsed | parsed | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. | crashed (exit code 1): RangeError: Maximum call stack size exceeded. |
