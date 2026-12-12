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
