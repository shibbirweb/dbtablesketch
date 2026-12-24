# Search fixtures

Shared queries for `search` (CR-03.9): both cores' tests open every
`<case>.dbts.json` here, run each query in `<case>.search.json` on it and
must give exactly its `expected` matches, in the same order (ids, names,
scores and column types).

- TypeScript: `apps/web/src/lib/core/ts-core/search-fixtures.test.ts`
- Rust: `crates/dbtablesketch-core/tests/search_fixtures.rs`

Each query is `{ query, limit, match?, expected }`; without `match` it is
`fuzzy`, the default.

| Case | What it covers |
| --- | --- |
| `blog` | The conformance suite's blog diagram with the queries of the search checks and `search.test.ts`: every match rule, `table.column`, the limit, blank and letters-only queries |
| `names` | Names that tie on score (`id`, `Id`, `ID`; the order of ties), accents (`café`, `Über`), case mappings that change the length (`İndex_no`), names outside the Basic Multilingual Plane (`📦 packages`, where lengths and positions count UTF-16 code units), CJK names and a named enum array type |
| `schemas` | Tables outside the default schema found by `core.`, `core.users` and `core.users.em` with every match rule; a query without a dot, the default schema and a schema named `public` stay as they were |
| `schemas-mysql` | The same queries where the dialect has no schemas find nothing |

To change a case, change its document, run the TypeScript core's
`searchDocument` on each query and write its result as `expected`; then
both tests must pass.
