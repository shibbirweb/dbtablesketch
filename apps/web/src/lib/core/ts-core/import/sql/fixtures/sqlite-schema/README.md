# SQLite schema (DB-10.6)

`library.sql` is the real output of `.schema` in the `sqlite3` shell on a
schema written for this test suite, read by
`../../../sqlite-schema.test.ts` and the shared SQL fixture tests of both
cores.

- Made on 2026-12-23 with SQLite 3.51.0: the schema was read into an empty
  database, `ANALYZE` was run, and `sqlite3 library.db .schema` wrote the
  file. It is kept byte for byte.
- It holds what only SQLite writes: `AUTOINCREMENT` in a column and in a
  table's key, `WITHOUT ROWID` and `STRICT` tables, names in `"`, `[]` and
  backticks, a column without a type, the shell's own `sqlite_sequence` and
  `sqlite_stat1` tables, the comment after a view and a trigger with `;` in
  its body.
- No license file is needed: the schema was written for this project, and
  the table and column names are made up. There are no data rows.
- The expected counts were counted by hand: 5 tables, 25 columns,
  4 relationships and 3 indexes (a one-column primary key or unique key
  counts as a flag of its column, not as an index).
