# Speed

Written by `cargo run --release -- --speed` in `spikes/sqlparser-coverage` (sqlparser 0.64.0, native release build); rewritten on every run. Per dump: 2 warm-up runs, then 15 timed runs. Split is `split_statements`, parse is `parse_statement` on every split statement, extract is `extraction::extract` on the parsed statements, total is the three in a row. Times in ms, median / slowest.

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
