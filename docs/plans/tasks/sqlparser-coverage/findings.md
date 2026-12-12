# sqlparser-coverage findings

What the spike measured, part by part. Numbers are copied from `spikes/sqlparser-coverage/results/`.

## Parse coverage (part 1)

sqlparser 0.64.0, `MySqlDialect {}` and `PostgreSqlDialect {}`, release build, one run on 2026-12-12. Copied from `spikes/sqlparser-coverage/results/parse-coverage.md`, which also has the kinds table and every failed statement with its line, kind and error.

| Dump | Dialect | Bytes | Whole file parses | Whole file ms | Statements | Parsed | Failed |
|---|---|---:|---|---:|---:|---:|---:|
| online shop (`shop-mysql.sql`) | mysql | 3384 | sql parser error: Expected: ROW LEVEL SECURITY, RULE, or TRIGGER after DISABLE, ... | 2.82 | 23 | 20 | 3 |
| online shop (`shop-postgresql.sql`) | postgresql | 3627 | sql parser error: Expected: {RENAME TO \| { RENAME \| ADD } VALUE}, found: OWNER a... | 0.55 | 35 | 32 | 3 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | mysql | 1937 | yes (4 statements) | 0.25 | 4 | 4 | 0 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | mysql | 7591 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 30, Column... | 0.41 | 84 | 81 | 3 |
| Neon (`hosted-dumps/neon.sql`) | postgresql | 5159 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.24 | 39 | 34 | 5 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | postgresql | 5594 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.22 | 43 | 38 | 5 |
| Supabase (`hosted-dumps/supabase.sql`) | postgresql | 7905 | sql parser error: Expected: {RENAME TO \| { RENAME \| ADD } VALUE}, found: OWNER a... | 0.44 | 89 | 85 | 4 |
| Sakila (`real-dumps/sakila/mysql.sql`) | mysql | 44058 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 1.51 | 343 | 336 | 7 |
| Chinook (`real-dumps/chinook/mysql.sql`) | mysql | 10986 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 0.23 | 75 | 74 | 1 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | mysql | 49650 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 0.89 | 350 | 349 | 1 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | 134729 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 3.13 | 604 | 472 | 132 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | postgresql | 11429 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.22 | 70 | 68 | 2 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | postgresql | 272373 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 4.34 | 1169 | 1017 | 152 |
| All 13 | | 558422 | 1 of 13 | | 2928 | 2610 | 318 |

### Whole file

Only PlanetScale (4 statements, no `SET`, no routines) parses as a whole file. Every other dump stops at its first unsupported statement: the psql meta command `\restrict <key>` on line 5 of every recent `pg_dump` output, `CREATE DATABASE ... /*!40100 DEFAULT CHARACTER SET ... */` at the top of every `mysqldump --databases` output, `ALTER TYPE ... OWNER TO` or `ALTER TABLE ... DISABLE KEYS` in the others. So the whole file times above measure tokenizing plus a parse that stops early, not a full parse (part 3 measures parse time). A Rust core cannot hand a dump to `Parser::parse_sql` as it is: it needs its own statement splitter, as the TypeScript importer has, and has to parse statement by statement so one unsupported statement does not lose the rest.

### Statement by statement

2928 statements, 2610 parsed (89.1 %), 318 failed. No statement parsed into an empty result and the tokenizer read every part of every dump (no tokenizer failures). The failures by kind and error, from the Failed statements table:

| Statements | Kind | What sqlparser does not read | Dumps | Matters for a diagram |
|---:|---|---|---|---|
| 110 | ALTER INDEX | `ALTER INDEX ... ATTACH PARTITION` | Pagila | no (partition index links) |
| 88 | ALTER SEQUENCE | no `ALTER SEQUENCE` at all: 50 `OWNER TO`, 38 `OWNED BY` | AdventureWorks 72, Pagila 13, Neon 2, shop 1 | no: the TypeScript importer passes over `ALTER SEQUENCE` and reads auto increment from `DEFAULT nextval(...)` |
| 68 | ALTER TABLE | `ALTER TABLE ... CLUSTER ON` | AdventureWorks | no |
| 10 | PSQL META COMMAND | `\restrict` and `\unrestrict` lines (not SQL) | the 5 recent `pg_dump` outputs | no, but the splitter must pass over them |
| 8 | ALTER DOMAIN | `ALTER DOMAIN ... OWNER TO` | AdventureWorks | no |
| 6 | ALTER TABLE | `ALTER TABLE ... ALTER COLUMN ... ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ... START WITH ...)`, the sequence options in parentheses | shop, Neon, RDS PostgreSQL 3, Supabase | **yes**: this is how `pg_dump` writes identity (auto increment) columns, which the TypeScript importer reads |
| 4 | CREATE DATABASE | `/*!40100 DEFAULT CHARACTER SET ... */` after the name | RDS MySQL, Sakila, Chinook, MediaWiki | no |
| 5 | CREATE PROCEDURE | MySQL procedures: `BEGIN` body (2), `READS SQL DATA` (3) | shop, RDS MySQL, Sakila | no (skipped on purpose) |
| 3 | CREATE FUNCTION | MySQL `CREATE DEFINER=... FUNCTION` | Sakila | no (skipped on purpose) |
| 3 | CREATE MATERIALIZED VIEW | `WITH NO DATA` | Pagila, AdventureWorks 2 | no (skipped on purpose) |
| 3 | ALTER TYPE | `ALTER TYPE ... OWNER TO` | shop, Supabase, Pagila | no |
| 2 | CREATE DOMAIN | `CREATE DOMAIN ... AS boolean NOT NULL` | AdventureWorks | no today: the TypeScript importer skips domains on purpose |
| 2 | ALTER PUBLICATION | no `ALTER PUBLICATION` at all: `OWNER TO` and `ADD TABLE ONLY` | Supabase | no |
| 2 | CONDITIONAL COMMENT ALTER TABLE | MySQL `ALTER TABLE ... DISABLE KEYS` and `ENABLE KEYS` | shop | no |
| 1 | CREATE TABLE | a PostgreSQL 18 virtual generated column, `GENERATED ALWAYS AS (...)` without `STORED` | Pagila (`public.film`) | **yes**: the whole table is lost |
| 1 | CREATE UNIQUE INDEX | `CREATE UNIQUE INDEX ... ON ONLY <table>` (a partitioned table) | Pagila (`payment_uuid_key`) | **yes**: one unique index lost |
| 1 | CREATE TRIGGER | `EXECUTE FUNCTION tsvector_update_trigger('fulltext', ...)` string arguments | Pagila | no (skipped on purpose) |
| 1 | CONDITIONAL COMMENT CREATE TRIGGER | MySQL `SIGNAL` in a trigger body | RDS MySQL | no (skipped on purpose) |

So 8 of the 318 failures lose something a diagram shows: 6 identity column definitions, 1 table and 1 unique index, all PostgreSQL. Every MySQL failure is a routine, a trigger, `CREATE DATABASE` options or `DISABLE KEYS`. The kinds a diagram is built from parse almost everywhere: `CREATE TABLE` 264 of 265, `CREATE INDEX` 50 of 50, `CREATE UNIQUE INDEX` 62 of 63, `COMMENT ON` 440 of 440, `CREATE TYPE` 3 of 3, and `ALTER TABLE` 574 of 648 (the 74 failures are the 68 `CLUSTER ON` and the 6 identity columns above). Whether the parsed statements carry the right tables, columns, keys, indexes, comments and enums is part 2.

### How the tokenizer reads dump syntax

- MySQL conditional comments (`/*!40101 SET ... */`): `MySqlDialect` turns on `supports_multiline_comment_hints`, so the tokenizer drops the `/*!` and the version digits and reads the inside as code. All 580 `/*!... SET ... */` statements parse, and so do the 17 views and 4 of the 5 triggers that mysqldump wraps in them. The `PostgreSqlDialect` keeps them as plain comments; the PostgreSQL dumps have none.
- `DELIMITER` blocks: sqlparser has no `DELIMITER` client command (the source has no handling for it), so the splitter cuts these blocks itself, like the TypeScript importer, and passes each block whole to the parser. A trigger body with inner `;` (`BEGIN ... END`) then parses; MySQL procedures and functions in those blocks do not (above).
- PostgreSQL dollar-quoted bodies (`$$ ... $$`, `$tag$ ... $tag$`): the tokenizer reads each as one string token, with no tokenizer failure in any dump, and every PostgreSQL `CREATE FUNCTION` parses.
- `COPY ... FROM stdin` data: the 0.64.0 tokenizer captures the rows up to `\.` as one `CopyData` token and the shop dump's `COPY` parses. The splitter keeps the data with its statement.
- psql meta commands (`\restrict <key>`): not SQL; the tokenizer reads a `\` token and the parser fails, which is what stops every recent `pg_dump` output as a whole file. The splitter treats each such line as its own statement (decision D5 in the README).

## Extraction (part 2)

sqlparser 0.64.0, one run on 2026-12-12. `src/extraction.rs` walks the statements that parsed (part 1) and keeps, per dump, the tables by qualified name (without PostgreSQL's `public`), their columns, keys, indexes and comments, the foreign keys and the enum types, then applies the model's index counting rule (a one-column primary key or B-tree unique key without a prefix length is a column flag, not an index; a second index with the same kind and parts is not added). The TypeScript importer's counts come from `typescript-counts.ts`, which calls `sqlImporter.parse` on the same 13 fixtures (`results/typescript-counts.json`). Copied from `spikes/sqlparser-coverage/results/extraction.md`, which also lists the differing names. Each cell is sqlparser / TypeScript importer / catalog, or sqlparser / TypeScript importer for the last four columns; **bold** marks a sqlparser number that differs from a reference.

| Dump | Dialect | Tables | Columns | Relationships | Indexes | Table comments | Column comments | Enums | Enum columns |
|---|---|---|---|---|---|---|---|---|---|
| online shop (`shop-mysql.sql`) | mysql | 3 / 3 / n/a | 17 / 17 / n/a | 2 / 2 / n/a | 3 / 3 / n/a | 1 / 1 | 1 / 1 | 0 / 0 | 1 / 1 |
| online shop (`shop-postgresql.sql`) | postgresql | 3 / 3 / n/a | 15 / 15 / n/a | 2 / 2 / n/a | 4 / 4 / n/a | 1 / 1 | 1 / 1 | 1 / 1 | 0 / 0 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | mysql | 4 / 4 / 4 | 18 / 18 / 18 | 3 / 3 / 3 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 1 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | mysql | 3 / 3 / 3 | 15 / 15 / 15 | 2 / 2 / 2 | 2 / 2 / 2 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Neon (`hosted-dumps/neon.sql`) | postgresql | 3 / 3 / 3 | 14 / 14 / 14 | 3 / 3 / 3 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | postgresql | 3 / 3 / 3 | 14 / 14 / 14 | 2 / 2 / 2 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Supabase (`hosted-dumps/supabase.sql`) | postgresql | 4 / 4 / 4 | 19 / 19 / 19 | 5 / 5 / 5 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |
| Sakila (`real-dumps/sakila/mysql.sql`) | mysql | 16 / 16 / 16 | 90 / 90 / 90 | 22 / 22 / 22 | 27 / 27 / 27 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 1 |
| Chinook (`real-dumps/chinook/mysql.sql`) | mysql | 11 / 11 / 11 | 64 / 64 / 64 | 11 / 11 / 11 | 12 / 12 / 12 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | mysql | 66 / 66 / 66 | 400 / 400 / 400 | 0 / 0 / 0 | 146 / 146 / 146 | 0 / 0 | 0 / 0 | 0 / 0 | 8 / 8 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | **69** / 70 / 70 | **461** / 476 / 476 | **31** / 36 / 36 | **135** / 140 / 140 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | postgresql | 11 / 11 / 11 | 64 / 64 / 64 | 11 / 11 / 11 | 12 / 12 / 12 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | postgresql | 68 / 68 / 68 | 456 / 456 / 456 | 89 / 89 / 89 | 23 / 23 / 23 | 68 / 68 | 359 / 359 | 0 / 0 | 0 / 0 |

### Differences and their reasons

Every difference is in Pagila, and every one comes from a part 1 parse failure:

- **1 table, 15 columns** (`film`): the `CREATE TABLE public.film` statement does not parse (its PostgreSQL 18 virtual generated column `length_hours ... GENERATED ALWAYS AS (...)` without `STORED`), so the whole table and its 15 columns are lost. Reason: parse failure from part 1.
- **5 relationships**: the 2 foreign keys from `film` (`language_id` and `original_language_id` to `language`) and the 3 to it (from `film_actor`, `film_category`, `inventory`). Their `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` statements parse; the extraction drops them because `film` is not there. So the one failed `CREATE TABLE` costs all 5 foreign keys that touch the table. Reason: parse failure from part 1.
- **5 indexes**: 4 on `film` (`fulltext`, `language_id`, `original_language_id`, `title`; their `CREATE INDEX` statements parse, the table is missing; `film`'s one-column primary key is a flag and would not count) and the unique index `payment (uuid, payment_date)`, whose `CREATE UNIQUE INDEX ... ON ONLY public.payment` does not parse. Reason: parse failures from part 1.

Not differences, listed in `extraction.md` under Unresolved references because both importers drop them the same way:

- Supabase: the foreign key from `members` to `auth.users`, a table in a schema the Supabase CLI leaves out of the dump (the TypeScript importer warns and drops it too, and the catalog count of 5 leaves it out).
- Pagila (`rental_by_category`) and AdventureWorks (`person.vstateprovincecountryregion`, `production.vproductanddescription`): unique indexes on materialized views, which neither importer turns into tables. In Pagila these sit next to the `film` references above.
- The 6 identity columns part 1 found failing (`ALTER TABLE ... ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)`) change no count here: the columns come from `CREATE TABLE`, only their identity (auto increment) flag is lost. Part 3 lists it as a gap.

No statement kind the extraction reads is missing, no counting rule differs, and there is no case where sqlparser reads a dump correctly and the TypeScript importer does not: on every dump without a parse failure that matters, the names (not only the counts) of tables, columns, relationships, indexes, commented tables and commented columns are the same on both sides. The enum counts agree too: PostgreSQL `CREATE TYPE ... AS ENUM` types are the payload's `enums`, and MySQL `ENUM(...)` columns (counted apart, decision D8) are inline column types on both sides.

### AST shapes for part 3

Values a diagram needs that the 0.64.0 AST holds in a shape a Rust core has to work around:

- MySQL index prefix lengths (`KEY (title(10))`) parse as a function call `Expr::Function` named after the column with one number argument, not as a column with a length. The reader has to know the table's columns to tell a prefix from an expression index. MediaWiki has 11 such indexes.
- Expression index parts come back only as sqlparser's own printing (`lower((email)::TEXT)`, keywords in upper case), not as written. Keeping the expression as the dump wrote it needs the statement's span and the source text.
- The MySQL table comment (`COMMENT='...'` after the column list) is a `SqlOption::Comment` among `CreateTable.table_options`, not `CreateTable.comment`.
- A column comment (`COMMENT ON COLUMN schema.table.column`) is one `ObjectName`; the reader splits the last part off as the column.
- Foreign keys reach the table they point at only by name, and `pg_dump` writes them after every table, so a Rust core resolves them at the end, as the TypeScript importer's builder does; an unknown target is a warning, not a parse error.
- `TableConstraint` has `PrimaryKeyUsingIndex` and `UniqueUsingIndex` (a key built on a named index), which name no columns; none of the 13 dumps writes one.

On all four counts (tables, columns, relationships, indexes), 12 of the 13 dumps match the TypeScript importer, and 10 of the 11 with catalog counts match the catalog; the one that matches neither is Pagila, short by the `film` table and the `ON ONLY` unique index that do not parse.

## Speed (part 3)

sqlparser 0.64.0, native release build on the owner's laptop (Apple silicon), one run of `cargo run --release -- --speed` on 2026-12-12. Copied from `spikes/sqlparser-coverage/results/speed.md`: 2 warm-up runs, then 15 timed runs per dump; split is the spike's `split_statements`, parse is `parse_statement` on every split statement, extract is `extraction::extract`, total is the three in a row. Times in ms, median / slowest.

Generated 1 MiB dump: `generate_sql` wrote 673 tables; the extraction read 673 tables, 672 relationships (expected 672), 20190 columns, 673 indexes, 4038 column comments, 0 lost references.

| Dump | Bytes | Statements | Split | Parse | Extract | Total median | Total slowest |
|---|---:|---:|---:|---:|---:|---:|---:|
| online shop (`shop-mysql.sql`) | 3384 | 23 | 0.14 / 0.21 | 0.26 / 0.36 | 0.02 / 0.06 | 0.41 | 0.59 |
| online shop (`shop-postgresql.sql`) | 3627 | 35 | 0.18 / 0.22 | 0.30 / 0.45 | 0.02 / 0.03 | 0.49 | 0.60 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | 1937 | 4 | 0.06 / 0.06 | 0.11 / 0.11 | 0.01 / 0.01 | 0.19 | 0.20 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | 7591 | 84 | 0.20 / 0.23 | 0.34 / 0.39 | 0.01 / 0.01 | 0.54 | 0.63 |
| Neon (`hosted-dumps/neon.sql`) | 5159 | 39 | 0.11 / 0.11 | 0.14 / 0.15 | 0.01 / 0.01 | 0.26 | 0.27 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | 5594 | 43 | 0.11 / 0.11 | 0.14 / 0.15 | 0.01 / 0.01 | 0.26 | 0.27 |
| Supabase (`hosted-dumps/supabase.sql`) | 7905 | 89 | 0.17 / 0.18 | 0.24 / 0.24 | 0.01 / 0.01 | 0.42 | 0.42 |
| Sakila (`real-dumps/sakila/mysql.sql`) | 44058 | 343 | 0.73 / 0.75 | 1.45 / 1.47 | 0.05 / 0.05 | 2.24 | 2.28 |
| Chinook (`real-dumps/chinook/mysql.sql`) | 10986 | 75 | 0.20 / 0.20 | 0.34 / 0.35 | 0.03 / 0.03 | 0.56 | 0.58 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | 49650 | 350 | 0.91 / 0.93 | 1.70 / 1.72 | 0.20 / 0.21 | 2.82 | 2.84 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | 134729 | 604 | 2.26 / 2.29 | 2.91 / 2.95 | 0.25 / 0.26 | 5.45 | 5.49 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | 11429 | 70 | 0.20 / 0.22 | 0.26 / 0.26 | 0.03 / 0.04 | 0.49 | 0.50 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | 272373 | 1169 | 4.63 / 4.89 | 5.93 / 6.10 | 0.53 / 0.67 | 11.08 | 11.29 |
| generated 1 MiB (PF-03.1 `generateSql`) | 1049883 | 5384 | 27.46 / 30.39 | 36.27 / 38.20 | 8.04 / 11.62 | 75.39 | 77.87 |

The TypeScript importer on the same input, `sqlImporter.parse` (split, parse and build the payload) on Bun 1.4.2, timed the same way by `typescript-speed.ts` (copied from `results/typescript-speed.md`, decision D11):

| Dump | Bytes | Tables | Relationships | Median | Slowest |
|---|---:|---:|---:|---:|---:|
| Pagila (`real-dumps/pagila/postgresql.sql`) | 134729 | 70 | 36 | 4.54 | 6.81 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | 272373 | 68 | 89 | 7.78 | 18.90 |
| generated 1 MiB (PF-03.1 `generateSql`) | 1049883 | 673 | 672 | 52.69 | 65.21 |

- **Native numbers are a lower bound.** The Rust core runs as WASM in the import Web Worker, which is slower than a native build; the factor was not measured here (no WASM runtime on the laptop; #307 measures size, not speed) (verify). PF-03.1's budget is the whole import in the browser under 1000 ms, of which reading the generated 1 MiB file takes 75.39 ms natively.
- The first run split the generated dump in 588.49 ms (total 633.57 ms): the spike's splitter counted lines from the file's start for every statement. With the count kept as it goes (decision D10) split takes 27.46 ms and the coverage and extraction results are unchanged.
- The TypeScript importer is faster than this spike on all three dumps (52.69 against 75.39 ms on 1 MiB). Part of the Rust total is tokenizing twice: the splitter tokenizes the whole dump to find each `;`, then `parse_statement` tokenizes each statement again. A core can tokenize once and hand each statement's tokens to `Parser::with_tokens_with_locations`, as `src/gap_workaround.rs` does; that saving was not measured.
- Extraction is small next to parsing on every dump (8.04 of 75.39 ms on 1 MiB).

## Gaps and workarounds (part 3)

Every gap parts 1 and 2 found. "How often" counts statements or values in the 13 dumps. Upstream state from `gh search issues` and `gh search prs` on `apache/datafusion-sqlparser-rs` and its changelogs, read 2026-12-12; "main" is the unreleased commit `2883117f` (2026-12-10), checked in a throwaway copy of the spike (`results/upstream-main-check.md`, decision D12).

| Gap | What is lost | How often | Upstream | Workaround | Proved |
|---|---|---|---|---|---|
| psql meta command lines (`\restrict`, `\unrestrict`) | nothing a diagram shows, but the whole file stops parsing at line 5 | 10 lines, the 5 recent `pg_dump` outputs | no issue or pull request found | our splitter cuts each such line out (D5) | yes, part 1 |
| No `DELIMITER`, so no whole file parse | 12 of 13 dumps stop at their first unsupported statement | every dump but PlanetScale | no issue or pull request found | our splitter (`DELIMITER` blocks, `;` tokens, `COPY` data), then parse statement by statement | yes, part 1 |
| `ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` | the identity (auto increment) flag | 6 columns in 4 dumps (online shop PostgreSQL, Neon, RDS PostgreSQL 3, Supabase) | no issue or pull request found; [#1079](https://github.com/apache/datafusion-sqlparser-rs/pull/1079) (2024) added `ADD GENERATED` without `SEQUENCE NAME`; still fails on main | token pre-pass that drops `SEQUENCE NAME <name>` (`src/gap_workaround.rs`), and an upstream pull request later | yes: 6 of 6 parse with their 5 sequence options, 1746 statements that parsed already give the same AST (`results/gap-workaround.md`) |
| PostgreSQL 18 virtual generated column (no `STORED`) | the `film` table, 15 columns, 5 foreign keys, 4 indexes | 1 table, Pagila | issue [#2407](https://github.com/apache/datafusion-sqlparser-rs/issues/2407) closed by [#2820](https://github.com/apache/datafusion-sqlparser-rs/pull/2820), merged 2026-11-21, after 0.64.0 (2026-11-09) | the next release; until then a warning and skip | yes, on main: `CREATE TABLE` 265 of 265 |
| `CREATE UNIQUE INDEX ... ON ONLY` | 1 unique index | 1, Pagila | [#2816](https://github.com/apache/datafusion-sqlparser-rs/pull/2816), merged 2026-11-21, after 0.64.0 | the next release; until then a warning and skip | yes, on main: `CREATE UNIQUE INDEX` 63 of 63 |
| MySQL index prefix length (`title(10)`) read as a function call | nothing, if the reader knows the table's columns | 11 indexes, MediaWiki | no issue or pull request found | reader rule: a one-argument call named after a column of the table is a prefix (part 2's `extraction.rs`) | yes, part 2: MediaWiki 146 of 146 indexes |
| Expressions only in sqlparser's printing (`lower((email)::TEXT)`) | the expression as the dump wrote it | every expression index part and column default | not searched | slice the source text by the expression's span (the AST carries spans; coverage of every node not checked) (verify) | no |
| MySQL table comment among table options | nothing, the reader looks in `table_options` | 1 table, online shop MySQL | not a bug | reader rule (part 2) | yes, part 2 |
| Statements a diagram does not need (`ALTER SEQUENCE`, `ALTER INDEX ... ATTACH PARTITION`, `CLUSTER ON`, MySQL routines and others) | nothing | 310 of the 318 failures | `ALTER INDEX ATTACH PARTITION` fixed on main ([#2817](https://github.com/apache/datafusion-sqlparser-rs/pull/2817)); `ALTER SEQUENCE` issue [#2876](https://github.com/apache/datafusion-sqlparser-rs/issues/2876) closed, pull requests open ([#2887](https://github.com/apache/datafusion-sqlparser-rs/pull/2887), [#2892](https://github.com/apache/datafusion-sqlparser-rs/pull/2892)) | skip with a warning, as the TypeScript importer does | yes, parts 1 and 2: no count depends on them |

On main the coverage run gives `| All 13 | | 558422 | 1 of 13 | | 2928 | 2722 | 206 |` and Pagila's extraction row `| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | 70 / 70 / 70 | 476 / 476 / 476 | 36 / 36 / 36 | 140 / 140 / 140 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |`: with the two upstream fixes all 13 dumps match the TypeScript importer and every catalog count. The identity pre-pass (`results/gap-workaround.md`):

- Statements that parsed before and parse to the same AST with the pre-pass: 1746
- Statements that parsed before and parse differently with it: 0
- Failing statements the pre-pass makes parse: 6
- Failing statements that still fail: 297

## Crate (part 3)

From crates.io (`/api/v1/crates/sqlparser` and its `versions`, saved to `~/prefetch/dbtablesketch/sqlparser-coverage/` on 2026-12-12), the changelogs in `changelog/` of the GitHub repository, and `cargo tree -e normal` and `cargo metadata` in the spike.

- License: Apache-2.0 (every version), compatible with AGPL-3.0. Dependencies with default features: `log` 0.4.35 (MIT OR Apache-2.0), `recursive` 0.1.1 and `recursive-proc-macro-impl` 0.1.1 (MIT), `stacker` 0.1.25, `psm` 0.1.32, `libc` 0.2.191, `cfg-if` 1.0.5 (all MIT OR Apache-2.0). `recursive`, `stacker` and `psm` come from the default `recursive-protection` feature (stack growth for deep expressions); `psm` builds a native object with `cc` and ships a precompiled one for `wasm32`. `default-features = false, features = ["std"]` leaves only `log`; its effect on the WASM build's size and on deep nesting is for #307 (verify).
- Releases in the last 12 months: 0.61.0 (2026-02-10), 0.62.0 (2026-05-07), 0.63.0 (2026-09-13), 0.64.0 (2026-11-09), so one every two to four months, with 66, 79, 87 and 186 commits. 88 versions since the start, still 0.x.
- Breaking changes: every release is a 0.x minor, so any of them may break callers. The 0.64.0 changelog lists 19 under Breaking changes (for example the `IN` expression variants merged into `Expr::In`, #2679); 0.61.0 to 0.63.0 have no such heading (0.62.0 lists one fix for a breaking change, #2224); their entries were not read one by one. The spike itself breaks on main: a new `TableConstraint::NotNull` variant makes its `match` non-exhaustive (`results/upstream-main-check.md`). Expect upgrades to need small code changes in the AST reader.
- Upkeep: an Apache DataFusion subproject (`apache/datafusion-sqlparser-rs`), 100,507,805 downloads, 23,255,823 recent ones (crates.io's last 90 days). Pull requests for the PostgreSQL syntax this spike met were opened on 2026-11-04 and merged on 2026-11-21 (#2816, #2817, #2820), and more are open. One open risk for untrusted input: [#3000](https://github.com/apache/datafusion-sqlparser-rs/issues/3000), exponential MySQL parse time on some failing `BINARY` chains.
- MSRV: no `rust-version` in its `Cargo.toml` (edition 2021); 0.64.0 builds on our pinned Rust 1.100.1 (this spike).

## Recommendation (part 3)

**Use sqlparser-rs with named workarounds** for the SQL DDL parsing row of D3.

Reasons, from the numbers above:

- Coverage: on sqlparser's main every statement a diagram is built from parses in all 13 real dumps except the 6 identity statements (which the pre-pass reads), and the extraction matches the TypeScript importer and every catalog count on all 13 dumps, by name. 310 of the 318 failures in 0.64.0 are statements a diagram does not need.
- Speed: the generated 1 MiB dump reads in 75.39 ms natively against PF-03.1's 1000 ms for the whole import. WASM is slower by a factor not measured here, so this is a lower bound, but the margin is wide.
- License and upkeep: Apache-2.0 with small MIT or Apache dependencies, an Apache project with releases every two to four months and fast fixes for PostgreSQL syntax.
- It gives MySQL, PostgreSQL, SQL Server and SQLite dialects from one parser; our own reader would have to grow each grammar by hand, the cost D3 picked sqlparser-rs to avoid. The TypeScript importer stays the reference: it is fast and already right on these dumps.

What CR-03 builds around it:

- Our own statement splitter (`DELIMITER`, psql meta commands, `COPY` data), tokenizing once and parsing each statement from its tokens, with every failed statement kept as a warning, never an error for the whole file.
- Our own AST reader to the model: foreign keys resolved at the end, MySQL prefix lengths, table comments from table options, `COMMENT ON COLUMN` names split, expression text sliced from the source by span.
- The identity pre-pass, until an upstream pull request for `SEQUENCE NAME` is released.
- An exact version pin, on the first release after 0.64.0 (it should hold #2816 and #2820, merged after 0.64.0) (verify), upgraded in its own pull request that runs the 13 fixtures.

Risks: 0.x AST changes on any release (19 breaking entries in 0.64.0, one more already on main), kept small by reading the AST in one module; WASM size, which #307 measures (sqlparser goes in `import.wasm`; D11's target is about 2 MB compressed); WASM speed (verify); slow parse paths on hostile input (#3000), so the import worker keeps a time limit.

Proposed D3 row and Status line:

```
| SQL DDL parsing | sqlparser-rs, pinned exactly, behind our own statement splitter and AST reader, with a token pre-pass for `AS IDENTITY (SEQUENCE NAME ...)` | Spike #306: reads every diagram statement in 13 real MySQL and PostgreSQL dumps except that identity form (fixed by the pre-pass); a 1 MiB dump in 75 ms native |

Status: SQL DDL parsing decided 2026-12-12 (spike #306; WASM size to confirm with #307); the other rows open (candidates)
```
