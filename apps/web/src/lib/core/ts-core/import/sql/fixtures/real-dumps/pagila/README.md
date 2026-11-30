# Pagila (PostgreSQL)

- Source: `pagila-schema.sql` from https://github.com/devrimgunduz/pagila at
  commit `6ea53f812254c91a602f61c0ef62beca3fa676b1`.
- License: PostgreSQL License, Copyright (c) 2015-2026, Devrim Gündüz, in
  `LICENSE.txt` (copied from the same commit).
- Dump: `postgresql.sql` is `pg_dump --schema-only pagila` from PostgreSQL
  18.7 after loading `pagila-schema.sql` only (the data scripts were not
  loaded). Its partitioned `payment` table brings 55 partitions, which
  pg_dump writes as tables of their own.
