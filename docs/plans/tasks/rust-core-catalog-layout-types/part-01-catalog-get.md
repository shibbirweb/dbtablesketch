# Part 1: catalog.get

## Goal

The Rust core answers `catalog.get` exactly as the TypeScript core: the dialect's catalog types (aliases, params, families, attributes, descriptions, search-only types) and its default functions, in the same order and JSON shape; both catalog conformance checks pass natively.

## Read first

1. This plan's README (Rules, Decisions).
2. `catalog.get` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts`, `apps/web/src/lib/core/ts-core/type-catalog/index.ts` (`typeCatalog`) and `catalog-type.ts` (how `is_listed` is written), and the `functions` lists at the end of `mysql-types.ts` and `postgresql-types.ts`.
3. `packages/core-protocol/src/catalog.ts` (`TypeCatalog`, `CatalogType`, `TypeParam`).
4. `crates/dbtablesketch-core/src/type_catalog/` (`mod.rs`, `catalog_type.rs`, `mysql_types.rs`, `postgresql_types.rs`: the end of each, where the functions list goes).
5. `crates/dbtablesketch-core/src/tools/mod.rs` (`TOOL_REQUESTS`) and `clipboard_copy.rs` (the request pattern).
6. `packages/core-protocol/conformance/checks/catalog-checks.ts` and `packages/core-protocol/fixtures/search/README.md` (the shared fixture pattern).

## Known facts

1. `catalog.get`: a `dialect` that is not one of `mysql, mariadb, postgresql, sqlserver, sqlite` is `invalid_request`, `dialect must be one of mysql, mariadb, postgresql, sqlserver, sqlite`. It needs no open document. The answer is `{ dialect, types, functions }`; SQL Server and SQLite give empty lists; MariaDB gives MySQL's.
2. A catalog type is written as `{ name, aliases, params, family, supports, description }` and gets `is_listed: false` only for search-only types (never `is_listed: true`). A param is `{ name, required, default }` with `default` a number or `null`, written as JavaScript writes numbers.
3. The Rust catalog types already exist as `&'static` data (no serde); the functions lists do not (the module comment says they come with `catalog.get`).
4. The second catalog check ("a type the catalog does not know is kept as typed and flagged by `unknown_type` ...") needs `catalog.get` listed; `unknown_type` already works natively.
5. `TOOL_REQUESTS` holds `clipboard.copy`; TypeScript's tool requests are `catalog.get`, `layout.auto`, `clipboard.copy` in that order (part 2 adds `layout.auto`).

## Code

Files: `crates/dbtablesketch-core/src/type_catalog/` (`mod.rs`: `catalog_functions(dialect)` and a `CATALOGS` entry shape holding types and functions; `mysql_types.rs` and `postgresql_types.rs`: `MYSQL_FUNCTIONS`, `POSTGRESQL_FUNCTIONS`; `catalog_type.rs`: JSON writing), new `src/tools/catalog_get.rs`, `src/tools/mod.rs`, `src/tools/tests.rs`, `crates/dbtablesketch-core/tests/catalog_fixtures.rs`, `packages/core-protocol/fixtures/catalog/` (`<dialect>.json` for the five dialects and `README.md`), `apps/web/src/lib/core/ts-core/type-catalog/catalog-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. Functions lists copied in TypeScript order; `CATALOGS` becomes `&[(Dialect, &[CatalogType], &[&str])]` or a small struct, MariaDB reading MySQL's.
2. `fn catalog_json(dialect: Dialect) -> Value` (or `Serialize` on the catalog types) giving fact 2's shape and key order.
3. `catalog_get_request` per fact 1, first in `TOOL_REQUESTS` (`[("catalog.get", ...), ("clipboard.copy", ...)]`); the dialect list from `Dialect`'s own names, not a second copy.
4. Shared fixture: `catalog-fixtures.test.ts` writes `JSON.stringify(typeCatalog(dialect), null, 1)` plus a newline per dialect with `WRITE_CATALOG_FIXTURES=1` and checks the files otherwise; `tests/catalog_fixtures.rs` sends `catalog.get` through the core for each dialect and compares the answer with the file as parsed JSON, and its text written the JavaScript way byte for byte. Add the folder to `.prettierignore` as the other shared fixtures are.
5. Unit tests: the invalid dialect error, MariaDB equal to MySQL, SQL Server empty.
6. Run the harness test; add both catalog checks to `passing-checks.txt`, sorted.

## Steps

1. `git pull` on `feat/rust-core-catalog-layout-types`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus `bunx --bun vitest run src/lib/core/ts-core/type-catalog/catalog-fixtures.test.ts` in `apps/web`.
4. Commit (`feat:[#252] ...`, `test:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `catalog.get` gives the TypeScript catalog for all five dialects, both catalog checks pass natively, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `packages/core-protocol/fixtures/catalog/`, `.prettierignore`, the new Vitest file and this plan folder.
- `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the catalog functions, the request's place in `TOOL_REQUESTS`, the passing check count; only the `layout.auto` check is left skipped).
