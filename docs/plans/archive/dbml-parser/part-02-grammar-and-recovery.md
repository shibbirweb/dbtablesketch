# Part 2: The grammar with error recovery

## Goal

A hand-written recursive descent parser turns the tokens into a tree of nodes for every Phase 2 construct. Comments belong to the node they describe, and a broken block becomes an error while every other block is still read (CM-03.1, CM-05.2).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.1, CM-04.2, CM-05.1 and CM-05.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- The constructs are listed in `docs/plans/05-code-mode.md`, DBML coverage, Phase 2; Phase 5's stay in the text and must not break the blocks around them (CM-05.6).
- `dbml-rs` failed on 13 of the 53 valid fixtures (the spike's Coverage table); each must parse here without an error.
- Keywords and setting names are read in any case (`not NULL`, `Indexes`, `faLse`), and are valid names too: `note text` and `indexes int` are columns.
- `@dbml/core`'s grammar (Apache-2.0) is `packages/dbml-parse/src/core/parser/parser.ts` in the DBML repository at `15bd5700`; a copy is in `~/prefetch/dbtablesketch/dbml-parser/dbml-core-parser/`. Read it only for a question about what is accepted; the shape here is ours.
- Of `fixtures/dbml-core/`, some files are lexer input and no DBML a grammar could read (`escape-sequences`, `names-starting-with-digits`, `numbers-windows`, `strings-closed-and-unclosed-windows`), and two hold lines that are refused on purpose or were never documented (`trailing-comments-windows`: `(id*2)`; `undocumented-syntax`: `id name` as an index).
- `every-branch-schema.dbml` has the type `enum('s', 'it''s')`, whose second value is two string tokens side by side.

## Code

Files, all in `crates/dbtablesketch-core/src/dbml/`: `syntax_kind.rs` (node kinds), new folder `parser/` with `mod.rs` (the cursor, the tree builder, problems and trivia), `blocks.rs`, `lines.rs` (columns, indexes, checks, enum values, records, endpoints) and `settings.rs`; new `parser_tests.rs`; `syntax_tree.rs`, `syntax_tests.rs`, `mod.rs`; new fixtures; this README.

1. **What it gives.** `pub fn parse(source: &str) -> ParsedText`, with `tree: SyntaxNode` and `problems: Vec<SyntaxProblem>`. A `SyntaxProblem` is a `rowan::TextRange` and a `ProblemKind` (an enum: what was expected or what is wrong, such as `MissingClosingBrace`, `MissingColumnType`, `UnreadableLine`, `UnterminatedText`). No sentence for people here: part 5 writes those. `tree_of_tokens` goes.
2. **Node kinds**, after the tokens: `Root`, then the blocks `Project`, `Table`, `Enum`, `Relationship`, `TableGroup`, `StickyNote`, `Records`, `LaterBlock`; inside them `Body`, `Alias`, `Column`, `ColumnType`, `TypeArguments`, `ArraySuffix`, `IndexesBlock`, `Index`, `IndexPart`, `ChecksBlock`, `Check`, `EnumValue`, `GroupMember`, `Note`, `Property` (`database_type: '...'` and any other `name: value` line), `PartialInjection` (`~name`), `RecordColumns`, `RecordRow`, `RelationshipLine`, `Endpoint`, `RelationshipOperator`, `Name` (a dotted path; its parts are its name tokens), `Settings`, `Setting`, `SettingName`, `Value`, and `Error`.
3. **The cursor.** Lex once. Beside the tokens keep the indices of those that are no trivia (trivia: whitespace, newlines, comments) and, for each, whether it is the first on its line. `nth(n)`, `at(kind)`, `at_word("table")` and `is_first_on_line()` read those, so no lookahead walks a comment twice and parsing stays linear. Every loop consumes a token or ends; the grammar has no recursion a text could deepen (braces of a `LaterBlock` are counted, not nested).
4. **Trivia** (D8), only for nodes that stand on lines of their own (blocks, columns, indexes, checks, enum values, members, notes, properties, rows, relationship lines):
   - Comments directly above a node, with no blank line between them and it, are inside the node, before its first token. A blank line, and any comment above one, stay in the parent.
   - A comment on the same line as the text before it never goes to the next node: after `{` it is the block's.
   - Whitespace and comments after a node on the same line are inside it, at its end. The newline is not.
   - Inside a node, trivia stays where it is.
5. **Blocks at the top**, by keyword, in any case: `Project`, `Table`, `Enum`, `Ref`, `TableGroup`, `Note` and `Records`. A header is a name (dotted, bare or quoted), `as` and an alias for a table, settings, then `{`, which may stand on the next line.
   - `Ref` has an optional name and settings, then `:` and one relationship line, or `{` and lines.
   - An endpoint is a dotted name whose last part may be a list in parentheses. The operator is `<`, `>`, `-` or `<>` with an optional `?` on each side.
   - `Records` has the table's name and columns at the top, and only the columns inside a table. A row is values between commas, up to the line's end; a value may be left empty.
   - `LaterBlock`: `TablePartial`, `DiagramView`, `Dep`, `Dependency`, `Metadata`, `use`, `reuse`, `import` and a front matter at the very start (`---` lines). It takes everything through the closing brace, or to the line's end when no brace opens on it; then the rest of that line. No problem is recorded; part 5 gives the notice.
6. **Lines in a table's body:** `Note` followed by `:` or `{`; `indexes {`; `checks {`; `records` followed by `(` or `{`; `~`; a name followed by `:` is a `Property`; anything else is a column: a name, a type, settings. A type is a dotted name, then `TypeArguments` (any balanced tokens up to `)` on the same line; a space before `(` is fine), then `ArraySuffix`es (`[]`, `[3]`). `[` followed by `]`, or by a number and `]`, is an array; any other `[` opens the settings. A column without a type is still a `Column`, with `MissingColumnType`.
   - An index line is one part or a list of parts in parentheses, then settings; a part is a name or an expression with settings of its own (`[desc]`). A check is an expression and settings.
7. **Settings:** `[` settings between commas `]`, over any number of lines. A `SettingName` is one or more words (`not null`, `primary key`); after `:` a `Value`: a string of any form, an expression, a color, signs and a number (`--1` too), one or more words (`set null`), a dotted name, or an operator with an endpoint (`ref: > users.id`). A double-quoted text is taken as a value. Unknown names are no problem here (part 5).
8. **Recovery** (CM-05.2):
   - A line nothing reads becomes an `Error` node up to its newline, with one problem; the block goes on with the next line. What was read of the line before the trouble stays in its own node.
   - A list with no `]` or `)` ends where the next token is first on its line and is no `,` or closing bracket; the token is left for the next line.
   - A body ends without its `}` when a line looks like a header of a block at the top: one of point 5's keywords first on its line, then what only a header has: `{` on the same line after a name (`Table posts {`, `Note reminder {`, `Records users(id) {`), or for `Ref` and `Dep` a `:` or `{` with or without a name. `Note {`, `Note:`, `records (id) {` and a column named `table` do not end a table. The problem is `MissingClosingBrace`, on the block's keyword and name, once, also when several bodies end there.
   - At the top, text that starts no block is one `Error` node up to the next line that starts one, or through its own braces when it opens some (`Tabel users { ... }` is one problem, and its `}` belongs to it). A `}` with no block is a problem of its own.
   - One mistake, one problem: a problem is dropped when it starts on the line of the one before it, or when no token was read since that one. An `Unterminated` token is a problem on itself.
9. **Fixtures.** New `invalid-three-broken-blocks.dbml`: five or more blocks of different kinds; three are broken, each in its own way (a missing `}`, a line nothing reads, a settings list with no `]`), with a sound block after each. Add small ones the later parts want when the set lacks them: `later-blocks.dbml` (each form of point 5's last bullet, and `~partial` in a table) and `header-forms.dbml` (a brace on the next line, keywords in capitals, settings over several lines, columns named `note`, `table` and `indexes`). Name them in the fixtures' README and raise the count in `syntax_tests.rs`.
10. **Tests** in `parser_tests.rs`:
    - `syntax_tests.rs`'s CM-03.1 and random texts tests call `parse` (the marker stays). Keep the first under about 10 seconds in a debug build, by its rule for long files.
    - `every_valid_fixture_parses_without_a_problem`: all of `fixtures/` but `invalid-*`, `every-branch-schema.dbml`, and of `dbml-core/` the files that are DBML; no problem and no `Error` node. For the other `dbml-core/` files a list in the test says which lines have a problem, checked by hand, with a word on why.
    - `// AC: CM-05.2` `three_broken_blocks_give_three_problems_and_the_blocks_after_them_are_read`: the three kinds and lines, and the names of every sound block with its columns.
    - The tree of each construct as an indented text of kinds (tokens with their text, trivia left out), one test per group of point 5 and 6; a helper writes it.
    - Trivia, with the comments kept in that text: above, above a blank line, after `{`, at the line's end, between two columns, before `}`, at the end of the file, and with Windows line ends. These are what CM-04.2's edits will rest on.
    - Each rule of point 8 on a small text, `Table users {` followed by nothing among them.
11. `mod.rs`: the dead code allowance moves to what still has no caller outside tests (`parse` itself, for part 3). Nothing is exported from the crate. No CHANGELOG line.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every valid fixture parses with no error node, and the text of the tree equals the source for every fixture and prefix.
- A fixture with three broken blocks gives three errors, and every block after a broken one is read.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
