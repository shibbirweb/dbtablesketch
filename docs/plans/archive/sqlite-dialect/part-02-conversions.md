# Part 2: Conversions to and from SQLite

## Goal

`dialect.change` converts MySQL, MariaDB and PostgreSQL diagrams to SQLite and back (DB-10.8): names SQLite reads by affinity stay, the rest go through their family, enums become `text` with a check, `unsigned` goes, and every column changed that way is reported for the Issues panel.

## Read first

1. This plan's README (D5 to D8) and part 1's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.8, DB-14.1 and DB-14.2.
3. The files the Code section names.

## Known facts

- The registry is `dialect-conversion/dialect-conversions.ts` and `dialect_conversion/conversions.rs`; the walk is `change-dialect.ts` and `change_dialect.rs`. Nothing there touches `unsigned`, `auto_increment` or `checks` yet.
- The report gives `old_type` and `new_type` as text, and the Issues panel writes "changed from ... to ...", so a column that loses only `unsigned` needs the word in `old_type`.
- A named enum's values are copied into the column for dialects without named enums, then the enum is removed.
- `change-dialect.test.ts` and `editing/tests.rs` assert that SQLite is `unsupported`; SQL Server takes that role.

## Code

Files: `apps/web/src/lib/core/ts-core/dialect-conversion/dialect-conversions.ts`, `change-dialect.ts`, `change-dialect.test.ts`, new `change-dialect-sqlite.test.ts`; `crates/dbtablesketch-core/src/dialect_conversion/conversions.rs`, `change_dialect.rs`, `editing/tests.rs`; this README. No fixture changes.

1. Three optional facts on `DialectConversion` (Rust: `bool` fields), true only for the pairs to SQLite, so the walk never asks for a dialect by name:
   - `dropsUnsigned`: `column.unsigned` becomes false.
   - `countsOnlyIntegerPrimaryKey` (D6).
   - `valuesBecomeChecks`: a column with values becomes `text` with a check.
   In Rust, give the six existing entries `..` a shared base constant rather than repeating three `false` lines each.
2. Types to SQLite, all `nearest` with empty params, in one list for all three sources (a name means the same in each). To `text`: `json`, `jsonb`, `uuid`, `inet`, `inet4`, `inet6`, `cidr`, `macaddr`, `macaddr8`, `interval`, `xml`, `xmltype`, `tsvector`, `tsquery`, `jsonpath`, `pg_lsn`, `pg_snapshot`, `txid_snapshot`, every range and multirange, `varbit`, `bit varying`, `set`, and PostgreSQL's `point`, `line`, `lseg`, `box`, `path`, `polygon`, `circle`. To `integer`: `smallserial`, `serial`, `bigserial` and their `serial2`, `serial4`, `serial8`; MySQL's `bit` and `year`. To `blob`: `bytea`, `binary`, `varbinary`, `long varbinary`, `char byte`, `vector`, `geography`, and MySQL's spatial types (`geometry`, `point`, `linestring`, `polygon`, the multi ones, `geometrycollection`, `geomcollection`). To `numeric`: `money`. To `datetime`: `timestamptz` and `timestamp with time zone`. `bit`, `point` and `polygon` differ by source: PostgreSQL's go to `text`, so those entries sit in a short list of their own before the shared one. Everything else stays (`varchar(255)`, `decimal(8,2)`, `datetime`, `timestamp`, `time`, `boolean`, `int`, `tinyint(1)`).
   The list per family above comes from running every catalog name through `sqliteAffinity` (2026-12-22); test 1 below proves it is whole.
3. `convertNamedType`: a kept name is exact when the dialect knows it, which for SQLite is every name (`takesAnyTypeName`, `is_known_type_name`). An array has no SQLite type: with `valuesBecomeChecks`' dialect, a type with `array_dims` above 0 becomes `text` with `array_dims` 0, not exact.
4. Enums to SQLite (`valuesBecomeChecks`), in `convertType` and `convertColumn`: an `enum` column, or one using a named enum, becomes `text` and gets one more check, `{ id: newId(), name: null, expression }`, after the checks it has. Expression: `status IN ('draft', 'it''s')`. The name is bare when it matches `/^[a-z_][a-z0-9_]*$/i` and is not a word SQLite keeps for itself, else in double quotes (doubled inside): MySQL reads `"status"` as text, so a quoted name would break the check after a later switch to MySQL. Take the words from `https://www.sqlite.org/lang_keywords.html` and keep only those `sqlite3` refuses bare in `CREATE TABLE t (<word> text, CHECK (<word> IN ('a')))`. No check for `set` (it holds several values), an enum array, or an enum without values. All are listed as not exact, the old type written as today. The named enums go afterwards as they do for MySQL.
5. `unsigned` (`dropsUnsigned`): the column is listed, and `old_type` ends in ` unsigned` (`bigint unsigned` to `bigint`), whatever else changed.
6. Auto increment (`countsOnlyIntegerPrimaryKey`, D6), after the type is converted: when `column.auto_increment` is true and the column is the table's whole primary key (its only `primary_key` column, or the only part of its primary index) and the converted type has integer affinity, the type becomes `integer` without params, which alone does not list it. A PostgreSQL `serial` that is the whole key follows the same rule and stays listed. Any other counting column gets `auto_increment` false and is listed, `old_type` ending in ` auto_increment` (after ` unsigned`).
7. The default column type (`convertDefaultColumnType`): to SQLite, a type with integer affinity becomes `integer`, so a new table's id can count.
8. Default functions to SQLite, one list: `now()`, `current_timestamp()`, `localtimestamp`, `localtimestamp()`, and `now(n)` and `current_timestamp(n)` for n from 0 to 6, to `CURRENT_TIMESTAMP`; `curdate()` and `current_date()` to `CURRENT_DATE`; `curtime()` and `current_time()` to `CURRENT_TIME`; `uuid()`, `gen_random_uuid()`, `uuid_generate_v4()`, `uuid_v4()` to `lower(hex(randomblob(16)))` (D8).
9. From SQLite. To all three: `exact("integer", "bigint")` first (D7). To PostgreSQL then: `real`, `double` and `float` exact to `double precision`, then MySQL's list to PostgreSQL. To MySQL and MariaDB: `exact("real", "double")`; and, only when written without params, `varchar` to `varchar(255)`, `numeric` and `decimal` to `decimal(19,4)`, all `nearest`, since MySQL refuses a bare `varchar` and reads a bare `decimal` as whole numbers. Defaults: `lower(hex(randomblob(16)))` to `gen_random_uuid()`, or `uuid()`; `datetime('now')` to `now()`, or `CURRENT_TIMESTAMP`; to PostgreSQL also `current_timestamp` to `now()`. Checks stay as they are; a `text` column with an `IN` check does not turn back into an enum.
10. Tests in `change-dialect-sqlite.test.ts` (use `change-dialect.test.ts`'s helpers; move them to a shared file if they are not exported), each a `DB-10.8 ...` title:
    1. every listed or search only type and alias of the MySQL, MariaDB and PostgreSQL catalogs converts to a name whose affinity suits its family, with the family to affinities table in the test (integer: integer or numeric only for `boolean`; decimal: numeric; float: real; string, text, json, uuid, network, enum, set: text; binary, spatial: blob or text; date_time: numeric, text for `interval`, integer for `year`; other: text, blob);
    2. names SQLite reads by affinity stay, and are not listed;
    3. `jsonb` and `uuid` become `text` and are listed;
    4. an enum and a named enum become `text` with a check of their values, quotes doubled, a column named `order` quoted; a set and an enum array get none;
    5. `unsigned` goes and is listed;
    6. a counting `bigint` key becomes `integer` and still counts, unlisted; one in a composite key stops counting and is listed;
    7. one undo gives the first schema back, checks and enums included;
    8. MySQL to SQLite and back keeps `bigint` keys and their foreign keys the same type;
    9. defaults, both ways.
    Rust: the cases 3 to 8 in `change_dialect.rs`'s tests with `// AC: DB-10.8` above each, and case 1 (the catalogs are the same in both cores, the mapping is written twice).
11. SQL Server takes SQLite's place in `DB-14.1 a dialect with no conversion is refused` and in `dialect_change_refuses_unknown_and_unconvertible_dialects`.
12. No CHANGELOG line: part 5 adds it. SQL export and import still answer `unsupported` for SQLite.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- For every type in the MySQL, MariaDB and PostgreSQL catalogs, a test shows the converted name's affinity suits the type's family (D5).
- The DB-10.8 tests pass in both cores, one undo step included.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
