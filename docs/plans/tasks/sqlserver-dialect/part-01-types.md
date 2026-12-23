# Part 1: Types

## Goal

SQL Server has a type catalog and default functions in both cores, so its columns can be picked, checked and described (DB-15.2 and the core half of DB-15.3).

## Read first

1. This plan's README.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. `docs/plans/archive/sqlite-dialect/part-01-types-and-affinity.md` for how the last catalog came in.
4. The files the Code section names.

## Known facts

- `type-catalog/index.ts` and `type_catalog/mod.rs` are the registry; SQL Server has none, and `fixtures/catalog/sqlserver.json` is empty lists. `catalog-type.ts` has `catalogType`, `length`, `precisionAndScale` and `searchOnlyType`.
- A parameter of a type is a number or a word (`TypeParameter`), so `\"max\"` can be stored as it is.
- Microsoft's list: `tinyint`, `smallint`, `int`, `bigint`, `bit`, `decimal`, `numeric`, `money`, `smallmoney`; `float`, `real`; `date`, `time`, `datetime2`, `datetimeoffset`, `datetime`, `smalldatetime`; `char`, `varchar`, `text`; `nchar`, `nvarchar`, `ntext`; `binary`, `varbinary`, `image`; `cursor`, `geography`, `geometry`, `hierarchyid`, `json`, `vector`, `rowversion`, `sql_variant`, `table`, `uniqueidentifier`, `xml`. `decimal` and `numeric` are the same type.
- Tests expect SQL Server to have no catalog: `tools/tests.rs`, `type_catalog/mod.rs`, `validation-rules.test.ts`, `catalog-fixtures.test.ts`, `laravel-columns.test.ts`. Index names may have 128 characters there already (`warning_rules.rs`).

## Code

Files: new `ts-core/type-catalog/sqlserver-types.ts` and `crates/dbtablesketch-core/src/type_catalog/sqlserver_types.rs`; `type-catalog/index.ts`, `catalog-type.ts`, `type_catalog/mod.rs`; the tests above; `packages/core-protocol/fixtures/catalog/sqlserver.json` and the README there; `docs/plans/06-data-model.md` (Type catalog); this README.

1. **`sqlserverCatalog`**, in this order, each with a short plain description, checked on its page of the documentation: `tinyint` (0 to 255), `smallint`, `int` (alias `integer`), `bigint`, all taking `auto_increment` (identity); `decimal` (aliases `numeric`, `dec`; 10 and 2), which takes `auto_increment` too, as identity needs only a scale of 0; `bit`; `money`, `smallmoney`; `float` (alias `double precision`, optional precision), `real`; `nvarchar` (255), `varchar` (255), `nchar`, `char` (1) with the aliases the documentation gives (`national char varying` and the like); `date`, `time`, `datetime2`, `datetimeoffset` with an optional precision, `datetime`, `smalldatetime`; `uniqueidentifier`; `varbinary` (255), `binary` (1); `xml`. Search only: `text`, `ntext`, `image` (their description says Microsoft will remove them), `rowversion` (alias `timestamp`: a counter, not a time), `sql_variant`, `hierarchyid`, `geometry`, `geography`, `json` and `vector` (D4). None takes `unsigned`, `values` or `array`. Families as the other catalogs give them.
2. **`max`** (DB-15.2): the length of `nvarchar`, `varchar` and `varbinary` may be the word `max`. Say it in the catalog's data for that parameter, with a new optional field of the protocol's type if there is none, generated for TypeScript; not as a name in a component. The document stores `["max"]`. Look at what checks parameters now (`field-checks`, the validation rules, the type picker's input) and list in Handoff what part 5 has to change on screen.
3. **Functions** (DB-15.3): `getdate`, `getutcdate`, `sysdatetime`, `sysutcdatetime`, `sysdatetimeoffset`, `current_timestamp`, `newid`, `newsequentialid`, `suser_sname`; each checked in the documentation as allowed in a default. See how a default's function is told from a text today and that these are kept as functions.
4. **The rules** that ask the catalog (`unknown_type`, the foreign key's type match) now run for SQL Server: `nvarchar(50)` and `varchar(50)` are different types there, `numeric` and `decimal` the same.
5. **Tests**, both cores: `DB-15.2 the SQL Server catalog has every type Microsoft documents for columns` (the list of Known facts without `cursor` and `table`, written out in the test); the catalog fixture; `nvarchar(max)` through `columns.update`, save and open; an unknown type is an issue; `DB-15.3` each function is kept as a function. The tests that expected no catalog change; a case that a dialect without a catalog is left alone stays only if there still is one.
6. Import, export and `dialect.change` still answer `unsupported` for SQL Server. No CHANGELOG line: part 5 adds it.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the same catalog, read from the shared fixture.
- Only `sqlserver.json` changes among the catalog fixtures, but for a field point 2 adds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
