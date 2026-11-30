# Sakila (MySQL)

- Source: Sakila sample database, version 1.5, `sakila-schema.sql` from
  https://downloads.mysql.com/docs/sakila-db.tar.gz (documentation:
  https://dev.mysql.com/doc/sakila/en/), downloaded 2026-11-30.
- License: New BSD, Copyright (c) 2006, 2026, Oracle and/or its affiliates.
  The notice from the source script is in `LICENSE.txt`.
- Dump: `mysql.sql`, `mysqldump --no-data --routines --skip-dump-date
  --databases sakila` from MySQL 8.4.13 after loading `sakila-schema.sql`
  only (the data script was not loaded).
