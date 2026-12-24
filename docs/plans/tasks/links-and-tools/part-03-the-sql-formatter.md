# Part 3: The SQL formatter in the core

## Goal

The core formats SQL without changing it (TL-01.2 to TL-01.5).

## Read first

1. This plan's README and part 2's Handoff.
2. TL-01 in `docs/plans/acceptance/03-import-export.md` and the SQL formatting row of D3 in `docs/plans/04-decisions.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- D3: our own formatter over sqlparser's tokenizer, in `import.wasm`. The tokenizer keeps comments and white space as tokens (`Token::Whitespace`), with a line and column span for each.
- `import/sql/statement_splitter.rs` is made for importing: it drops white space and comments and turns `/*!` and `/*M!` markers into spaces, so the formatter cannot use its statements. It has the scanning the formatter needs beside it: dollar strings, MySQL's backslash escapes, `GO` lines, unclosed strings and comments with their line and column.
- `SourceText` (`source_text.rs`) turns spans into the text as written (`text_between`, `offset_of`). A token goes out as that text, never through sqlparser's `Display`, which changes it.
- `SqlFlavor` and `flavor_of_dialect` choose sqlparser's dialect. PostgreSQL's reserved words are in `postgresql_names.rs`, SQLite's and SQL Server's in `sqlite_reserved_words.rs` and `sqlserver_reserved_words.rs`; each dialect's types are in the type catalog.
- Work outside the core: an export is a job that hands its request to the host once and waits (`export/outside_export.rs`, `JobWork::take_outside_export`), and the import worker runs it in one turn (`import-module-host.ts`, `import-worker.ts`). The time limit and a crash are handled there. The formatter is such work for `import.wasm`; it needs no open diagram, so a session without one can ask.
- The size limit of an import (IM-06.2) is checked in the core (`grep -rn '10 \* 1024' crates/dbtablesketch-core/src`).
- Another session works on SQL Server (`export/`, `import/sql/column_definition.rs`): change neither.

## Code

Files: `crates/dbtablesketch-core/src/sql_format/` (new, behind the `import` feature: `mod.rs`, `tokens.rs`, `word_kinds.rs`, `layout.rs`, `options.rs`, tests), the request beside the import requests, `crates/dbtablesketch-wasm/src/` (`sql_formatter.rs` new, only in `import.wasm`), `apps/web/src/lib/core/` (host, worker), `packages/core-protocol/` (generated types, `fixtures/sql-format/`), `docs/plans/09-core-interface.md`.

1. **The request** `sql.format`: `{ text, dialect, options }`, answered with `{ text }`; `parse_error` with line and column (TL-01.5); `too_large` before anything is read. It works without an open diagram and beside a running import.
2. **Options** (TL-01.2), all with a default: `indent` (`2`, `4`, `8`, `tab`), `style` (`standard`, `tabular`), `keyword_case`, `type_case`, `function_case`, `identifier_case` (`as_written`, `upper`, `lower`), `logical_operators` (`before`, `after` the line break), `width` (a number of characters), `blank_lines` between statements, `spaces_around_operators`, `semicolon` (`same_line`, `own_line`). An unknown value is `invalid_request`.
3. **Tokens**: the whole text through sqlparser's tokenizer, each token with its text from the source. What the tokenizer refuses is an error with its place. `GO` on a line of its own (SQL Server), a `DELIMITER` line (MySQL's client), a `\\` line of `psql` and the rows of `COPY ... FROM stdin` are lines kept as they are.
4. **What a word is**: a keyword, a type, a function (a word before `(` that is no keyword or type there) or an identifier, by its place and the dialect's lists. When in doubt it is an identifier written as it is: changing the case of a name the database reads with its case is worse than leaving a keyword small.
5. **Layout**: clauses at the start of a line, lists one entry to a line, brackets on one line while they fit `width`, `CREATE TABLE` columns one to a line, `CASE` and joins indented, statements apart by `blank_lines`. A line comment always ends its line. Text the rules do not know goes out with single spaces and its own line breaks between statements.
6. **The two promises** (TL-01.4), as tests over every fixture, every IM-05.5 dump, the SQL Server scripts and the SQLite and MariaDB fixtures, in every option set that changes the layout: the same tokens but for white space and case, and formatting twice gives the same text. Compare against the scanner, not against the formatter's own idea of a token.
7. **Fixtures**: one for each value of each option and one for each dialect (TL-01.3), byte for byte from the native core and from the built module. The TypeScript core has no formatter; its answer is `unsupported`, as for the DBML parser.
8. **Speed and size**: the time of a 1 MB dump and the sizes of `core.wasm` and `import.wasm` in Handoff.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TL-01.2 to TL-01.5 have tests in the core and through the built module.
- The sizes of `core.wasm` and `import.wasm` are in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No budget changed.
- Tick this part in README Status and rewrite README Handoff.
