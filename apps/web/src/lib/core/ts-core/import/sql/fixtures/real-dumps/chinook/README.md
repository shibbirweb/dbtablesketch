# Chinook (MySQL and PostgreSQL)

- Source: Chinook Database version 1.4.5,
  `ChinookDatabase/DataSources/Chinook_MySql.sql` and
  `Chinook_PostgreSql.sql` from https://github.com/lerocha/chinook-database
  at commit `7f67772503d71ba90f19283c38e93923addb43fa`.
- License: MIT, Copyright (c) 2008-2024 Luis Rocha, in `LICENSE.md`.
- Dumps: the scripts create and fill the database; only the schema was
  dumped. `mysql.sql` is `mysqldump --no-data --routines --skip-dump-date
  --databases Chinook` from MySQL 8.4.13; `postgresql.sql` is
  `pg_dump --schema-only chinook` from PostgreSQL 18.
