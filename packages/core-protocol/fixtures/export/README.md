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
`packages/file-format/fixtures/valid/<case>.dbts.json` (each
`online-shop-<dialect>.json` to `../online-shop/<dialect>.dbts.json`, and
`markdown-hard-text.json` and `sqlserver-hard-cases.json` to the file of
that name in `diagrams/`, which the TypeScript test writes from
`markdown-ai-hard-cases.ts` and `sqlserver-hard-cases.ts`), and each
`sql-import/<fixture>.json` to the diagram that `open` makes of one of the
19 SQL import fixtures (`apps/web/src/lib/core/ts-core/import/sql/fixtures/`,
named as in `../sql-import/`: `real-dumps/pagila/postgresql.sql` is
`real-dumps-pagila-postgresql.sql.json`). Each file holds a list of
entries, `{ "format", "scope", "options", "filename", "mime", "text" }`:
the request's format, scope (`"all"` or `{ "ids": [...] }`) and options,
and the answer, with its bytes as UTF-8 text. The files are written with
`JSON.stringify(entries, null, 2)` and a newline.

| Case | What it covers |
| --- | --- |
| `blog` | JSON, DBML and SQL (PostgreSQL) of the whole diagram; DBML and SQL of the posts table alone; SQL with every option on; Markdown for AI of the whole diagram and of the posts table |
| `empty` | JSON, DBML and SQL (MySQL) of a diagram with no objects; SQL with every option but the transaction, which MySQL refuses; Markdown for AI, which has no section |
| `every-field` | JSON of the whole diagram; of the Sales group, which brings its tables, its note, the enum and schema they use and the one relationship between them, and leaves out the relationships to tables outside; of a table and a note outside the group (no relationship, enum or schema); the same for DBML; SQL (PostgreSQL) of the whole diagram with the default options, with every option on and without comments, and of the Sales group; Markdown for AI of the same three scopes |
| `online-shop-*` | Markdown for AI of the online shop in each dialect, whole and of two tables with foreign keys to tables outside; its SQL with every option on, where MySQL, MariaDB and SQL Server leave out what they refuse (an enum without values, a table without columns, `SET NULL` on a column that is never null) and SQLite leaves out the table without columns |
| `markdown-hard-text` | Markdown for AI of a diagram whose names, comments and SQL hold what Markdown reads as its own (pipes, backslashes, backticks, HTML, line breaks), with composite keys, two schemas and names above U+FFFF; whole and of one table |
| `sqlserver-hard-cases` | SQL of a SQL Server diagram with every kind of object, with every option on, with the default options and without comments |
| `sql-import/*` | SQL of each SQL import fixture's diagram in its own dialect (MySQL, MariaDB, PostgreSQL, SQLite or SQL Server), with the default options and with every option on (no transaction for MySQL and MariaDB) |

The requests live in `exportRequestsByCase` and `exportCases` in the TypeScript test (the
`sql-import/` requests in the same test's loop over the SQL fixtures). To add
an entry or rewrite the files after a deliberate change to the TypeScript
core, change that list and run from `apps/web`:

```
WRITE_EXPORT_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/export-fixtures.test.ts
```
