# Part 2: Statement splitter and sqlparser pin (CR-03.12)

## Goal

The SQL importer splits a dump into statements as the TypeScript importer does (`DELIMITER` blocks, psql meta commands, `COPY` data), applies the identity pre-pass, detects the dialect, and parses each statement with sqlparser pinned to an exact version; a CI check fails on any other version requirement (CR-03.12).

## Read first

1. This plan's README (Rules, Decisions D4 and D5, Handoff).
2. `apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts` (dialect signs, `detectSqlDialect`, the dialect rules, `detects`, the statement loop).
3. `apps/web/src/lib/core/ts-core/import/sql/sql-statements.ts`, `StatementScanner` (`scanNext`, `endStatement`, `isCopyFromStandardInput`, `skipCopyData`, `scanBlockComment`): what a statement is and which line it starts on.
4. `apps/web/src/lib/core/ts-core/import/sql/dialect-detection.test.ts` (the cases to port).
5. `crates/dbtablesketch-core/src/import/mod.rs`, `json_importer.rs`, `parse_import.rs` and `src/jobs.rs` (`WorkSlice`).
6. Spike #306, read with `git show`: `origin/spike/sqlparser-coverage:spikes/sqlparser-coverage/src/statement_splitter.rs` and `.../src/gap_workaround.rs`.
7. `scripts/ci/core-has-no-io.ts` and its test (the pattern for the pin check) and the `rust` job in `.github/workflows/ci.yml`.

## Known facts

1. D3 (`docs/plans/04-decisions.md`): sqlparser 0.64.0, pinned exactly, `std` only (no `recursive-protection`, it does not protect WebAssembly), behind our own splitter, tokenizing once, and a token pre-pass for `AS IDENTITY (SEQUENCE NAME ...)`.
2. Spike #306 findings: no dump parses as one file (psql `\restrict` lines, `CREATE DATABASE ... /*!40100 ... */`), so every statement is parsed alone. sqlparser's `MySqlDialect` reads `/*!40101 ... */` as code (`supports_multiline_comment_hints`), reads `$$ ... $$` as one token, and in 0.64.0 captures `COPY ... FROM stdin` rows up to `\.` as one `CopyData` token. It has no `DELIMITER` command, so the splitter cuts those blocks.
3. The TypeScript splitter passes over psql meta commands (a line starting with `\` where no statement has begun) and `DELIMITER` lines (MySQL only); they are not statements. The spike made each meta command a statement of its own: do as the TypeScript importer does, since its statement lines are the reference.
4. A TypeScript statement's line is the line of its first token (comments before it do not count); an empty statement (`;;`) is dropped.
5. The 13 fixtures are in `apps/web/src/lib/core/ts-core/import/sql/fixtures/` (the spike's `fixtures.rs` lists them with their dialects).
6. The conformance cancel check (`packages/core-protocol/conformance/checks/import-export-checks.ts`, "a running import reports progress ...") needs `import:sql` in `hello` and parses 60,000 `CREATE TABLE` statements; it cancels at the first `progress`, so splitting a few MB must fit the slice rules (D4) and a `cancel` must land before the parse ends. Once `import:sql` is reported, the other SQL checks run too; they may fail until part 4 as long as they are not in `passing-checks.txt`.
7. `Importer::start` cannot fail: an unsupported chosen dialect fails in the first `advance` with `unsupported` and the TypeScript message (`SQL import reads MySQL, MariaDB and PostgreSQL for now, not <dialect>`, details `{ dialect }`).
8. The core has no `regex` crate. Keep it that way (it would grow `import.wasm`): the dialect signs and `detects` are small hand-written matchers (case-insensitive word search with word boundaries).

## Code

Files: `crates/dbtablesketch-core/Cargo.toml`, `Cargo.lock`, `crates/dbtablesketch-core/src/import/mod.rs` (registry), new `src/import/sql/` (`mod.rs`, `statement_splitter.rs`, `identity_pre_pass.rs`, `dialect_detection.rs`, `tests.rs`), `crates/dbtablesketch-core/tests/sql_statement_lines.rs`, `packages/core-protocol/fixtures/sql-statements/` (`statement-lines.json`, `README.md`), `apps/web/src/lib/core/ts-core/import/sql/statement-lines-fixture.test.ts`, `scripts/ci/exact-crate-pins.ts` and `.test.ts`, `.github/workflows/ci.yml`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. Dependency: `sqlparser = { version = "=0.64.0", default-features = false, features = ["std"], optional = true }`; `import = ["dep:sqlparser"]`. Check `cargo tree -p dbtablesketch-core -e features` shows no `recursive-protection`, and the core still builds with `--no-default-features` and for `wasm32-unknown-unknown`. Crate licenses pass `bun scripts/ci/crate-licenses.ts` (sqlparser is Apache-2.0).
2. `statement_splitter.rs`: `pub fn split_statements(text: &str, flavor: SqlFlavor) -> Result<Vec<SqlStatement>, ...>` where `SqlStatement { first_line: u64, tokens: Vec<TokenWithSpan> }` (whitespace and comments dropped, the delimiter not included). Walk lines like the spike: a `DELIMITER x` line (MySQL, at a statement start) changes the end marker; a psql meta command line (at a statement start) is passed over; tokenize each block once with sqlparser's `Tokenizer::tokenize_with_location` and cut at the delimiter (`;` as `Token::SemiColon`; a custom delimiter such as `$$` or `//` as the token sequence that spells it). A tokenizer error in a block falls back to cutting that block at `;` plus line end and keeps the rest (the statement then fails in parse, a warning in part 3, never a failed file, CR-03.6). Pseudocode:
   ```
   for each line: if no statement started and line is `DELIMITER x` (mysql) -> flush block, delimiter = x
                  elif no statement started and line starts with `\` -> flush block, skip line
   flush block: tokens = tokenize(block); split at delimiter tokens; drop empty; first_line = first token's span line
   ```
   "No statement started" means the tokens since the last delimiter are empty, as `this.tokens.length === 0` in TypeScript; track it per line by tokenizing incrementally or by a cheap scan, whichever keeps one tokenize per block.
3. `identity_pre_pass.rs`: `pub fn drop_identity_sequence_name(tokens: Vec<TokenWithSpan>) -> Vec<TokenWithSpan>` from the spike's `gap_workaround.rs` (PostgreSQL only, run before parsing every statement).
4. `mod.rs`: `SqlFlavor { MySql, PostgreSql }` with `sqlparser_dialect()` and `fn flavor_of_dialect(Dialect) -> Option<SqlFlavor>` (mysql and mariadb to MySql, postgresql to PostgreSql); `SqlImporter` (format `sql`, `detects` as the TypeScript regex on the first 200,000 characters) appended to `IMPORTERS` after `JsonImporter`; its `ImportParse` keeps `statements: Option<Vec<SqlStatement>>` and `next_statement: usize`. First `advance`: resolve the dialect (chosen, then detected, then the diagram's, then `mysql`; an unsupported chosen one fails, an unsupported diagram one reads as `mysql`), then split. Every `advance` parses statements with `Parser::new(dialect).with_tokens_with_locations(tokens).parse_statements()` until `slice.is_used_up()`, keeping `Vec<ParsedStatement { first_line, result: Result<Vec<Statement>, String> }>` for part 3, and returns `Working { done: next_statement, total: count }`. At the end `Finished` with the format `sql`, the dialect and an empty schema and layout; part 3 fills them from the kept statements. Add no warnings for failed statements yet (part 3 words them as the TypeScript importer does).
5. `dialect_detection.rs`: `pub fn detect_sql_dialect(text: &str) -> Option<SqlFlavor>`, the TypeScript signs one by one (first 200,000 characters, ties give `None`), with the `dialect-detection.test.ts` cases as unit tests named `DB-08.1` and `DB-05.2` like theirs.
6. Statement lines fixture: `packages/core-protocol/fixtures/sql-statements/statement-lines.json`, `{ "<fixture path>": { "dialect": "mysql", "lines": [1, 4, ...] } }` for the 13 fixtures, written from TypeScript `splitStatements` (a one-off Bun script in `~/prefetch/dbtablesketch/rust-core-import/`, not committed). `statement-lines-fixture.test.ts` checks the file still equals `splitStatements` on each fixture; `tests/sql_statement_lines.rs` (behind the `import` feature) checks `split_statements` gives the same count and lines. README as in `fixtures/search/README.md`. Fix any differing statement in the splitter, not in the fixture.
7. Pin check: `scripts/ci/exact-crate-pins.ts` reads every `crates/*/Cargo.toml` and the root `Cargo.toml`, and fails (exit 1, names the file and requirement) when `sqlparser` (a named list, one line each with why) is required with anything but `=x.y.z`, or when `Cargo.lock` holds another version or more than one. A test file covers pinned, caret, tilde, a table form `{ version = "..." }` and a lock mismatch, named `CR-03.12`. CI: a step "sqlparser is pinned exactly (CR-03.12)" in the `rust` job next to "Core has no I/O crates" (a step, not a job, so the required checks do not change).
8. Capabilities: `import:sql` comes from the registry. Run the harness test; add the cancel check (and any other that now passes) to `passing-checks.txt`, sorted.

## Steps

1. `git pull` on `feat/rust-core-import`.
2. Follow the Code section in order; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus `cargo build -p dbtablesketch-core --no-default-features --locked`, `bun scripts/ci/exact-crate-pins.ts`, `bun test scripts/ci/exact-crate-pins.test.ts` and the new Vitest file in `apps/web` (`bunx --bun vitest run src/lib/core/ts-core/import/sql/statement-lines-fixture.test.ts`).
4. Commit (`feat:[#252] ...` for the crate, `test:[#252] ...` for the fixture and its tests, `ci:[#252] ...` for the pin check and workflow) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the splitter matches the TypeScript statement count and lines on the 13 fixtures, the CR-03.12 pin check runs in CI, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, `.github/workflows/ci.yml`, `scripts/ci/`, `packages/core-protocol/fixtures/`, the new Vitest file and this plan folder.
- `passing-checks.txt` lost nothing; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (the `SqlStatement` and `ParsedStatement` shapes part 3 reads, how failed statements are kept, which conformance checks still fail and why).
