# Part 2: The Markdown writer

## Goal

Both cores answer `export` with `markdown_ai`, byte for byte the same, as EX-10.1 to EX-10.5 say.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-10 (`grep -n`).
3. The files the Code section names.

## Known facts

- The exporter registries are `ts-core/export/index.ts` and `crates/dbtablesketch-core/src/export/mod.rs`; an exporter gets the diagram already cut to the scope (`export-scope.ts`, `export_scope.rs`), so it cannot see a table outside it. The cut is that of a copy: it leaves out relationships to tables outside.
- `core.wasm` is 333,878 of 360,000 bytes, and the DBML parser comes into it later: keep this writer small.
- JavaScript sorts strings by UTF-16 units, Rust by bytes; they differ for characters above U+FFFF.

## Code

Files: new `ts-core/export/markdown-ai-exporter.ts` and its test; new `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`; both registries, `exporter.ts`, `export_requests.rs` and its twin; the shared export fixtures and their tests and README; `docs/plans/09-core-interface.md`; this README.

1. `ExportInput` gets `wholeDocument` (Rust `whole_document`), the diagram before the cut. Only this exporter reads it.
2. The file, blocks separated by one blank line, one final newline, `text/markdown`, `<diagram>-for-ai.md` through `exportFileName`:
   - `# <diagram name>`, then `Database: PostgreSQL` (the display names of `sql-exporter.ts`; move them where both use them), then the diagram's description when it has one.
   - `## Tables`; per table `### <schema.name>`, its comment, the column table with the heads `Column`, `Type`, `Nullable`, `Default`, `Key`, `Comment`, then `Indexes:` with a list and `Checks:` with a list, each only when there are some. A table without columns says `This table has no columns.`
   - A type in a code span as the canvas writes it (`format_column_type` and its twin), with `unsigned` after it. Nullable is `yes` or `no`. Default in a code span: texts in single quotes, SQL as it is, `null`; `auto increment` without a span. Key: `PK`, `UK` and `FK -> <table>.<column>`, joined by a comma and a space; a part of a composite key says `PK`, of a composite foreign key its own target column. A target outside the scope gets ` (not in this export)`.
   - An index: `- <name>: unique, btree, on <parts>`, then its comment after a period. Without a name, the generated one of `index-names`. Parts in order with `desc`, an expression in a code span. The primary index is in the Key column only. A check: `- <name>: ` and its expression in a code span, the column checks first, in column order.
   - `## Relationships`: `- orders.user_id -> users.id (many to one, on delete cascade, on update restrict)`, composite sides as `orders.(a, b)`, the name first when there is one (`- fk_orders_users: ...`), the comment last after a period. Many to many has the same arrow.
   - `## Enums`: `- order_status: new, paid`, a value's note in parentheses. `## Groups`: `- Sales: orders, order_items`, the comment after a period. `## Notes`: each note's text under `### <name>`, or `### Note 1` by its place.
   - A section that would be empty is left out.
3. Order: tables by schema then name, relationships by their from table, from columns, to table and to columns, enums by schema then name, groups by name, notes as they stand in the document; index and check lines as in the table. Compare UTF-16 units in both cores. Two that are equal in all of it keep the document's order.
4. Escapes, one function each for a table cell and for a line of text: `\`, `|` (cells only), `` \` ``, `*`, `<`, `[` and `]` get a backslash, `_` only at the start or end of a word, and `#`, `-`, `+`, `>` and a number with a period at the start of a line. A line break in a cell or a list line is `<br>`; in a comment or note of its own it stays a line break. A code span takes more backticks than its text has in a row, and in a cell a `|` inside it is still `\|`.
5. Scope (EX-10.5): the enums the shown columns use, and the groups that hold a shown table, listing only shown ones; groups come from `wholeDocument`, since a selection of tables leaves its group out.
6. Golden files: the export fixtures get the cases `online-shop-<dialect>` (part 1's files, whole, and one with two tables that point outside), and `blog`, `empty` and `every-field` get a `markdown_ai` entry each, whole and for the scopes they have. The test's list says which folder a case's diagram is in. Read each golden text by eye once.
7. Tests:
   - `EX-10.1` to `EX-10.5` in Vitest, `// AC:` for each above the Rust test that reads the golden files or a test of its own.
   - EX-10.2: a Markdown parser reads every golden file and gives back each table's rows and cells. Use one that is in `node_modules` already if there is one with tables; else `marked` as a dev dependency (MIT). A hard table: names and comments with pipes, backslashes, backticks, `<b>`, stars and line breaks.
   - EX-10.4: moving every table, changing colors and shuffling tables, relationships and enums in the document gives the same bytes.
   - Rust: characters above U+FFFF sort as in JavaScript.
8. `09-core-interface.md`: the format under Export details, and the sentence that lists what is not built.
9. Build `core.wasm` once and write its size in Handoff. No CHANGELOG line.

## Steps

1. `git pull` on `feat/markdown-for-ai`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the golden files byte for byte, and the parser reads every table back.
- `core.wasm` is under its budget, which is unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
