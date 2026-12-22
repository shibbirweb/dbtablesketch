# Part 3: The SQL writer, run on MariaDB

## Goal

A MariaDB diagram exports with MariaDB's own writer in both cores, and the CI `sql` job runs that export on MariaDB 12.3 (DB-11.2, D4). The app's choices come in part 4.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-11.2.
3. The files the Code section names.

## Known facts

- One writer serves both dialects today: `export/sql/mysql_dialect.rs` (`dialects()` returns MySQL and MariaDB) and `mysql-dialect.ts`. It puts parentheses around every default expression but the current time ones, so `uuid()` is written `(uuid())`.
- Tried on MariaDB 12.3.4 on 2026-12-22: an index on an expression (`KEY k ((lower(a)))`) and the type `geomcollection` are refused; `DEFAULT uuid()`, `DEFAULT (uuid())`, `DEFAULT concat(1,2)`, `DEFAULT curdate()`, `DEFAULT uuid_v7()`, `DEFAULT (1+1)`, `json DEFAULT (json_array())`, `vector(8)` and `SPATIAL KEY` are taken.
- Tried the same day, refused: a column's `CHECK (...)` before its `COMMENT`, a named check on a column (`a int CONSTRAINT positive CHECK (...)`) and two checks on one column. Taken: `COMMENT 'x' CHECK (...)`, and any number of checks, named or not, as table lines. MySQL's writer gives the refused forms today.
- The `mariadb:12.3` image has `mariadb`, `mariadb-admin` and `mariadb-dump`, and no `mysql` client; `sql-on-databases.test.ts` knows only `mysql` and `postgresql` and calls `mysql`.
- The `sql` job's matrix is in `.github/workflows/ci.yml`; a new entry is a new check, `sql (MariaDB 12.3)`, which the adviser makes required with `scripts/ci/sync-required-checks.ts` once it has passed.

## Code

Paths: `ts-core/` is `apps/web/src/lib/core/ts-core/`, `core/` is `crates/dbtablesketch-core/`.

**1. The shape, both cores.** Two new fields, since the shared writer decides where checks and indexes go:

| `sql-dialect.ts` | `sql_dialect.rs` | MySQL, PostgreSQL | MariaDB |
|---|---|---|---|
| `takesOneUnnamedColumnCheck: boolean` | `fn takes_one_unnamed_column_check(&self) -> bool` | false | true |
| `hasExpressionIndexes: boolean` | `fn has_expression_indexes(&self) -> bool` | true | false |

**2. The writer, `ts-core/export/sql/write-sql.ts` and `core/src/export/sql/write_sql.rs`.**

- `columnDefinition` / its Rust twin: where `takesOneUnnamedColumnCheck` is false, nothing changes (checks, then the comment). Where it is true: a column with exactly one check and no name on it writes `COMMENT '...'` first and then `CHECK (...)`; a column with a named check or with two or more writes none of them itself.
- `tableStatements`: the checks a column did not write become table lines, in column order, after `PRIMARY KEY` and before the table's own checks, in the same form (`CONSTRAINT name CHECK (...)` or `CHECK (...)`). One helper answers "does this column write its own check", used by both places.
- `tableStatements`: where `hasExpressionIndexes` is false, an index with an expression part is not written. After the table's statement comes one line per such index: `-- Index <name> on <table> is on an expression, which MariaDB does not index, so it is not written`. The name is the written or generated one, with line breaks turned into spaces. Pattern: the many-to-many line in `foreignKeyStatement`; like it, the line does not depend on `include_comments`.

**3. The dialect, new files `ts-core/export/sql/mariadb-dialect.ts` and `core/src/export/sql/mariadb_dialect.rs`.**

- TypeScript: `export const mariadbDialect: SqlDialect = { ...mysqlDialect, dialects: ["mariadb"], defaultValue, takesOneUnnamedColumnCheck: true, hasExpressionIndexes: false }`.
- `defaultValue`: an expression matching `/^(uuid|uuid_v4|uuid_v7)\(\)$/i` is written as it is; everything else goes to `mysqlDialect.defaultValue` (current time forms bare, the rest in parentheses, which MariaDB takes).
- Rust: `pub struct MariaDbDialect;` forwards each trait method to `MySqlDialect` but those four. No regular expression crate: compare with `eq_ignore_ascii_case`.
- `mysqlDialect.dialects` / `MySqlDialect::dialects` keep only MySQL; fix both files' header comments.
- Registries: `sqlDialects` in `sql-exporter.ts` and `SQL_DIALECTS` in `core/src/export/sql/mod.rs` get the new entry. The "for now, not" message stays.

**4. Tests, TypeScript.** New file `ts-core/export/mariadb-sql.test.ts` (setup as in `export.test.ts`: `CoreClient`, `inProcessTransport`, `encodeDocument`). It builds one diagram, exported from a helper file `ts-core/export/mariadb-hard-cases.ts` so the database test can use it too. The table has: a `uuid` key with default `uuid()`, an `inet6` column, a column with a comment and one check, a column with a named check, a column with two checks, a default expression `concat('a', 'b')`, an index on an expression, and one sample row.

- `test("DB-11.2 MariaDB's own types and uuid() export as written")` on the part 2 fixture: contains `\`id\` uuid NOT NULL DEFAULT uuid()` and `inet6 NOT NULL`; no `(uuid())` anywhere.
- `test("DB-11.2 checks and indexes are written the way MariaDB takes them")` on the hard cases: the whole text with `toBe`.
- The same hard cases with `dialect: "mysql"` still give MySQL's form (checks before the comment, the expression index as a key).

**5. Fixtures.** `cd apps/web && WRITE_EXPORT_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/export-fixtures.test.ts`. Then `git diff --stat packages/core-protocol/fixtures` names only `export/sql-import/mariadb-dump-library.sql.json`, and its diff only turns `(uuid())` into `uuid()`. Any other file changed is a bug in step 2.

**6. Tests, Rust.** In `core/src/export/sql/tests.rs`, with `// AC: DB-11.2` above each function: the hard cases give the TypeScript bytes (a constant captured with Bun, as `MYSQL_EVERY_OPTION_SQL`), and `MariaDbDialect.default_value` for `uuid()`, `UUID()`, `uuid_v7()`, `uuid(1)`, `current_timestamp(3)` and `curdate()`. `export_fixtures.rs` covers the fixture by itself.

**7. The database test, `ts-core/export/sql-on-databases.test.ts`.**

- `ExportDialect` gets `"mariadb"`; `clientCommand` gives `["mariadb", "--user=root", "--password=root", "--batch"]` for it; `scriptInFreshDatabase` uses MySQL's form for both.
- Fixtures: `library_mariadb` (the part 2 dump) and `hard_cases_mariadb` (the encoded diagram, so an entry holds bytes or text). Test names start with `DB-11.2` for MariaDB and stay `EX-02.2` for the others. The hard cases' run also asks for `include_records`.
- `wrap_in_transaction` stays PostgreSQL only.

**8. CI, `.github/workflows/ci.yml`, the `sql` job.** A matrix entry after MySQL, and the job's comment names MariaDB LTS and DB-11.2:

```yaml
          - name: MariaDB 12.3
            dialect: mariadb
            image: mariadb:12.3
            health: --health-cmd "mariadb-admin ping --host=127.0.0.1 --user=root --password=root" --health-interval 5s --health-timeout 5s --health-retries 30
```

The image reads `MYSQL_ROOT_PASSWORD`, so `env` stays. Do not run `sync-required-checks.ts`; the adviser does. To try the test locally first: start `mariadb:12.3` (already downloaded) under a name of your own, set the three `SQL_DATABASE_...` variables, and remove that container afterwards.

## Steps

1. `git pull` on `feat/mariadb-dialect`.
2. Follow the Code section, TypeScript first, the fixtures, then Rust, then the CI matrix.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The export of the part 2 fixture's diagram is the same byte for byte in both cores, writes `uuid` and `inet6` as they are and `DEFAULT uuid()` without quotes or parentheses.
- `sql (MariaDB 12.3)` passes on the head commit and its log shows the DB-11.2 tests ran, not skipped.
- No MySQL or PostgreSQL export fixture changed, and every check on the head commit passes.

## Review before ending

- Read the job's log for the MariaDB entry: the test names and the server version.
- Tick this part in README Status and rewrite README Handoff.
