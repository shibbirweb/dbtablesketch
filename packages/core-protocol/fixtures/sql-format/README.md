# SQL and how it is formatted

Cases for `sql.format` (TL-01, `docs/plans/09-core-interface.md`, Tools).
`cases.json` lists them: a case formats its `input` in its `dialect` with its
`options` and must give exactly `<name>.sql`; formatting that again gives the
same text.

- Rust: `crates/dbtablesketch-core/tests/sql_format_fixtures.rs`
- WebAssembly: `crates/dbtablesketch-wasm/tests/sql-format.test.ts`

The TypeScript core has no formatter and answers `unsupported`.

`options.input.sql` is formatted once for each value of each option
(TL-01.2), and each dialect has an input of its own syntax (TL-01.3). To
change a case, change its input or options, then write the expected files
again and read what changed before committing:

```sh
WRITE_SQL_FORMAT_FIXTURES=1 cargo test -p dbtablesketch-core --test sql_format_fixtures
```
