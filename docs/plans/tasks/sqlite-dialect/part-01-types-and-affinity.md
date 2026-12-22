# Part 1: SQLite's types and affinity

## Goal

`catalog.get` for `sqlite` gives SQLite's list in both cores (DB-10.2), every other type name has the affinity SQLite's rules give it and is never an unknown type (DB-10.3), and foreign keys compare by affinity (D4). Conversions, import, export and the app come in parts 2 to 5.

## Read first

1. This plan's README (Rules, D4).
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10 and DB-11.1 only (`grep -n`).
3. TypeScript: `apps/web/src/lib/core/ts-core/type-catalog/index.ts`, `mariadb-types.ts`, `catalog-type.ts`, `type-catalog.test.ts`, `validation/warning-rules.ts` (`canonicalTypeName`, `unknownType`) and its tests on `unknown_type`.
4. Rust: `crates/dbtablesketch-core/src/type_catalog/mod.rs`, `mariadb_types.rs`, `validation/warning_rules.rs`, `tools/tests.rs` (`catalog_get_gives_empty_lists_for_sql_server_and_sqlite`).
5. `packages/core-protocol/fixtures/catalog/README.md`.

## Known facts

- SQLite's affinity rules, in this order, on the type name without regard to case (`https://www.sqlite.org/datatype3.html`, section 3.1; read it): contains `INT` is integer; `CHAR`, `CLOB` or `TEXT` is text; `BLOB` or no type is blob; `REAL`, `FLOA` or `DOUB` is real; anything else is numeric. So `point` and `interval` are integer, `string` and `json` numeric.
- Both cores give SQLite empty lists today, and `unknown_type` skips dialects without a catalog, so adding the catalog turns the rule on: `isKnownType` must answer true for every SQLite name.
- `defaults.ts` and `defaults.rs` already use `integer` as SQLite's default column type.
- The catalog's `functions` are the ones a default may call, lowercase and without parentheses (CO-05.1). SQLite takes `CURRENT_TIMESTAMP`, `CURRENT_DATE` and `CURRENT_TIME` bare and any other expression only in parentheses; it has no `now()` or `uuid()`.

## Code

Files: new `apps/web/src/lib/core/ts-core/type-catalog/sqlite-types.ts` and `sqlite-affinity.ts`, `type-catalog/index.ts`, `type-catalog.test.ts`, `validation/warning-rules.ts`, `validation-rules.test.ts`; new `crates/dbtablesketch-core/src/type_catalog/sqlite_types.rs` and `sqlite_affinity.rs`, `type_catalog/mod.rs`, `validation/warning_rules.rs`, `tools/tests.rs`; `packages/core-protocol/fixtures/catalog/sqlite.json`, new `sqlite-affinity.json` beside it, and the README there; this README.

1. `sqlite-affinity.ts`: `export type SqliteAffinity = "integer" | "text" | "blob" | "real" | "numeric"` and `export function sqliteAffinity(typeName: string): SqliteAffinity`, the five rules as an ordered list of `{ affinity, namesContaining: string[] }`, an empty or blank name being blob, numeric the fallback. Rust: `pub enum SqliteAffinity` with `pub fn sqlite_affinity(type_name: &str) -> SqliteAffinity`, the same list.
2. `packages/core-protocol/fixtures/catalog/sqlite-affinity.json`: an object from type name to affinity, written by hand from the documentation's table of examples (section 3.1.1: `INT`, `TINYINT`, `UNSIGNED BIG INT`, `NATIVE CHARACTER(70)`, `CLOB`, `DOUBLE PRECISION`, `DECIMAL(10,5)`, `DATETIME` and the rest) plus `FLOATING POINT` (integer), `STRING` (numeric), `point`, `interval`, `json`, `uuid` and the empty name. Both cores' tests and part 5's app test read it. If `catalog-fixtures.test.ts` or `tests/catalog_fixtures.rs` list the folder, keep the new file out of their dialect list.
3. `sqlite-types.ts`: `sqliteCatalog` in this order. One type per storage class: `integer` (family integer, supports `auto_increment`), `real` (float), `text` (string, or the family MySQL's `text` has), `blob` (the family MySQL's `blob` has), `numeric` (decimal, precision and scale 10 and 2). Then the common names: `int`, `bigint`, `varchar` (length 255, not required), `boolean` (alias `bool`), `date`, `datetime`, `decimal` (10, 2), `double` (alias `double precision`), `float`. No type supports `unsigned`, `values` or `array`. Every description ends with the affinity, for example "whole number of up to 8 bytes, integer affinity" and "true or false, stored as 1 or 0, numeric affinity"; a test checks each description names the affinity `sqliteAffinity` gives the type's name. `functions`: `current_timestamp`, `current_date`, `current_time`, `datetime`, `date`, `time`, `unixepoch`, `random`, `randomblob`, `hex`, `lower`; check each in `sqlite3` as `DEFAULT (...)` and look at how the picker writes the list's names before keeping one that needs arguments.
4. `index.ts`: the entry, and `isKnownType` true for any type when the dialect takes any name. Say it with data, not an `if` on the dialect: `const dialectsWithAnyTypeName: readonly Dialect[] = ["sqlite"]` beside the registry. Rust the same in `mod.rs`, used by `warning_rules.rs`.
5. `canonicalTypeName` (D4): for those dialects the name is the affinity, a named enum still its id. Rust the same.
6. Tests, TypeScript: `DB-10.2 the SQLite catalog lists one type per storage class and the common names, each with its affinity`; `DB-10.3 any type name gets the affinity SQLite's rules give it` (reads the fixture); `DB-10.3 a type name SQLite does not list is not an unknown type` (replaces `EX-12.1 unknown_type is not checked in SQLite`; keep a case that SQL Server is still skipped); `DB-10.3 a foreign key of int matches an integer key in SQLite, and one of text does not`. Rust: the affinity fixture, the unknown type and the foreign key cases with `// AC: DB-10.3` above each; change `catalog_get_gives_empty_lists_for_sql_server_and_sqlite` and `finds_types_by_name_or_alias_ignoring_case_and_spaces`, and add `Dialect::Sqlite` to `every_name_and_alias_is_written_as_the_lookup_compares_it`.
7. Rewrite the catalog fixture (`WRITE_CATALOG_FIXTURES=1`, the command in its README): only `sqlite.json` may change. Update the README's lines about SQLite.
8. Other tests may rely on SQLite having no catalog (`git grep -n '"sqlite"' apps/web/src crates`): SQL export, import and `dialect.change` still answer `unsupported` in this part. No CHANGELOG line: part 5 adds it.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `git diff origin/develop --stat -- packages/core-protocol/fixtures` lists only `catalog/sqlite.json`, `catalog/sqlite-affinity.json` and `catalog/README.md`.
- The DB-10.2 and DB-10.3 tests pass in both cores.
- Every check on the head commit passes, the WebAssembly size budgets included.

## Review before ending

- Pick five names from the documentation's table and compare `sqlite-affinity.json` with it.
- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
