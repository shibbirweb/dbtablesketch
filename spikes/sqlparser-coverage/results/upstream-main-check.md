# Upstream main check

Copied from a throwaway copy of this spike (`~/prefetch/dbtablesketch/sqlparser-coverage/main-check`, its build removed with `cargo clean` after the run) built with `sqlparser = { git = "https://github.com/apache/datafusion-sqlparser-rs", branch = "main" }` at commit `2883117f` (2026-12-10), unreleased after 0.64.0. It did not build as it is: `main` adds `TableConstraint::NotNull`, so the copy's `add_constraint` match got one more ignored arm. Nothing else changed. Run on 2026-12-12 with `cargo run --release`.

## Parse summary

| Dump | Dialect | Bytes | Whole file parses | Whole file ms | Statements | Parsed | Failed |
|---|---|---:|---|---:|---:|---:|---:|
| online shop (`shop-mysql.sql`) | mysql | 3384 | sql parser error: Expected: ROW LEVEL SECURITY, RULE, or TRIGGER after DISABLE, ... | 2.70 | 23 | 20 | 3 |
| online shop (`shop-postgresql.sql`) | postgresql | 3627 | sql parser error: Expected: {RENAME TO \| { RENAME \| ADD } VALUE}, found: OWNER a... | 0.41 | 35 | 32 | 3 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | mysql | 1937 | yes (4 statements) | 0.34 | 4 | 4 | 0 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | mysql | 7591 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 30, Column... | 0.40 | 84 | 81 | 3 |
| Neon (`hosted-dumps/neon.sql`) | postgresql | 5159 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.23 | 39 | 34 | 5 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | postgresql | 5594 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.23 | 43 | 38 | 5 |
| Supabase (`hosted-dumps/supabase.sql`) | postgresql | 7905 | sql parser error: Expected: {RENAME TO \| { RENAME \| ADD } VALUE}, found: OWNER a... | 0.38 | 89 | 85 | 4 |
| Sakila (`real-dumps/sakila/mysql.sql`) | mysql | 44058 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 1.77 | 343 | 336 | 7 |
| Chinook (`real-dumps/chinook/mysql.sql`) | mysql | 10986 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 0.23 | 75 | 74 | 1 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | mysql | 49650 | sql parser error: Expected: end of statement, found: DEFAULT at Line: 22, Column... | 0.88 | 350 | 349 | 1 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | 134729 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 3.31 | 604 | 584 | 20 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | postgresql | 11429 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 0.22 | 70 | 68 | 2 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | postgresql | 272373 | sql parser error: Expected: an SQL statement, found: \ at Line: 5, Column: 1 | 5.11 | 1169 | 1017 | 152 |
| All 13 | | 558422 | 1 of 13 | | 2928 | 2722 | 206 |

## Kinds of the gaps (0.64.0 parsed / failed: ALTER INDEX 0 / 110, ALTER TABLE 574 / 74, CREATE TABLE 264 / 1, CREATE UNIQUE INDEX 62 / 1)

| Kind | Parsed | Failed |
|---|---:|---:|
| ALTER INDEX | 110 | 0 |
| ALTER TABLE | 574 | 74 |
| CREATE TABLE | 265 | 0 |
| CREATE UNIQUE INDEX | 63 | 0 |

## Extraction counts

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
| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | 70 / 70 / 70 | 476 / 476 / 476 | 36 / 36 / 36 | 140 / 140 / 140 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | postgresql | 11 / 11 / 11 | 64 / 64 / 64 | 11 / 11 / 11 | 12 / 12 / 12 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | postgresql | 68 / 68 / 68 | 456 / 456 / 456 | 89 / 89 / 89 | 23 / 23 / 23 | 68 / 68 | 359 / 359 | 0 / 0 | 0 / 0 |
