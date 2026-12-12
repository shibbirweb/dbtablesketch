# Part 3: Recommendation for D3

## Goal

`findings.md` ends with the parse time on every dump and on a generated 1 MiB dump (the PF-03.1 budget is a 1 MiB import under 1 s), the gaps parts 1 and 2 found with a workaround for each, the crate's license, release pace and upkeep, and a recommendation for the SQL DDL parsing row of D3: use sqlparser-rs as it is, use it with named workarounds, or write our own reader.

## Read first

- `README.md` (rules, D1 to D9) and the Handoff.
- `findings.md`, all of it (Parse coverage, Extraction, AST shapes for part 3).
- `spikes/sqlparser-coverage/src/main.rs` lines 54 to 100 (`main`) and the signatures of `split_statements` (`src/statement_splitter.rs`), `parse_statement` (`src/main.rs`) and `extraction::extract` (`src/extraction.rs` line 106).
- `apps/web/tests/performance/import-speed.spec.ts` lines 28 to 95 (`columnsPerTable`, `columnShapes`, `tableName`, `generateSql`: the 1 MiB PostgreSQL file PF-03.1 imports).
- `docs/plans/04-decisions.md` lines 47 to 65 (D3) and the D11 lines on the WASM size target (grep `2 MB`).
- `spikes/sqlparser-coverage/typescript-counts.ts` (how the TypeScript importer is called on Bun).

## Known facts

- (2026-12-12, adviser) PF-03.1's budget: a generated 1 MiB PostgreSQL file imported through the real editor in under 1 s, measured in the browser; the TypeScript importer reads it in a Web Worker. The Rust core will run as WASM in the same worker, which is slower than a native build (verify the factor; #307 measures WASM size, not speed). Native numbers here are a lower bound, so say that next to them.
- (2026-12-12, adviser) Parts 1 and 2 found these gaps: psql meta command lines, no `DELIMITER`, so no whole file parse (an own splitter is needed); `ALTER TABLE ... ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` (6 identity flags); PostgreSQL 18 virtual generated columns without `STORED` (the whole `film` table and its 5 foreign keys); `CREATE UNIQUE INDEX ... ON ONLY` (1 index); MySQL index prefix lengths read as function calls; expressions only in sqlparser's own printing; MySQL table comments among table options. Everything else a diagram needs matched the TypeScript importer by name.
- (2026-12-12, adviser) sqlparser is an Apache DataFusion subproject (`apache/datafusion-sqlparser-rs` on GitHub), Apache-2.0, 0.x versions, so its AST may change on any release.
- (2026-12-12, adviser) `Dialect` has hooks (`parse_statement`, `parse_prefix`, `parse_column_option` and others; grep `fn parse_` in `~/.cargo/registry/src/*/sqlparser-0.64.0/src/dialect/mod.rs`) a custom dialect can override to read syntax the built-in dialects do not.

## Code

Files: `spikes/sqlparser-coverage/src/speed.rs` (new), `src/main.rs` (a `--speed` argument, so the coverage run stays as it is), `spikes/sqlparser-coverage/typescript-speed.ts` (new), `results/speed.md`, optionally `src/gap_dialect.rs` (step 3), `spikes/sqlparser-coverage/README.md`, this plan's `findings.md`.

1. `speed.rs`: a Rust port of `generateSql(1024 * 1024)` (same table names, 30 columns, the same column shapes, `REFERENCES` to the previous table, one `CREATE INDEX` per table, a `COMMENT ON COLUMN` every fifth column). For each of the 13 fixtures and the generated file, time split + parse every statement + `extraction::extract` together and each of the three apart: 2 warm-up runs, then 15 timed runs, report the median and the slowest in ms. Write `results/speed.md` (dump, bytes, statements, split, parse, extract, total median, total slowest) and print it. Check that the generated file extracts the table count `generateSql` reports and as many relationships as tables minus one.
2. `typescript-speed.ts` (run on Bun from the repository root, like `typescript-counts.ts`): the same generator (import it or copy it; if copied, say the source in a comment), then `sqlImporter.parse` timed the same way (2 warm-ups, 15 runs, median and slowest) on the generated file and on AdventureWorks and Pagila. Append the numbers to `results/speed.md` through a JSON file the Rust run reads, or write them in a second table in the same file (`results/typescript-speed.md`); say which in Decisions.
3. Gaps: for each gap in Known facts, look for an upstream issue or pull request (`gh search issues --repo apache/datafusion-sqlparser-rs "<syntax>"` and `gh search prs ...`; read titles and states only, never comment) and a newer release that fixes it (`cargo search sqlparser`, the CHANGELOG in the GitHub repository with `curl`). If one gap can be read with a custom dialect hook in under about 60 lines (for example `ON ONLY` or `ADD GENERATED ... (SEQUENCE NAME ...)`), try it in `src/gap_dialect.rs` on the failing statements only and record whether it works; do not try them all.
4. Crate facts: license; releases in the last 12 months with dates (`curl -s https://crates.io/api/v1/crates/sqlparser/versions` with a plain `User-Agent: sqlparser-coverage-spike` header, save to `~/prefetch/dbtablesketch/sqlparser-coverage/`); how often the AST changed in a way that breaks callers (from the changelog headings, roughly); its dependencies with default features (`cargo tree -e normal` in the spike); MSRV against our pinned Rust 1.100.1.
5. `findings.md`, four sections:
   - `## Speed (part 3)`: the table copied from `results/speed.md` and the TypeScript numbers, with the native-is-a-lower-bound note.
   - `## Gaps and workarounds (part 3)`: one row per gap: what is lost, how often in the 13 dumps, upstream state with link, and the workaround (our splitter, a custom dialect hook, an upstream pull request, a text pre-pass, or a warning and skip) with whether step 3 proved it.
   - `## Crate (part 3)`: the facts from step 4.
   - `## Recommendation (part 3)`: one of the three options for D3's SQL DDL parsing row, the reasons from the numbers above, what CR-03 must build around it (splitter, name resolution at the end, the workarounds), the risks (0.x AST changes, WASM size, which #307 measures), and the exact wording proposed for the D3 row and its Status line. Keep it under about 40 lines.
6. Run: `cd spikes/sqlparser-coverage && cargo fmt && cargo clippy --release && cargo run --release -- --speed`, `bun spikes/sqlparser-coverage/typescript-speed.ts`, then `cargo clean`. Leave `results/parse-coverage.md` and `results/extraction.md` as part 2 left them (restore them if a run rewrote their timings). No em-dash characters in any file.

## Steps

1. `git pull` on `spike/sqlparser-coverage`.
2. Follow the Code section.
3. Commit (`chore:[#306] ...` for the spike, `docs:[#306] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row; Left: the adviser takes the findings into D3 on a `docs/*` branch), commit and push.

## Done when

- When `findings.md` has the Speed, Gaps and workarounds, Crate and Recommendation sections, each number in them is copied from a spike run, and `cargo clean` has run.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/sqlparser-coverage/` (no `target/`) and this plan folder; nothing in `apps/` changed.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
