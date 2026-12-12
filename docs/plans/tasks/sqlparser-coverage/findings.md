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
