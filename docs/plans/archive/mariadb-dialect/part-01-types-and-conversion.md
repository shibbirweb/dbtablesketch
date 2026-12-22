# Part 1: MariaDB's types and conversions

## Goal

`catalog.get` for `mariadb` gives MariaDB's own list in both cores (DB-11.1), and `dialect.change` converts to and from it (DB-11.4, DB-02.4). Import, export and the app come in parts 2 to 4.

## Read first

1. This plan's README (Rules, D3 to D6).
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-02, DB-11 and DB-06.2 only (`grep -n`).
3. Rust: `crates/dbtablesketch-core/src/type_catalog/mod.rs`, `mysql_types.rs`, `dialect_conversion/conversions.rs`.
4. TypeScript: `apps/web/src/lib/core/ts-core/type-catalog/index.ts`, `mysql-types.ts`, `type-catalog.test.ts` (the documented lists of DB-06.2), `dialect-conversion/dialect-conversions.ts`, `change-dialect.test.ts`.
5. `packages/core-protocol/fixtures/catalog/README.md`.

## Known facts

- Both cores point `mariadb` at MySQL's lists today (`type_catalog/mod.rs`, `CATALOGS`; `type-catalog/index.ts`, `catalogs`). A Rust test in `tools/tests.rs` (`catalog_get_needs_no_document_and_mariadb_reads_mysql`) asserts it and must change.
- MariaDB's documentation has one page per type, each also as Markdown by adding `.md` (read 2026-12-22): `https://mariadb.com/docs/server/reference/data-types/numeric-data-types.md`, `.../string-data-types.md`, `.../date-and-time-data-types.md`, and `https://mariadb.com/docs/server/reference/sql-structure/geometry/geometry-types.md`.
- MariaDB's own types: `uuid` (10.7), `inet6`, `inet4` (10.10), `xmltype` (12.3, takes no length). `json` is an alias of `longtext` there but is written `json`, so it stays a type of its own. `vector` is not on the string types page; find its page through the documentation index before listing it (it needs a length, verify).
- Its string pages also list these names, which MySQL's list lacks: `char varying`, `varcharacter`, `long char varying`, `long character varying`, `long varcharacter`, `national char varying`, `national character`, `national character varying`, `national varcharacter`, `nchar varcharacter`, `nchar varying`, `char byte`.
- Left out on purpose, with the reason in the test's comment: `serial` and `long` (as DB-06.2 does), `row` (stored routines only), and `number`, `varchar2`, `clob` and `raw` where the page says they need Oracle mode (check each page).
- `geomcollection` is MySQL's alias; keep it for MariaDB only if its documentation has it.

## Code

Files: new `crates/dbtablesketch-core/src/type_catalog/mariadb_types.rs`, `type_catalog/mod.rs`, `dialect_conversion/conversions.rs`, `tools/tests.rs`; new `apps/web/src/lib/core/ts-core/type-catalog/mariadb-types.ts`, `type-catalog/index.ts`, `type-catalog.test.ts`, `dialect-conversion/dialect-conversions.ts`, `change-dialect.test.ts`; `packages/core-protocol/fixtures/catalog/mariadb.json` and its README; this README.

1. `mariadb_types.rs`: `pub static MARIADB_TYPES: &[Type]` and `pub static MARIADB_FUNCTIONS: &[&str]`, laid out as `mysql_types.rs`. The order is MySQL's, with `uuid` (`Family::Uuid`, "universally unique id") after `json`, then `inet6` and `inet4` (`Family::Network`, "IPv6 address, also holds IPv4", "IPv4 address"), listed in the picker; `xmltype` search only (`Family::Other`, "XML document (MariaDB 12.3)"). Same attributes, params and descriptions as MySQL for shared types; "(MySQL 9)" in `vector`'s description becomes MariaDB's version. Functions: MySQL's list, plus `uuid_v4` and `uuid_v7` if their documentation pages confirm them as usable in a default.
   Share the param and attribute constants only if that needs no change to `mysql_types.rs`'s public names; a few repeated constants are fine.
2. `mod.rs`: `mod mariadb_types`, the `CATALOGS` entry, the comments that say MariaDB reads MySQL's lists; add `Dialect::Mariadb` to `every_name_and_alias_is_written_as_the_lookup_compares_it`.
3. `mariadb-types.ts`: `mariadbCatalog`, the same content, as `mysql-types.ts` is written; `index.ts` uses it.
4. Conversions, both cores, same entries in the same order. In Rust a slice cannot spread another, so write the MariaDB lists out in full, or have `DialectConversion.types` hold a list of slices if that is smaller and leaves MySQL's results unchanged:
   - MariaDB to MySQL: `nearest_with_params("uuid", "char", &[36.0])`, `inet4` to `varchar(15)`, `inet6` to `varchar(39)`, `nearest("xmltype", "longtext")`; no default functions.
   - MariaDB to PostgreSQL: MySQL's list plus `exact("uuid", "uuid")`, `exact("inet4", "inet")`, `exact("inet6", "inet")`, `nearest("xmltype", "xml")`; defaults `current_timestamp` and `current_timestamp()` to `now()`, `uuid()` to `gen_random_uuid()` (D6).
   - PostgreSQL to MariaDB: PostgreSQL to MySQL's list, but `exact("uuid", "uuid")` and `nearest("inet", "inet6")` (D5); defaults `now()` to `CURRENT_TIMESTAMP`, `gen_random_uuid()` to `uuid()`.
   - MySQL to MariaDB: no entries, as today.
5. Tests:
   - `type-catalog.test.ts`: `mariadbDocumentedTypes` with its source comment and date, and `test("DB-11.1 the MariaDB catalog covers every type MariaDB documents as built in")` as DB-06.2's test does it; `test("DB-11.1 the MariaDB picker lists uuid, inet4 and inet6")`.
   - `change-dialect.test.ts`: `DB-11.4 MariaDB to MySQL maps uuid, inet4 and inet6 and reports each`, `DB-11.4 MariaDB to PostgreSQL keeps uuid and maps inet4 and inet6 to inet`, `DB-02.4 MySQL to MariaDB and back keeps every type and attribute and reports nothing` (a table with unsigned, auto increment, enum, set and `tinyint(1)` columns; the schema deep-equals the first one).
   - The same three conversion cases in Rust, in the test module `change_dialect.rs` or its neighbours already use, with `// AC: DB-11.4` and `// AC: DB-02.4` above each function; the Rust catalog is proven by `tests/catalog_fixtures.rs`.
6. Rewrite the catalog fixture (`WRITE_CATALOG_FIXTURES=1`, the command in its README): only `mariadb.json` may change. Update the README's line about MariaDB.
7. No CHANGELOG line: part 4 adds the one for the whole task.

## Steps

1. `git pull` on `feat/mariadb-dialect`; `bun install` if `bun.lock` changed.
2. Read the documentation pages above and settle the list, then follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `git diff origin/develop --stat -- packages/core-protocol/fixtures` lists only `catalog/mariadb.json` and `catalog/README.md`.
- The DB-11.1, DB-11.4 and DB-02.4 tests pass in both cores (DB-11.1 in TypeScript and through the fixture in Rust).
- Every check on the head commit passes, the WebAssembly size budgets included.

## Review before ending

- Pick five names from the documentation pages and find each in `mariadb.json`.
- No em-dash characters; no MySQL or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff (the names left out and why, for part 2's import).
