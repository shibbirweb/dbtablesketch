# MariaDB dump (DB-11.3)

`library.sql` is the real output of `mariadb-dump` on a schema written for
this test suite, read by `../../../mariadb-dump.test.ts` and the shared
SQL fixture tests of both cores.

- Made on 2026-12-22 with MariaDB 12.3.4 (the `mariadb:12.3` Docker image):
  `mariadb-dump --no-data library`. The file is kept byte for byte.
- It holds what only MariaDB writes: the sandbox line, the
  `-- MariaDB dump` header, `/*M!` version comments, the types `uuid`,
  `inet4` and `inet6`, and the defaults `uuid()` and `current_timestamp()`.
- No license file is needed: the schema was written for this project, and
  the table and column names are made up. There are no data rows.
- The expected counts were counted by hand: 3 tables, 19 columns,
  2 relationships and 2 indexes (a one-column primary key or unique key
  counts as a flag of its column, not as an index).
