# Part 4: SQL keys, open of SQL and the 13 fixtures (CR-03.5, CR-03.6)

## Goal

Part 3 already ported keys, relationships, indexes, comments and enums, and all 13 fixtures give the whole TypeScript result (D9). This part adds `open` of SQL, names the CR-03.12 count test, and marks the pull request ready with its full description.

## Read first

1. This plan's README (Rules, Decisions D4, D6, D9, D11, Handoff).
2. `apps/web/src/lib/core/ts-core/requests/session-requests.ts`: `openFormats`, `detectOpenFormat`, `openImported`, and the `open` handler.
3. `crates/dbtablesketch-core/src/session/requests.rs` (`open_request`, `new_request`) and `src/protocol/capabilities.rs` (`OPEN_FORMATS`, `import_formats`).
4. `crates/dbtablesketch-core/src/import/parse_import.rs` (`check_import_request`, `start_import_parse`, `ImportCompletion`, `FIRST_IMPORT_POSITION`) and `import_requests.rs` (how `import.parse` and `import.apply` use them, and how a payload is pasted).
5. `crates/dbtablesketch-core/tests/sql_import_payloads.rs`.
6. The conformance check "open reads SQL into a new diagram in the detected dialect, with the import log as warnings" in `packages/core-protocol/conformance/checks/import-export-checks.ts`.

## Known facts

1. TypeScript `open`: without `format`, text starting with `{` (after leading whitespace) is our format, other text goes to `detectImporter`, and nothing detected is our format. A format other than `dbtablesketch` that is not in `openFormats` fails with `unsupported`, `This core cannot open <format> files yet`, details `{ format }`.
2. `openImported` runs `checkImportRequest({ bytes }, "open")` (the 10 MB limit), parses with no diagram dialect, makes a new diagram (name from the request, else `Imported diagram`; the parsed dialect; empty settings), pastes the payload with `objects.paste` at `firstImportPosition`, replaces the document as not read-only, and answers `{ document_id, warnings, read_only: false }`. Warnings are the import warnings as `Line <n>: <message>`, then the skipped entries as `Line <n>: skipped <statement>` (no `Line` prefix when the line is null), in that order.
3. In the Rust core a parse is a job (D4): `open` of SQL starts it with `start_import_parse` and an `ImportCompletion` that builds the diagram and answers, so it reports `progress` and can be cancelled like `import.parse`. A `new`, `open` or `close` that arrives while it runs cancels it (the session number rule).
4. Without the `import` cargo feature there is no detection and no `open:sql`: `open` then behaves as today (our format only), and `OPEN_FORMATS` lists `sql` only with the feature (as `import_formats` does).
5. The CR-03.5 counts per fixture (tables, columns, relationships, indexes) from spike #306's catalog, which the TypeScript importer and the Rust core both give today: shop-mysql 3, 17, 2, 3; shop-postgresql 3, 15, 2, 4; planetscale 4, 18, 3, 3; rds-mysql 3, 15, 2, 2; neon 3, 14, 3, 3; rds-postgresql 3, 14, 2, 3; supabase 4, 19, 5, 3; sakila 16, 90, 22, 27; chinook-mysql 11, 64, 11, 12; mediawiki 66, 400, 0, 146; pagila 70, 476, 36, 140; chinook-postgresql 11, 64, 11, 12; adventureworks 68, 456, 89, 23.

## Code

Files: `crates/dbtablesketch-core/src/session/requests.rs`, `src/protocol/capabilities.rs`, a new `src/import/open_imported.rs` (or next to `import_requests.rs`), `crates/dbtablesketch-core/tests/sql_import_payloads.rs` (or a new `tests/sql_import_counts.rs`), `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. `open_request`: without `format`, detect as Known fact 1 (behind the feature; `detect_importer` exists). For an import format, check the request, then start the parse job with `diagram_dialect: None` and a completion that does fact 2 with the request's `name`, the environment's time and a UUID v7 id as `new_request` does, `replace_document` and the answer. Reuse `new_request`'s diagram builder and `import.apply`'s paste path rather than copying them.
2. `OPEN_FORMATS` (or a function like `import_formats`): `dbtablesketch`, plus `sql` with the feature.
3. Count test named `CR-03.12` (`// AC: CR-03.12`): a table of fact 5's counts, the Rust import of each fixture counted (tables, columns across tables, relationships, indexes across tables), and a message that says an sqlparser upgrade changed a count. Keep it independent of the payload fixture.
4. Unit tests: `open` of SQL answers the TypeScript warnings order and text, a name-less open is `Imported diagram`, an unsupported format fails as fact 1, and a running `open` of SQL is cancelled by `close`.
5. Run the harness test; add the open-of-SQL check (and any other now passing) to `passing-checks.txt`, sorted.

## Steps

1. `git pull` on `feat/rust-core-import`.
2. Follow the Code section; local checks as in the README rules (the harness with the `conformance` profile, D11).
3. Commit (`feat:[#252] ...`, `test:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.
4. Write the pull request description (`gh pr edit 681 --body-file ...`): what the Rust core now does (import requests and jobs, JSON and SQL import, `open` of SQL, the sqlparser pin), the decisions that matter to a reviewer (D4, D6 to D11), the criteria the tests name (CR-03.5, CR-03.6, CR-03.12), conformance checks passing natively before and after, and a test plan as plain bullet points (no checkboxes). No `Closes #252` (CR-03 has more tasks). Then `gh pr ready 681`.

## Done when

- When `open` of SQL passes its conformance check natively, the CR-03.12 count test passes, the pull request is ready with its description, and every check on the head commit passes.

## Review before ending

- `passing-checks.txt` lost nothing; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (for the adviser's fold: which criteria the tests name, the passing check count, the conformance checks still skipped and what each waits for, and that D8 changes decision D3's "AST reader" wording in `04-decisions.md`).
