# Part 1: Parse every dump

## Goal

A standalone spike crate in `spikes/sqlparser-coverage/` reads all 13 SQL fixtures with sqlparser `=0.64.0` in their own dialect, first as a whole file, then statement by statement, and writes `results/parse-coverage.md`: per dump the statements, how many parsed, how many failed, and every failed statement with its line, kind and error. `findings.md` gets its Parse coverage section.

## Read first

- `README.md` (rules, D1 to D3) and the Handoff.
- `apps/web/src/lib/core/ts-core/import/real-dumps.test.ts` lines 1 to 50 (the dumps and the kinds of statement the TypeScript importer skips on purpose: views, triggers, functions, procedures, aggregates, domains).
- `apps/web/src/lib/core/ts-core/import/sql/sql-statements.ts`, only `splitStatements` (how the TypeScript importer cuts a dump into statements, including `DELIMITER` blocks).
- `apps/web/src/lib/core/ts-core/import/sql/fixtures/real-dumps/README.md` (where each dump came from).
- `Cargo.toml` at the root, only `[workspace]` (members `crates/*`, so `spikes/` is outside it).

## Known facts

- (2026-12-12, adviser) The 13 fixtures, all under `apps/web/src/lib/core/ts-core/import/sql/fixtures/`: `shop-mysql.sql`, `shop-postgresql.sql`; `hosted-dumps/` `planetscale.sql` and `rds-mysql.sql` (MySQL), `neon.sql`, `rds-postgresql.sql` and `supabase.sql` (PostgreSQL); `real-dumps/` `sakila/mysql.sql`, `chinook/mysql.sql`, `mediawiki/mysql.sql` (MySQL), `pagila/postgresql.sql`, `chinook/postgresql.sql`, `adventureworks/postgresql.sql` (PostgreSQL). About 558 KB together; the largest is AdventureWorks at 272 KB.
- (2026-12-12, adviser) sqlparser is Apache-2.0 (AGPL-compatible). Its newest version on crates.io on 2026-12-12 is 0.64.0. Check the API you use against that version's docs (`cargo doc --open` is not needed; read `~/.cargo/registry/src/*/sqlparser-0.64.0/src/` with grep).
- (2026-12-12, adviser) CI only runs on pull requests and on `develop` and `main`; this branch has no pull request, so nothing runs in CI.
- (2026-12-12, adviser) The root `.gitignore` ignores only `/target/`, so the spike needs its own `.gitignore` with `/target/`.

## Code

Files: `spikes/sqlparser-coverage/Cargo.toml`, `spikes/sqlparser-coverage/.gitignore`, `spikes/sqlparser-coverage/README.md` (what it is, how to run it, that it is never merged), `spikes/sqlparser-coverage/src/main.rs` (split into `src/fixtures.rs` and `src/statement_splitter.rs` if it passes about 300 lines), `spikes/sqlparser-coverage/results/parse-coverage.md`, this plan's `findings.md`.

1. `Cargo.toml`: package `sqlparser-coverage`, version `0.0.0`, edition `2024`, `license = "AGPL-3.0-only"`, `publish = false`; an empty `[workspace]` table; dependency `sqlparser = "=0.64.0"` with default features only. No other dependencies unless one saves real work (then say why in Decisions).
2. Fixtures: a list of `Fixture { name, relative_path, dialect_name }` (`"mysql"` or `"postgresql"`), paths relative to the repository root found from `env!("CARGO_MANIFEST_DIR")` two levels up. The dialects are `MySqlDialect {}` and `PostgreSqlDialect {}`.
3. Whole file: time `Parser::parse_sql(&dialect, &text)` with `std::time::Instant`; record whether it succeeds and the statement count, or the first error.
4. Statement by statement: cut the text into statements, then parse each one alone (`Parser::new(&dialect).try_with_sql(&statement_text)` then `parse_statements()`), so one failure does not hide the rest. Pseudocode:

   ```
   split_statements(text, dialect):
     handle MySQL "DELIMITER <x>" lines: outside the default ";" delimiter, cut on <x>
       at line end and keep each block as one statement (as splitStatements does)
     otherwise tokenize with Tokenizer::new(&dialect, text).tokenize_with_location()
       and cut at each Token::SemiColon; skip whitespace and comment tokens between
       statements; keep each statement's first line number and its source text
     if tokenizing fails, record the error and fall back to cutting at ";" + line end
   ```

5. Kind of a statement: its first two or three keywords in upper case, after any leading comments (`CREATE TABLE`, `ALTER TABLE`, `CREATE INDEX`, `CREATE UNIQUE INDEX`, `COMMENT ON`, `CREATE TYPE`, `CREATE VIEW`, `CREATE TRIGGER`, `CREATE FUNCTION`, `SET`, `SELECT`, `LOCK TABLES`, and so on; for MySQL `CREATE DEFINER=... TRIGGER` read as `CREATE TRIGGER`). MySQL conditional comments (`/*!40101 ... */`) count as their own kind, `CONDITIONAL COMMENT`, whatever the tokenizer does with them; note in `findings.md` what it does.
6. `results/parse-coverage.md`, rewritten on every run:
   - Summary table: dump, dialect, bytes, whole file parses (yes or the first error, cut to 80 characters), whole file time in ms, statements, parsed, failed.
   - Kinds table over all dumps: kind, parsed, failed.
   - Failed statements: dump and line, kind, error, the statement's first 100 characters on one line.
   Also print the summary table to standard output.
7. `findings.md` in this plan folder: `## Parse coverage (part 1)` with the summary table copied from the output, the kinds that fail and how often, what the tokenizer does with MySQL conditional comments, `DELIMITER` blocks and PostgreSQL dollar-quoted bodies, and which failures matter for a diagram (tables, columns, keys, indexes, comments, enums) and which do not (views, triggers, functions, `SET`).
8. Run: `cd spikes/sqlparser-coverage && cargo fmt && cargo clippy --release && cargo run --release`, then `cargo clean`. No tests are needed; the output is the measurement.

## Steps

1. `git pull` on `spike/sqlparser-coverage`.
2. Follow the Code section.
3. Commit (`chore:[#306] ...` for the spike, `docs:[#306] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row), commit and push.

## Done when

- When `cargo run --release` in `spikes/sqlparser-coverage` prints a row for each of the 13 dumps, `results/parse-coverage.md` lists every failed statement with its line, kind and error, and `findings.md` has the Parse coverage section.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/sqlparser-coverage/` (no `target/`) and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
