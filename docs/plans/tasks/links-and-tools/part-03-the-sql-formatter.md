# Part 3: The SQL formatter in the core

## Goal

The core formats SQL without changing it (TL-01.2 to TL-01.5).

## Read first

1. This plan's README and part 2's Handoff.
2. TL-01 in `docs/plans/acceptance/03-import-export.md` and the SQL formatting row of D3 in `docs/plans/04-decisions.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- D3: our own formatter over sqlparser's tokenizer, in `import.wasm`. The tokenizer keeps comments and white space as tokens.
- `import/sql/statement_splitter.rs` calls it one statement at a time and gives lines and columns of what it cannot split; `source_text.rs` keeps the text as written, so a token can be written back exactly from its span. sqlparser's own `Display` changes tokens: never use it.
- A parse goes from the core to the import worker through a host (`import-module-host.ts`); an export goes the same way since #964, in one turn. The formatter needs no open diagram.
- `fixtures/sql-import/` holds the IM-05.5 dumps.

## Code

Files: `crates/dbtablesketch-core/src/sql_format/` (new, behind the `import` feature), `crates/dbtablesketch-wasm/src/`, `docs/plans/09-core-interface.md`, `packages/core-protocol/` (the request's types, `fixtures/sql-format/`), `apps/web/src/lib/core/`.

1. **The request** `sql.format` with the text, the dialect and the options of TL-01.2; it answers with the text, or `parse_error` with line and column (TL-01.5), or `too_large` before reading.
2. **The formatter**: tokens in, a list of lines out. Statements by their leading keywords, clauses on lines of their own, brackets kept on one line up to the width, column lists of `CREATE TABLE` one to a line. A token it has no rule for is written with single spaces around it: a wrong layout is allowed, a changed token never.
3. **Case** only for keywords, types, functions and unquoted identifiers, each by its own option; which a word is comes from its place and the dialect's lists. Comments, quoted names, strings, `/*M! */` and `$$` bodies are written as they are.
4. **Tests**: one fixture for each value of each option and one for each dialect (TL-01.3), byte for byte, from the native core and from the built module; over every fixture and every dump: the same tokens, and formatting twice gives the same text (TL-01.4).
5. **Speed and size**: a 1 MB dump in Handoff with its time; `import.wasm` before and after.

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
