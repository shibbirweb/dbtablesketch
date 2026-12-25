# Partitioned tables of MySQL and MariaDB (IM-07.1)

`mysql.sql` and `mariadb.sql` are the real output of `mysqldump` and
`mariadb-dump` on one schema written for this test suite, read by the shared
SQL fixture tests of both cores.

- Made on 2026-12-25 with MySQL 8.4.13 (`mysql:8.4`) and MariaDB 12.3.4
  (`mariadb:12.3`): `mysqldump --no-data metering` and
  `mariadb-dump --no-data metering`. The files are kept byte for byte.
- The tables are partitioned by range, by list, by range of columns with
  subpartitions, by linear hash and by key; `meters` has no partitions.
  `mysqldump` writes `PARTITION BY` in a version comment, `mariadb-dump`
  without one. Names and comments of partitions hold brackets in strings.
- No license file is needed: the schema was written for this project, and
  there are no data rows.
- The expected counts were counted by hand: 6 tables, 16 columns, no
  relationships and 4 indexes, three of them primary keys of two columns (a
  one-column primary key or unique key counts as a flag of its column, not as
  an index).
