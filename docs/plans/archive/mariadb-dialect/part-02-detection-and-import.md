# Part 2: Detection and import

## Goal

SQL from `mariadb-dump` is detected as MariaDB and imports with its own types and defaults (DB-02.3, DB-11.3); other MySQL style SQL is still detected as MySQL. The writer comes in part 3.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-02.3, DB-08.1 and DB-11.3.
3. The files the Code section names.

## Known facts

- Detection scores MySQL's signs against PostgreSQL's (`import/sql/dialect_detection.rs`, `sql-importer.ts`) and answers a flavor; MariaDB is read with the MySQL flavor. `mariadb dump` counts as a MySQL sign today, and `uuid` as a PostgreSQL sign.
- Both splitters already read the inside of `/*M!100100 ... */`.
- A real dump of MariaDB 12.3.4 was made on 2026-12-22 (`~/prefetch/dbtablesketch/mariadb-dialect/library-dump.sql`). Its header reads `-- MariaDB dump 10.20-12.3.4-MariaDB`, its server version `12.3.4-MariaDB-ubu2404`; it writes `/*M!100616 SET ... */`, `DEFAULT uuid()`, `current_timestamp()`, `bigint(20) unsigned`, and JSON columns as `longtext ... CHECK (json_valid(...))`.
- No existing SQL fixture holds `MariaDB` or `/*M!` (searched 2026-12-22), so none changes dialect.
- 13 SQL fixtures are listed in `packages/core-protocol/fixtures/sql-statements/statement-lines.json`; four Rust tests and three TypeScript tests read that list.

## Code

Files: new `apps/web/src/lib/core/ts-core/import/sql/fixtures/mariadb-dump/library.sql` and `README.md` beside it; `import/sql/sql-importer.ts`, `sql-statements.ts`, `dialect-detection.test.ts`, new `apps/web/src/lib/core/ts-core/import/mariadb-dump.test.ts`; `crates/dbtablesketch-core/src/import/sql/dialect_detection.rs`, `sql_parse.rs`, `statement_splitter.rs`, and the Rust tests that count the fixtures; the shared fixtures in `packages/core-protocol/fixtures/` (`sql-statements`, `sql-import`, `export`) and their READMEs; this README.

1. The fixture: copy `~/prefetch/dbtablesketch/mariadb-dialect/library-dump.sql` byte for byte to `mariadb-dump/library.sql` (`library-source.sql` beside it is the schema it came from). It is the real output of `mariadb-dump --no-data library` 12.3.4 on a schema written for this suite, so it needs no license file; the new `README.md` says so, with the command and the date (2026-12-22). By hand: 3 tables, 19 columns, 2 relationships, 2 indexes (one-column unique keys are column flags).
2. The sandbox line `/*M!999999\- enable the sandbox mode */` is a comment to every server: a version comment runs only on a server of at least that version, and 999999 is above every one. Today both splitters open it as a version comment, so `\- enable the sandbox mode` becomes tokens of the first statement. In both splitters, a version comment with the number 999999 is an ordinary block comment, skipped to its `*/`:
   - TypeScript, `scanBlockComment` (`sql-statements.ts:205`): capture the digits, name the number `neverRunVersion = "999999"`.
   - Rust, `versioned_comment_opener_length` (`statement_splitter.rs:409`): return `None` for those digits, `const NEVER_RUN_VERSION: &[u8] = b"999999"`.
3. Detection answers a dialect, not a flavor:
   - TypeScript: `detectSqlDialect(text): "mysql" | "mariadb" | "postgresql" | null`. New `mariadbSigns: RegExp[] = [/MariaDB dump/i, /\/\*M!\d+/, /\d-MariaDB\b/i]`. The MySQL sign `/mysqldump|MariaDB dump/i` stays as it is, so every score stays as it is.
   - The rule: score MySQL and PostgreSQL as today. With a MariaDB sign, the answer is `mariadb` unless PostgreSQL has more signs than MySQL (a tie counts as MariaDB: `uuid` is also a PostgreSQL sign). Without one, the answer is today's.
   - Rust: `detect_sql_dialect(text) -> Option<Dialect>`, `const MARIADB_SIGNS: [Sign; 3]` as small matchers beside `MYSQL_SIGNS`; `SqlFlavor::detected_dialect` goes, and `import_dialect` reads the flavor from `flavor_of_dialect` as it already does. Its tests compare with `Dialect` now.
4. Tests:
   - `dialect-detection.test.ts`: `DB-02.3 a mariadb-dump header, a /*M! comment and a -MariaDB server version are each detected as MariaDB`, `DB-02.3 MySQL style SQL without a MariaDB sign is still MySQL` (every existing MySQL sign), `DB-02.3 a PostgreSQL dump that names MariaDB in a comment is still PostgreSQL`; the same three in `dialect_detection.rs`.
   - Splitter: `the sandbox line of mariadb-dump is a comment`, in the statement lines fixture (both cores read it).
   - `mariadb-dump.test.ts`, written as `hosted-dumps.test.ts` is: `DB-11.3 a mariadb-dump imports with its own types and defaults`: detected as `mariadb`; the counts above; `branches.id` is `uuid` with the expression default `uuid()`; `sign_ins.ip_address` is `inet6` and `proxy_address` `inet4`; the only warning is `ON UPDATE current_timestamp()` of `branches.updated_at`; nothing is skipped; and opening the dump gives a MariaDB diagram with no `unknown_type` issue.
   - Rust: `// AC: DB-11.3` above a test in `tests/sql_import_payloads.rs` that names this fixture, or above the loop that reads it.
5. Shared fixtures: add `"mariadb-dump/library.sql": { "dialect": "mariadb", "lines": [...] }` to `statement-lines.json` (its README says how), then write the payload and the export files with their `WRITE_..._FIXTURES=1` commands. If a test reads the `dialect` there as a flavor, map `mariadb` to `mysql` in that test. The export file is written with MySQL's writer for now; part 3 rewrites it. Only new files and the `statement-lines.json` entry may appear in the diff of `packages/core-protocol/fixtures`, besides the READMEs.
6. 13 becomes 14 in: `sql_statement_lines.rs`, `sql_import_counts.rs` (`counts(3, 19, 2, 2)`), `sql_import_payloads.rs`, `parsed_import_round_trip.rs`, `export_fixtures.rs`, `statement-lines-fixture.test.ts`, `import-payloads-fixture.test.ts`, `export-fixtures.test.ts` and the three fixture READMEs.
7. Left as it is: MariaDB writes a `json` column as `longtext` with a `json_valid` check, and the import keeps that as written (D11).

## Steps

1. `git pull` on `feat/mariadb-dialect`.
2. Follow the Code section, TypeScript first, the fixtures, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A `mariadb-dump` fixture with `uuid` and `inet6` columns, `/*M!` comments and `DEFAULT uuid()` is detected as MariaDB and imports in both cores with the same result, no warnings about those columns, and the types and default kept.
- Every existing SQL fixture is still detected as the dialect it was.
- Every check on the head commit passes.

## Review before ending

- Compare the fixture's columns with the imported ones by hand for one table.
- Tick this part in README Status and rewrite README Handoff.
