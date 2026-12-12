# sqlparser-coverage spike (#306)

Measures how much of each SQL fixture the TypeScript importer is tested on
(13 MySQL and PostgreSQL dumps in
`apps/web/src/lib/core/ts-core/import/sql/fixtures/`) sqlparser-rs 0.64.0
parses, to confirm or change the SQL DDL parser choice in D3
(`docs/plans/04-decisions.md`). The plan and the findings are in
`docs/plans/tasks/sqlparser-coverage/`.

This crate lives on the `spike/sqlparser-coverage` branch only and is never
merged. It is a standalone Cargo package with its own empty `[workspace]`
table, so the repository's workspace, `cargo test` and CI never build it.

## Run

```sh
bun spikes/sqlparser-coverage/typescript-counts.ts   # from the repository root
cd spikes/sqlparser-coverage
cargo run --release
cargo clean
```

The first line writes `results/typescript-counts.json`, what the TypeScript importer reads from
the same dumps. `cargo run` prints the parse summary table and rewrites
`results/parse-coverage.md` and `results/extraction.md`.

## Files

- `src/fixtures.rs`: the 13 dumps and their dialects.
- `src/statement_splitter.rs`: cuts a dump into statements (MySQL
  `DELIMITER` blocks, psql meta command lines, `;` tokens from sqlparser's
  own tokenizer) and names each statement's kind.
- `src/main.rs`: parses each dump as a whole file and statement by
  statement, and writes the reports.
- `src/extraction.rs`: reads tables, columns, relationships, indexes,
  comments and enums out of the parsed statements and counts them the way
  the diagram model keeps them.
- `src/reference_counts.rs`: the catalog counts from the TypeScript tests,
  and `results/typescript-counts.json`.
- `src/extraction_report.rs`: writes `results/extraction.md`.
- `typescript-counts.ts`: runs the TypeScript importer on the same 13 dumps
  (Bun, from the repository root).
- `results/`: the output of the last run.
