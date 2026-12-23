# Part 2: Conversions and cascades

## Goal

A diagram changes its dialect to and from SQL Server, and two cascading paths to one table are an error there (DB-15.9, DB-15.8).

## Read first

1. This plan's README and part 1's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `dialect-conversion/dialect-conversions.ts` (`conversions.rs`) has a list per pair with `exact` and `nearest` entries, the default functions, and flags: `keepsDisplayWidths`, `dropsUnsigned`, `countsOnlyIntegerPrimaryKey`, `valuesBecomeChecks`. `toParams` takes words, so `["max"]` works.
- With `valuesBecomeChecks` `convertNamedType` makes an array a `text`, and the enum entries of SQLite's list a `text`; SQL Server's `text` is the old type nobody should use.
- `valuesCheckExpression` quotes a name by SQLite's words, in double quotes, which SQL Server reads too.
- SQL Server's names that mean something else: `timestamp` is `rowversion`, a counter; `tinyint` is 0 to 255; `float` has 8 bytes. `varchar(n)` counts bytes and goes to 8,000, `nvarchar(n)` to 4,000; `decimal` to 38 digits.
- From part 1: `bit` has the family boolean, `uniqueidentifier` uuid, `money` decimal; `nvarchar(max)` is `nvarchar` with the param `"max"`.
- Rules are entries of `validation/error-rules.ts` and `warning-rules.ts` (`error_rules.rs`, `warning_rules.rs`), each reading the document; `fixtures/issues/` has a document and its issues for both cores.
- Microsoft, CREATE TABLE and Primary and foreign key constraints: the cascading actions one DELETE or UPDATE starts must form a tree, and no table may come twice in it. Read the page for which actions count before writing the rule.
- Tests that say SQL Server cannot be converted: `ts-core.test.ts`, `change-dialect.test.ts`, `editing/tests.rs`.

## Code

Files: `dialect-conversions.ts`, `change-dialect.ts`, `values-check.ts` only if needed, new `change-dialect-sqlserver.test.ts`, with their Rust twins; `error-rules.ts` and `error_rules.rs` with their tests; `fixtures/issues/` new `sqlserver-cascades`; `docs/plans/06-data-model.md` where the rules are listed; the message of the issue where the app words issues; this README.

1. **What a list has to say now**, as data on `DialectConversion`, never a question for the dialect's name:
   - `valuesBecomeChecks` also says which type holds the values: `text` for SQLite, `nvarchar(255)` for SQL Server; and arrays `text` or `nvarchar(max)`;
   - a length over a type's limit becomes `max`: `varchar(5000)` to `nvarchar(max)`, exact; `decimal` over 38 digits becomes 38, not exact.
2. **To SQL Server**, from all four:
   - whole numbers: `integer`, `int`, `mediumint`, `int4` to `int`; `tinyint` to `smallint` (its negative numbers), `tinyint(1)` to `bit`; the serials as they go to MySQL. `unsigned` is dropped and listed;
   - `boolean` to `bit`; `double`, `double precision` to `float`; MySQL's `float` to `real`; `numeric` to `decimal`, without digits `decimal(38,10)`, not exact;
   - `varchar` to `nvarchar` and `char` to `nchar` with their length (D7), `varchar` without one and every `text` type to `nvarchar(max)`; `uuid` to `uniqueidentifier`, `char(36)` as it goes to PostgreSQL's `uuid`;
   - `timestamp`, `datetime` to `datetime2` with their precision (a precision over 7 does not exist in the others); `timestamptz` to `datetimeoffset`; MySQL's `timestamp` to `datetime2`, not exact; `timetz`, `interval`, `year` to the nearest;
   - `json`, `jsonb` to `nvarchar(max)`, not exact; `xml` stays; `bytea` and the blobs to `varbinary(max)`; network types to `nvarchar` of the length MySQL gets; spatial types to `geometry`, `geography` stays; every other type to `nvarchar(max)`, not exact;
   - enums, named or on the column: `nvarchar(255)` with the check of their values, listed.
3. **From SQL Server**, to each of the four: the way back of point 2, with `nvarchar` to `varchar`, `nvarchar(max)` and `varchar(max)` to `text` (MySQL `longtext`), `varbinary(max)` to the blob, `tinyint` to `smallint`, `money` to `decimal(19,4)` and `smallmoney` to `decimal(10,4)`, `uniqueidentifier` to what `uuid` becomes there, `rowversion` to the nearest of 8 bytes, `hierarchyid` and `sql_variant` to a text; none of the last three exact.
4. **Defaults**, both ways: the current time (`now()`, `CURRENT_TIMESTAMP` and their forms with a precision) and `sysdatetime()`, `getdate()`; with a time zone `sysdatetimeoffset()` where the column has one (D8, or the plain one when the lists cannot see the type: say which in Handoff); the current date; a new UUID and `newid()`; `newsequentialid()` to a new UUID. SQLite's own forms as its lists have them.
5. **Two paths** (DB-15.8), an error rule `multiple_cascade_paths` for SQL Server only (as data beside the rule, a list of dialects): follow the cascading foreign keys from each referenced table, ON DELETE and ON UPDATE each on its own; a table reached twice, or a circle, or a table's cascade to itself, is one issue, on the relationship that closes it, naming both tables: `orders is reached from users by two cascading foreign keys, which SQL Server refuses`. Each problem once, in the order of the relationships. One pass per start table with sets: 2,000 tables in a chain stay quick (a test).
6. **Tests**, titles by criterion, in both cores:
   - DB-15.9: every listed and search only type and alias of the other four catalogs converts to a type SQL Server's catalog has, of a fitting family, with its table in the test as SQLite's has; the same from SQL Server; the pairs the criterion names; an enum with a quote in a value; a round trip PostgreSQL, SQL Server, PostgreSQL that keeps `uuid`, `timestamptz`, `boolean` and `text`; everything inexact in the report; undo;
   - DB-15.8: two paths, a diamond, a circle, a self reference, two keys between the same tables, SET NULL as the documentation has it, NO ACTION that breaks a path; no issue on PostgreSQL for the same document; the shared fixture.
7. A dialect change to SQL Server is still offered nowhere in the app (part 5). Write in Handoff what the online shop looks like as a SQL Server diagram: its issues and its inexact columns.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every pair with SQL Server converts, from a shared fixture.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
