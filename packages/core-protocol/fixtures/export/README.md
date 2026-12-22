# Export fixtures

Shared answers of the `export` request (CR-03.7, CR-03.8): what the
TypeScript core exports for each diagram here, per format and scope. Both
cores must give exactly these file names, media types and texts, byte for
byte.

- TypeScript: `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`
  opens each diagram, sends each request and checks that each file equals
  the answers.
- Rust: `crates/dbtablesketch-core/tests/export_fixtures.rs` opens the same
  diagrams in the Rust core, sends each file's requests and compares the
  answers.

Each `<case>.json` belongs to the diagram
`packages/file-format/fixtures/valid/<case>.dbts.json`, and each
`sql-import/<fixture>.json` to the diagram that `open` makes of one of the
15 SQL import fixtures (`apps/web/src/lib/core/ts-core/import/sql/fixtures/`,
named as in `../sql-import/`: `real-dumps/pagila/postgresql.sql` is
`real-dumps-pagila-postgresql.sql.json`). Each file holds a list of
entries, `{ "format", "scope", "options", "filename", "mime", "text" }`:
the request's format, scope (`"all"` or `{ "ids": [...] }`) and options,
and the answer, with its bytes as UTF-8 text. The files are written with
`JSON.stringify(entries, null, 2)` and a newline.

| Case | What it covers |
| --- | --- |
| `blog` | JSON, DBML and SQL (PostgreSQL) of the whole diagram; DBML and SQL of the posts table alone; SQL with every option on |
| `empty` | JSON, DBML and SQL (MySQL) of a diagram with no objects; SQL with every option but the transaction, which MySQL refuses |
| `every-field` | JSON of the whole diagram; of the Sales group, which brings its tables, its note, the enum and schema they use and the one relationship between them, and leaves out the relationships to tables outside; of a table and a note outside the group (no relationship, enum or schema); the same for DBML; SQL (PostgreSQL) of the whole diagram with the default options, with every option on and without comments, and of the Sales group |
| `sql-import/*` | SQL of each SQL import fixture's diagram in its own dialect (MySQL, MariaDB, PostgreSQL or SQLite), with the default options and with every option on (no transaction for MySQL and MariaDB) |

The requests live in `exportRequestsByCase` in the TypeScript test (the
`sql-import/` requests in the same test's loop over the SQL fixtures). To add
an entry or rewrite the files after a deliberate change to the TypeScript
core, change that list and run from `apps/web`:

```
WRITE_EXPORT_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/export-fixtures.test.ts
```
