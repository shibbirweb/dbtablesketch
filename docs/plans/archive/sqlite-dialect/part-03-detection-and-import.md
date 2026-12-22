# Part 3: Detection and import

## Goal

SQL with SQLite's signs is detected as SQLite (DB-10.7), and the `.schema` output of `sqlite3` imports with its types, keys, indexes and auto increment as they were (DB-10.6, DB-10.4).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.4, DB-10.6, DB-10.7, and `03-import-export.md`, IM-04.1.
3. The files the Code section names.

## Known facts

- Both importers read by flavor, MySQL's or PostgreSQL's (`import/sql/sql-statements.ts`, `import/sql/mod.rs`); SQLite gets one of its own.
- The fixture's source is ready: `~/prefetch/dbtablesketch/sqlite-dialect/library-source.sql`, and `library-schema.sql` beside it is the real `.schema` output of `sqlite3` 3.51.0 on it (2026-12-23, 52 lines).
- `.schema` writes `CREATE TABLE IF NOT EXISTS "library members"` for a name that needs quotes, keeps `[x y]` and backtick names as typed, and writes `CREATE TABLE sqlite_sequence(name,seq);`, `CREATE TABLE sqlite_stat1(tbl,idx,stat);` and a comment after a view (`/* member_loans(id,loan_count) */;`).
- A virtual table (`CREATE VIRTUAL TABLE ... USING fts5`) brings its own tables, whose names `.schema` writes in single quotes (`CREATE TABLE IF NOT EXISTS 'pages_data'(...)`). A single-quoted name is no name to our reader, so they are skipped and listed, which is right: leave it so.
- sqlparser 0.64.0's `SQLiteDialect` (probed 2026-12-23) parses every statement of the fixture, but not valid SQLite such as `UNSIGNED BIG INT`, `VARYING CHARACTER(255)`, `LONG INTEGER` or `UNIQUE (id) ON CONFLICT REPLACE` in the table's key lines. Its tokenizer reads `[a b]` as a quoted word with the quote style `[`.
- Checked in `sqlite3`: a type is any run of words, then an optional `(n)` or `(n,m)`, and nothing after it; `DEFAULT "x"` is the text `x`; `key` is a plain column name, `index` is refused bare; `]` cannot be written inside `[...]`; `main.z` is written back as `z`.
- No existing SQL fixture holds one of SQLite's signs (searched 2026-12-23).
- The file format refuses an empty type name (`minLength: 1`).

## Code

Files: `dialect-conversion/dialect-conversions.ts` and `dialect_conversion/conversions.rs` (step 1); in `apps/web/src/lib/core/ts-core/import/sql/`: `sql-statements.ts`, `sql-importer.ts`, `token-reader.ts`, `column-definition.ts`, `table-constraint.ts`, `statement-kinds.ts`, `sql-schema-builder.ts`, new `fixtures/sqlite-schema/library.sql` and `README.md`; new `import/sqlite-schema.test.ts`; in `crates/dbtablesketch-core/src/import/sql/` their twins; the shared fixtures in `packages/core-protocol/fixtures/`; `website/lib/landing/product-facts.ts` and its test; this README. A commit of its own for step 1.

1. D13 first. In `sqliteToMysql` and `sqliteToPostgresql` (Rust: the same lists), replace `sqliteInteger` with one shared list: `integer`, `int`, `smallint`, `mediumint`, `tinyint`, `int2`, `int4` and `int8`, each `exact` to `bigint` with empty params. `tinyint(1)` stays what it is today (kept for MySQL and MariaDB, `boolean` for PostgreSQL), so its `fromParams: [1]` entry goes before. Tests, both cores: `DB-10.8 a foreign key matches its key after MySQL to SQLite and back` for keys that count of `int`, `smallint unsigned` and `bigint`, each with a foreign key of the same type; and that `tinyint(1)` survives. Update the part 2 tests that expect `int` to stay.
2. The flavor `"sqlite"` / `SqlFlavor::Sqlite` with `SQLiteDialect`; `flavorOfDialect` and `flavor_of_dialect` read `sqlite` with it. Go through every place that compares a flavor. Rust's `read_name` lowers the case of every flavor but MySQL's: make it lower only PostgreSQL's, as TypeScript does. The message for a dialect that cannot be read becomes "SQL import reads MySQL, MariaDB, PostgreSQL and SQLite for now, not sqlserver".
3. Splitter:
   - `[` opens a quoted name that ends at the first `]`, no doubling (Rust: a scan of its own, not `closing_quote_end`). In the other flavors `[` stays a symbol.
   - A trigger stays whole: when the statement starts with `CREATE`, optionally `TEMP` or `TEMPORARY`, then `TRIGGER`, a `;` ends it only when the token before it is the word `END` and the one before that a `;`. This is the shell's own rule, so `CASE ... END;` inside does not end it. Any other `;` in it is a symbol token. In Rust keep in `StatementProgress` only what the rule needs. No backslash escapes, no `#` comments, no version comments, no dollar strings.
4. Detection. SQLite's signs: `/\bAUTOINCREMENT\b/i`, `/\bWITHOUT\s+ROWID\b/i`, `/\)\s*STRICT\s*([;,]|$)/i`, `/\bsqlite_sequence\b/i` and `/\bPRAGMA\s+\w/i` (`.dump` starts with one). With one of them the answer is `sqlite`, before MySQL and PostgreSQL are scored, unless the text has a sign SQLite SQL never holds: `ENGINE=`, `AUTO_INCREMENT`, a `mysqldump`, `MariaDB dump`, `pg_dump` or `PostgreSQL database dump` header, `/*!` or `/*M!` with digits, `CREATE TYPE`, `OWNER TO`, `::` before a letter, `nextval(`. Reuse the existing matchers for those by naming them, so no expression is written twice. A backtick, `DATETIME`, `UNSIGNED` or `UUID` never argues against SQLite. In Rust, small matchers as the others are.
5. No sqlparser parse for SQLite (D14): `read_statement` asks for the parse only when the flavor needs one; put that on `SqlFlavor` (`needs_parsed_statements`), not as a comparison in the reader. A tokenizer error still makes the statement a warning and a skipped entry.
6. Columns (`readColumnType`, only for SQLite):
   - The type is every word (or quoted name) up to `(`, the end, or a word that starts a column constraint: `CONSTRAINT`, `PRIMARY`, `NOT`, `NULL`, `UNIQUE`, `CHECK`, `DEFAULT`, `COLLATE`, `REFERENCES`, `GENERATED`, `AS`; then the params. The words are joined by one space, in lower case as today, with no alias: `unsigned big int`, `double precision`. Never serial, never an array, `unsigned` always false: the word is part of the name. No enum lookup.
   - No type at all: the column is imported as `blob` (D15) with the warning `Column <table>.<column> has no type; it was imported as blob, which SQLite treats the same`.
   - `PRIMARY KEY` may be followed by `ASC` or `DESC`: take it quietly. `ON CONFLICT <word>` after any constraint, in a column or a table's key line, is taken and warned about: `<table>: ON CONFLICT REPLACE is not kept` (with `Column <table>.<column>` for a column's).
   - `DEFAULT "x"` is the string `x`, as in MySQL.
7. Table lines: SQLite's constraint words are `CONSTRAINT`, `PRIMARY`, `UNIQUE`, `FOREIGN` and `CHECK`. `PRIMARY KEY (id AUTOINCREMENT)` sets `auto_increment` on that column. A `PRIMARY KEY` without `AUTOINCREMENT` leaves the flag off (DB-10.4).
8. After the columns, for SQLite: `WITHOUT ROWID` and `STRICT` each give the warning `Table <table>: WITHOUT ROWID is not kept` (or `STRICT`), on their own line.
9. A `CREATE TABLE` whose name starts with `sqlite_` (any case) is `builder.skip`ped with its summary, in this flavor only. `PRAGMA` joins the words of session setup. `main.` before a name is the diagram's own schema, as PostgreSQL's `public` is: one helper for "the default schema's name of this flavor", used by the three places that test for `public`.
10. The fixture: copy `library-schema.sql` byte for byte to `fixtures/sqlite-schema/library.sql`, with a README as `mariadb-dump/` has (written for this suite, the command, the version, the date). Counted by hand: 5 tables, 25 columns, 4 relationships, 3 indexes (`loans_by_member`, `members_lower_email` and the primary key of `loan_events`; one-column unique keys, the partial `open loans` too, are column flags as in the other dialects). `statement-lines.json` gets `"sqlite-schema/library.sql": { "dialect": "sqlite", "lines": [1, 8, 9, 17, 26, 36, 42, 43, 44, 45, 47, 52] }`. Write the payload with `WRITE_SQL_IMPORT_FIXTURES=1` and read it against the SQL by hand. 14 becomes 15 in the tests and READMEs that count the fixtures (`grep -rn "14" ` in the files part 2 of `archive/mariadb-dialect` lists in its step 6), and `sql_import_counts.rs` gets `counts(5, 25, 4, 3)`.
11. SQL export of a SQLite diagram is still `unsupported`: `export-fixtures.test.ts` and `export_fixtures.rs` pass over fixtures whose dialect is `sqlite`, each with a comment that part 4 removes it, and say so in Handoff. The other 14 stay checked.
12. Tests that use SQLite as the dialect that cannot be read take `sqlserver` instead: `import.test.ts` (IM-02.1), `dialect-detection.test.ts` (DB-05.2, "SQL with no signs"), `import/tests.rs` and `import/sql/tests.rs`. Add `DB-05.2 SQL with no signs imported into a SQLite diagram reads as SQLite`.
13. New tests:
    - `dialect-detection.test.ts` and `dialect_detection.rs`: `DB-10.7` for each sign alone and with backticks, `DATETIME` and `UUID` beside it; a MySQL dump whose rows hold the text `sqlite_sequence` stays MySQL; a PostgreSQL function `... IMMUTABLE STRICT AS` stays PostgreSQL.
    - Splitter, both cores: the trigger with `CASE ... END` and a `;` inside a string is one statement; `[a;b]` is one name.
    - `sqlite-schema.test.ts`, written as `mariadb-dump.test.ts` is: `DB-10.6 the .schema output of sqlite3 imports` (detected as `sqlite`, the counts, the names from `"`, `[]` and backticks, the inline and table foreign keys with their actions, `skipped` holding the two `sqlite_` tables, the view and the trigger, and the exact warnings: `notes` without a type, the computed `title_length`, `WITHOUT ROWID` twice, `STRICT` once, the partial index); `DB-10.4 importing keeps auto increment as it was` (`branches.id` and `loans.id` on, `library members.id` off); no `unknown_type` issue.
    - A small one for the type words, `ON CONFLICT` and `DEFAULT "x"`, in both cores.
    - Rust: `// AC: DB-10.6 (the fixture `sqlite-schema/library.sql`)` above the payload test, `// AC: DB-10.7` above the detection tests, `// AC: DB-10.4` above one that reads the flag.
14. The website's facts test compares with `flavorOfDialect`: SQLite joins `sqlImportDatabases` and `supportedDatabases` in `product-facts.ts`, its comment there is corrected, and the names test reads `MySQL, MariaDB, PostgreSQL or SQLite`. `designDatabases` and `sqlExportDatabases` wait for parts 4 and 5. Run `bun test lib/landing` in `website/`.
15. No CHANGELOG line and nothing in `docs/wiki/`: part 5 adds the line.

## Steps

1. `git pull` on `feat/sqlite-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, the fixture, then Rust.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The `.schema` fixture imports without an error in both cores, `sqlite_` tables skipped, `WITHOUT ROWID` and `STRICT` listed as not kept.
- No existing SQL fixture changes its detected dialect.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no MySQL, MariaDB or PostgreSQL result changed.
- Tick this part in README Status and rewrite README Handoff.
