# dbml-rs spike findings (#308)

Spike for D15 (`docs/plans/04-decisions.md`) and `docs/plans/05-code-mode.md`:
can `dbml-rs` be the DBML parser of code mode, which needs a lossless tree?

Crate checked: `dbml-rs` 1.0.1 (released 2026-03-31, still the latest
release on crates.io on 2026-12-19; the grammar on its `main` branch is the
same as in 1.0.1). It is a `no_std` crate built on a 92 line `pest` (PEG)
grammar, `src/dbml.pest`, with an AST in `src/ast/` and a semantic checker
in `src/analyzer/`. It exposes two functions:

- `parse_dbml_unchecked(input)`: syntax only, returns `SchemaBlock`.
- `parse_dbml(input)`: syntax plus the crate's semantic checks (names,
  references, types, defaults), returns the same `SchemaBlock` or the first
  error.

How to run the spike: `cd spikes/dbml-rs && cargo run --release`, which
writes `results/coverage.md` (every fixture, both functions, what the tree
holds) and `results/lossless.md` (the lossless experiment); then
`cargo clean`. `cargo run --release -- <file.dbml>` checks one file. Part 2's
timing and size runs are in `results/speed-and-size.md` (a second binary,
`measure-parse-speed`, and `scripts/measure-wasm-size.ts` over the
`wasm-size/` package).

## Coverage

Method: one small fixture per Phase 2 construct in `fixtures/` (the list in
`05-code-mode.md`, DBML coverage, Phase 2), written from the examples of the
official DBML language specification and checked against `@dbml/core`'s own
test inputs for the newer syntax (`?` sides, Records, Checks, sort order).
Where one construct has variants that behave differently (default values,
type parameters, column checks) each variant has its own fixture, so one
failure does not hide another. Plus our writer's
`every-branch-schema.dbml` copied as it is, and three invalid fixtures.

Counts (53 valid fixtures, the 3 invalid ones apart):

- 40 parse with `parse_dbml_unchecked` (the grammar); 13 fail.
- 34 also pass `parse_dbml` (the checker); the checker rejects 6 valid
  fixtures, one of them with a panic.
- Identifier and literal spans: 351 checked, all slice the source to their
  raw text.

Legend: "parsed" both functions accept it; "grammar fails" the grammar
rejects it; "checker rejects" the grammar parses it but `parse_dbml`
returns an error on valid DBML.

| Construct | Fixture | Result | What the tree holds | What is lost or wrong |
|---|---|---|---|---|
| Project: name, `database_type`, Note | `project-block` | parsed | `ProjectBlock`: name, `properties` (key and literal), `database_type` as `DatabaseType`, `note` | nothing |
| Table name | `table-basic` | parsed | `TableBlock` with `ident`, `cols` | nothing |
| Schema prefix, quoted names | `table-schema-prefix` | parsed | `TableIdent.schema` | nothing |
| Table alias | `table-alias` | checker rejects: `Table not found` at the `Ref: U.id` (same for an inline `ref: > U.id`) | `TableIdent.alias` | the checker cannot resolve an alias in a ref |
| `headercolor` | `table-headercolor` | parsed (`#rgb` and `#rrggbb`) | a generic attribute in `TableSettings.attributes`, value `HexColor` | no typed field |
| Table `note` setting | `table-note-setting` | parsed | a generic attribute only; `TableBlock.note` stays empty | no typed field |
| Table `Note:` and `Note { }` | `table-note-block` | parsed | `TableBlock.note` | nothing |
| Type with parameters | `column-type-params` | parsed | `ColumnType`: `raw`, `args` as values, `type_name` | nothing |
| Type parameters with a space, `decimal(12, 2)` | `column-type-params-with-space` | grammar fails at the space (the type rule is compound-atomic, no whitespace inside) | | a common style, and what our writer writes |
| Quoted type with spaces | `column-type-quoted-with-spaces` | parsed | `ColumnType.raw` with quotes, `type_name` `Raw` | nothing |
| Array types | `column-type-arrays` | parsed | `ColumnType.arrays` (`text[]`); `"int[][]"` stays in the raw name | nothing |
| `pk` / `primary key` | `column-primary-key` | parsed | `ColumnSettings.is_pk` plus the attribute | nothing |
| `null` / `not null` | `column-null-not-null` | parsed | `ColumnSettings.nullable` | nothing |
| `unique` | `column-unique` | parsed | `is_unique` | nothing |
| `increment` | `column-increment` | parsed | `is_incremental` | nothing |
| `default` integer, decimal | `column-default-number`, `column-default-decimal` | parsed | `Value::Integer`, `Value::Decimal` | nothing |
| `default` negative number | `column-default-negative-number` | grammar fails at `-` | | the number rule has no sign |
| `default` exponent number | `column-default-scientific-number` | grammar fails at `e` | | the number rule has no exponent |
| `default` string | `column-default-string` | checker panics on `varchar` without a length (`index out of bounds`, `analyzer/mod.rs:344` reads `args[0]`) | `Value::String` | a panic traps a WASM worker |
| `default` string with `\'` | `column-default-escaped-string` | grammar fails | | no escape sequences in any string form (single, triple, backtick, double quoted) |
| `default` expression | `column-default-expression` | parsed | `Value::Expr` | nothing |
| `default` true, false, null | `column-default-boolean-and-null` | checker rejects `default: null` on a column without `null` (`Default null in non-nullable`), though columns are nullable by default | `Value::Bool`, `Value::Null` | |
| Column `note` | `column-note` | parsed | `ColumnSettings.note` as a plain string; span only through the attribute | nothing |
| Inline `ref` | `column-inline-ref` | parsed (with and without the space) | `ColumnSettings.refs`: `RefInline` with relation and target | nothing (the `?` forms fail, see below) |
| Column `check`, one | `column-check-single` | parsed | a generic attribute, value `Expr` | no typed field |
| Column `check`, several | `column-check-multiple` | checker rejects: `Duplicate attribute key` | | the spec allows several checks on a column |
| Indexes: single, composite | `index-single-and-composite` | parsed | `IndexesBlock.defs`, columns as identifiers | nothing |
| Expression indexes | `index-expression` | checker rejects two different single-expression indexes (`lower(...)`, `upper(...)`) as `Duplicate index key` | `IndexesColumnType::Expr` | |
| Index sort order `[desc]` / `[asc]` | `index-sort-order` | grammar fails | | no sort order in the grammar or the tree |
| Index settings `pk`, `unique`, `name`, `type`, `note` | `index-settings` | checker rejects `unique` with `type` on one index (`can specify either 'pk', 'unique', or 'type'`) | `IndexesSettings`: typed `type` (btree, gin, gist, hash), `is_unique`, `is_pk`, `name`, `note` | |
| Checks block | `checks-block` | grammar fails (`checks` is read as a column name) | | no Checks block |
| Ref long form | `ref-long-form` | parsed | `RefBlock` | nothing |
| Ref short form | `ref-short-form` | parsed | `RefBlock` | nothing |
| Named refs, bare and quoted | `ref-named` | parsed | `RefBlock.name` | nothing |
| Operators `<`, `>`, `-`, `<>` | `ref-operators` | parsed | `Relation` enum | the operator has no span |
| Optional sides `?` (`>?`, `?>`, `?>?`, `<?`) | `ref-optional-sides` | grammar fails at the first `?` | | no `?` in the relation rule or in `Relation` |
| Composite refs | `ref-composite` | parsed | `RefIdent.compositions` | nothing |
| Cross-schema refs | `ref-cross-schema` | parsed | `RefIdent.schema` | nothing |
| Ref settings `delete`, `update`, `color` | `ref-settings` | parsed | `on_delete`, `on_update` typed; `color` a generic attribute | no typed color |
| Relationship `note` | `ref-note-setting` | parsed | a generic attribute | no typed field |
| Enum with value notes, quoted values | `enum-with-value-notes` | parsed | `EnumBlock.values`, `EnumValueSettings.note` | nothing |
| Enum with schema prefix | `enum-schema-prefix` | parsed | `EnumIdent.schema` | nothing |
| Multi-line strings `'''` | `note-multi-line-string` | parsed | the raw text and a value | the value differs from the spec: only the first line break is trimmed; indentation and the last line stay (the spec removes the shared indentation) |
| Escaped quotes in notes | `note-escaped-quotes` | grammar fails | | as for strings above |
| Sticky notes `Note name { }` | `sticky-note` | grammar fails at the name | | only a nameless top-level `Note { }` exists (`TopLevelBlock::Note`, no name field) |
| Sticky note `color` | `sticky-note-color` | grammar fails | | no settings on notes |
| TableGroup members | `table-group-basic` | parsed | `TableGroupBlock.items` | nothing |
| TableGroup `color`, `note` setting, inner `Note` | `table-group-color-and-note` | parsed | settings as generic attributes; inner note in `note` | no typed color |
| Records outside a table | `records-outside-table` | grammar fails | | no Records |
| Records inside a table | `records-inside-table` | grammar fails | | no Records |
| Comments `//` and `/* */` | `comments-line-and-block` | parsed | nothing | every comment is dropped (see Lossless tree) |
| Our writer's output | `every-branch-schema` | grammar fails at 3:20 | | see the list below |

Our writer's own output (`crates/dbtablesketch-core/src/dbml/every-branch-schema.dbml`)
does not parse. Removing one obstacle at a time (done in a scratch copy)
found 11 before `parse_dbml` accepted it:

1. grammar: `\'` escapes in strings;
2. grammar: `decimal(12, 2)` (space after the comma);
3. grammar: a backtick escaped inside an expression, `` `now() \`x\`` ``;
4. grammar: `enum('s', 'it''s')` type arguments (space, and the doubled quote);
5. grammar: exponent numbers `1.25e-7`, `1e+21`;
6. grammar: named sticky notes `Note note_1 { }`;
7. checker: a `[pk]` index on a column that already has `pk` (`Duplicate primary key`);
8. checker: an index and a ref naming a column that does not exist (`"c-gone"`; that one the fixture does on purpose);
9. checker: `unique` with `type` on one index;
10. checker: an enum column type without its schema prefix (`Schema not found`), then a string default that is not one of the enum's values (`Enum value not found`);
11. checker: referenced columns of different types (`bigint` and `int`, `Mismatched foreign key type`).

Items 7, 8, 10 and 11 are checks `@dbml/core` may also make in some form
(verify); items 1 to 6 and 9 are valid DBML.

Errors, from the three invalid fixtures:

- `invalid-missing-brace`: fails at 5:13, the first token after the missing
  `}` (the next `Table` line), with pest rule names as the message:
  `expected ident, note_decl, indexes_decl, or col_settings`. Messages are
  never in user words.
- `invalid-unknown-setting` (`[pk, shiny]`): accepted by both functions; the
  unknown key is kept as a generic attribute.
- `invalid-ref-missing-column`: the checker reports `Column not found` at
  10:12, the exact column. Checker errors carry good positions.
- Both functions stop at the first error and return no tree at all: no
  error recovery, so while the user types there is no partial tree and only
  one lint marker. The crate's docs also say `parse_dbml_unchecked` "may
  panic" on an unexpected rule.

## Lossless tree

From `results/lossless.md` (fixture `comments-line-and-block.dbml`, plus
three short sources for span ends).

1. Spans: partly. Every AST struct has `span_range`, a byte range into the
   source, and `SchemaBlock.input` keeps the source. Identifier and literal
   spans are exact (351 of 351). But:
   - keywords (`Table`, `Ref`, `Indexes`), braces, brackets, commas, colons
     and the relation operator have no spans (`Relation` is a plain enum);
   - the typed convenience fields (`ColumnSettings.is_pk`, `note`,
     `default`, `on_delete`, index `name`, ...) are bare values; their
     position is only reachable through the matching entry in `attributes`;
   - node span ends are inconsistent: when a node's last part is optional
     and missing, pest has already skipped the whitespace and comments after
     it, and the span keeps them. `name varchar // the login` spans
     `name varchar // the login\n`, while `name varchar [unique] // the login`
     spans `name varchar [unique]`; the table identifier spans `users ` or
     `users // the users\n`.
2. Comments: no. `COMMENT` is a silent pest rule; no comment text is
   anywhere in the tree (checked for all three comments of the fixture).
3. Whitespace: no. It exists only as the gaps between child spans in
   `input`, mixed with keywords, punctuation and comments (for example the
   gap between two columns is ` // the primary key\n  /* the login name,\n     unique per user */\n  `).
4. Rebuild: no. The crate has no writer. A printer over the tree (step 3 of
   the report) gives back the schema without comments or the original
   formatting. Only `input` itself is the original text.

What a minimal text edit can do with spans alone (steps 5 to 7):

- Rename an identifier: works. Splicing the new name into the name's span
  keeps every comment, and the result re-parses.
- Delete a column: unreliable. Removing the column's span leaves
  ` // the primary key` on an otherwise empty line when the column has
  settings, and removes the comment with it when the column has none.
- Insert a column after the last one: works only with hand-written line
  logic. The indentation has to be read from the raw text, and the
  inconsistent span end gave a blank line and a `}` glued to the new line.

What a canvas-to-code edit needs on top of `dbml-rs`:

- a token layer of our own: every token and every piece of trivia
  (whitespace, line and block comments) with its span, since the grammar
  throws trivia away and cannot be asked for it;
- trivia attached to nodes (a comment on the line above belongs to the next
  node, a comment at the end of a line to that line's node), so deleting or
  moving a node takes its comments along;
- node spans that run from the first to the last token, with no trailing
  trivia, and spans for keywords, operators and every setting entry (to
  change a relation operator, or remove one setting with its comma);
- line-aware edit helpers: delete a whole line, insert a line with the
  block's indentation, add or remove a setting;
- a tree even while the text has errors (error recovery), for the live
  diagram and for more than one lint marker.

That is a lossless concrete syntax tree in the style of `rowan`, which is
most of the work of a parser; `dbml-rs` would contribute only the AST
shapes and the checker, and the checker has the gaps listed in Coverage.
Part 2 turns this into the recommendation.

## Speed and size

From `results/speed-and-size.md` (how it was generated and measured, every run's range).
Generated DBML in our writer's shape, 11 columns, indexes and a note per table, two refs per
table, groups and sticky notes: 500 tables are 346,736 bytes, 2,000 tables 1,389,434 bytes
(48,252 lines). Median of 10 runs after 2 warm-up runs, milliseconds; WebAssembly is the
`wasm-release` build loaded in Bun.

| Parse | 500 native | 2,000 native | 500 WebAssembly | 2,000 WebAssembly |
|---|---:|---:|---:|---:|
| `parse_dbml_unchecked` (grammar) | 24.24 | 66.17 | 26.92 | 100.37 |
| `parse_dbml` (grammar and checker) | 263.33 | 3,784.32 | 159.45 | 2,161.62 |
| `logos` and `rowan`, lossless tokens and tree only (no grammar) | | | 4.92 | 19.62 |

- The grammar is linear, about 48 ms per MiB natively and 1.5 times that in WebAssembly. A
  full re-parse of 2,000 tables, 100 ms, fits inside code mode's pause (CM-03) without an
  incremental parser, but gives no comments, no recovery and only part of Phase 2's DBML
  (Coverage).
- The checker is quadratic in the relationship count: `analyzer/mod.rs:402` compares every ref
  with every other ref and checks each against the tables. 2.2 s in WebAssembly on 2,000
  tables, so it cannot run on every pause; at 1,000 tables it is already 0.6 s. Its checks
  would have to be rewritten anyway (Coverage: it rejects 6 valid fixtures and panics on one).
- The panic traps in WebAssembly (`RuntimeError: Unreachable code should not be executed`,
  `panic = "abort"`). In `core.wasm`, which holds the document, a trap while the user types
  would lose the instance and the diagram with it.
- A lossless token layer and tree alone (`logos` and `rowan`) reads 2,000 tables in 19.62 ms
  and gives back the source byte for byte (`lossless true`, 414,960 tokens). A full parser on
  top costs more, but has room: five times that is still under 100 ms (verify when built).

WebAssembly size, gzip level 9 (brotli and raw in the results file), added to a module that has
only wasm-bindgen and one string function (7,227 gzip):

| What is added | Gzip added | Brotli added |
|---|---:|---:|
| `dbml-rs` grammar (`parse_dbml_unchecked`) | 74,804 | 63,062 |
| `dbml-rs` grammar and checker (`parse_dbml`) | 101,746 | 84,989 |
| `logos` and `rowan` (lossless tokens and tree) | 13,287 | 11,460 |

- Against the real modules (CI on `da63036`: `core.wasm` 325,601 gzip with 34,399 left under
  `coreGzipBytes` 360,000; total 998,479 with 101,521 left under `totalGzipBytes` 1,100,000):
  `dbml-rs` with its checker in `core.wasm` puts it at 427,347, over its budget by 67,347, and
  the total at 1,100,225, over by 225. The grammar alone is still 40,405 over the core budget.
  Both stay far under D11's 2,000,000 ceiling, so the budgets would be reset by their rule
  (measured plus about 10%), not broken for good.
- The WebAssembly build of `dbml-rs` does not pull `stacker` or `psm` (part 1's open
  question): `dbml-rs` uses `pest` without `std`, so `pest_stack_guard` is only in the
  host-side `pest_derive`. It builds for `wasm32-unknown-unknown` with nothing extra.

## License and upkeep

`dbml-rs` (crates.io API and the GitHub repository, 2026-12-19):

- License: `MIT OR Apache-2.0` on every release (crates.io); GitHub's license detection shows
  Apache-2.0 for the repository. Either is AGPL-compatible.
- Releases: five in almost four years: 0.1.0-beta.1 (2023-01-20), 0.1.0-beta.2 (2023-03-22),
  1.0.0-rc.1 (2024-03-14), 1.0.0 (2025-01-03), 1.0.1 (2026-03-31). The last commit on `main`
  is the 1.0.1 release; nothing since (8.5 months).
- People: one crates.io owner (`apskhem`), three contributors (96, 4 and 1 commits); 10 stars,
  3 forks. Both outside changes were pull requests (#1 spec compliance in 2024-12, #2 an
  optional Project block in 2026-02).
- Issues: none open, none closed, no open pull requests: there is no issue history to judge
  how reports are answered.
- Use: 17,259 downloads, 8,524 in the last 90 days; 4 crates depend on it.
- Dependencies in the WebAssembly build: `pest` 2.9.7, `memchr` 2.8.4, `ucd-trie` 0.1.8 and
  `derive_more` 2.1.1 at run time; `pest_derive`, `pest_generator`, `pest_meta` and the proc
  macro crates at build time (table below).

For our own parser (`cargo metadata` of `wasm-size/` with `lossless-libraries`, crates.io,
2026-12-19), all AGPL-compatible:

| Crate | Version | License | Upkeep | Why |
|---|---|---|---|---|
| `logos` | 0.16.2 (2026-12-06) | MIT OR Apache-2.0 | about 124 million downloads | lexer generator; `logos-derive` and `logos-codegen` at build time, with `regex-automata`, `regex-syntax`, `aho-corasick`, `fnv`, `syn` 3 |
| `rowan` | 0.17.0 (2026-08-02; 0.18.0-alpha.2 on 2026-10-21) | MIT OR Apache-2.0 | rust-analyzer's own tree, about 30 million downloads | lossless green and red tree |
| `countme`, `hashbrown` 0.14.5, `rustc-hash` 1.1.0, `text-size` 1.1.1 | | MIT OR Apache-2.0 | | `rowan`'s run-time dependencies |
| `memoffset` 0.9.1 | | MIT | | `rowan` |
| `autocfg` 1.5.2 | | Apache-2.0 OR MIT | | build time |
| `cstree` | 0.14.0 (2026-04-22) | MIT OR Apache-2.0 | about 88 thousand downloads | the alternative to `rowan` (interned, thread-safe trees); not built |

Dependency licenses of the `dbml-rs` spike (`cargo metadata`, 2026-12-19, part 1), all
AGPL-compatible:

| Crate | Version | License | Why it is here |
|---|---|---|---|
| `dbml-rs` | 1.0.1 | MIT OR Apache-2.0 | the crate under test |
| `pest` | 2.9.7 | MIT OR Apache-2.0 | `dbml-rs`'s parser runtime; also a direct dependency of the spike for the error position type |
| `pest_derive`, `pest_generator`, `pest_meta` | 2.9.7 | MIT OR Apache-2.0 | build time: generate the parser from the grammar |
| `pest_stack_guard` | 1.0.1 | MIT OR Apache-2.0 | pulled by `pest`; pulls `stacker` |
| `stacker` 0.1.25, `psm` 0.1.32 | | MIT OR Apache-2.0 | stack growth; `psm` builds C or assembly with `cc` (part 2: check the `wasm32-unknown-unknown` build) |
| `derive_more`, `derive_more-impl` | 2.1.1 | MIT | `dbml-rs` display derives |
| `convert_case` | 0.10.0 | MIT | build time, `derive_more-impl` |
| `memchr` | 2.8.4 | Unlicense OR MIT | `pest` |
| `ucd-trie` | 0.1.8 | MIT OR Apache-2.0 | `pest` |
| `unicode-ident` | 1.0.27 | (MIT OR Apache-2.0) AND Unicode-3.0 | build time, `proc-macro2` |
| `proc-macro2`, `quote`, `syn`, `unicode-xid`, `unicode-segmentation`, `cc`, `shlex`, `find-msvc-tools`, `libc`, `cfg-if`, `rustc_version`, `semver`, `object`, `windows-sys`, `windows-link` | | MIT OR Apache-2.0 | build time or platform support |
| `ar_archive_writer` | 0.5.5 | Apache-2.0 WITH LLVM-exception | build time (`psm`) |

## Recommendation

**Write our own lossless DBML parser in `dbtablesketch-core`, on `logos` and `rowan`, and do
not depend on `dbml-rs`.** Use `dbml-rs` (MIT OR Apache-2.0) and `@dbml/core` (Apache-2.0) as
references for behavior and test cases, as `05-code-mode.md` already plans for this case.

### Why not `dbml-rs`

What code mode needs, and what `dbml-rs` gives:

| Need | `dbml-rs` 1.0.1 | Source |
|---|---|---|
| Every Phase 2 construct | 40 of 53 valid fixtures parse; no `?` sides, Records, Checks block, index sort order, named sticky notes, escapes, signed or exponent numbers, `decimal(12, 2)`; our own writer's output fails | Coverage |
| Comments and formatting kept (CM-04) | no: comments and whitespace are silent rules, no token spans, node ends swallow trailing comments | Lossless tree |
| A tree while the code has errors (CM-05) | no: stops at the first error with no tree; messages are pest rule names | Coverage, Errors |
| Checks on every pause (CM-03) | quadratic: 2.2 s on 2,000 tables in WebAssembly; rejects 6 valid fixtures; panics (a trap) on one | Coverage, Speed and size |
| Fit in `core.wasm` | plus 101,746 gzip with the checker (74,804 without), over `coreGzipBytes` by 67,347 | Speed and size |
| Upkeep | one maintainer, five releases in four years, nothing since 2026-03-31, no issue history | License and upkeep |

The three choices and what each costs:

1. **Use `dbml-rs` as it is.** Not possible: a quarter of Phase 2's constructs (13 of 53) do not parse, and
   canvas edits would drop the user's comments. Rejected.
2. **Use it with named workarounds.** The workarounds are: fork the pest grammar for the 13
   failing constructs (Records alone is a sub-language); make `WHITESPACE` and `COMMENT` non
   silent, so trivia shows up as pairs, then rebuild the AST builder around them; add exact
   spans for keywords, operators and setting entries; write our own checker (linear, with our
   messages, no panics) instead of the crate's; and add error recovery, which a PEG parser that
   fails at the first error cannot give without a second, tolerant pass. Every layer is
   changed, so we would keep a fork of all of it plus pest (75 to 102 KB gzip) and still not
   have recovery. Costs more than option 3 and ends worse. Rejected.
3. **Write our own lossless parser.** The work is the grammar and the tree layers below; the
   libraries are small (13,287 gzip for `logos` and `rowan` together) and fast (19.62 ms for
   tokens and tree on 2,000 tables in WebAssembly), and the tree is lossless by construction.
   Chosen.

### The parser's shape

In `crates/dbtablesketch-core/src/dbml/`, next to `write_dbml.rs`, pure logic with no I/O
(D17). Layers, each a module:

1. **Lexer** (`logos` 0.16, MIT OR Apache-2.0): every byte of the source is a token, kinds
   for whitespace, newlines, line and block comments, identifiers, quoted identifiers, the
   three string forms with escapes, expressions, numbers with sign and exponent, hex colors,
   punctuation and the relation operators (`<>`, `<`, `>`, `-` and the `?` forms). It never
   fails: an unknown byte is an error token, so the tree's text always equals the source.
   Keywords stay identifiers (DBML keywords are case-insensitive and also valid names).
2. **Lossless tree** (`rowan` 0.17, MIT OR Apache-2.0, rust-analyzer's tree; `cstree` 0.14,
   same licenses, is the fallback if `rowan`'s 0.18 changes hurt): a hand-written recursive
   descent parser that emits start-node, token and finish-node events into
   `rowan::GreenNodeBuilder`. Trivia attach by rule: comments and blank lines above a node
   belong to that node, a comment after it on the same line belongs to it too, so deleting or
   moving a node takes its comments along. Error recovery at block boundaries (`}`, a
   top-level keyword at the start of a line, a newline inside a block): a broken table
   becomes an error node and the rest still parses, so CM-05 gets every error and the live
   diagram keeps every table that parses.
3. **Typed AST over the tree**: thin wrappers by hand (`Project`, `Table`, `Column`,
   `ColumnSettings`, `Index`, `Relationship`, `Enum`, `TableGroup`, `StickyNote`, `Records`,
   `Check`), each a `rowan` node with accessors that return the child nodes and tokens, so
   every value has its exact text range (part 1: `dbml-rs` keeps ranges only for identifiers
   and literals).
4. **Model mapping and checks**: AST to the core's `Schema` (the model the writer reads), with
   ids matched to the open document by qualified name so positions and canvas-only data
   survive a re-parse; the checks (unknown table or column in a `Ref`, duplicate names, a
   default that does not fit its type) as rules in the core's validation registry, linear with
   hash maps, every message in user words with a text range. The parser never panics.
5. **Text edits for canvas changes** (CM-04): a canvas command becomes a model change plus
   minimal `TextChange`s (already in `packages/core-protocol`, `DbmlEditsEvent`) computed on
   the tree: rename one identifier token, add or remove one setting with its comma, delete a
   node with its attached trivia and its line, insert a line with the block's indentation read
   from its siblings. New text is formatted by `write_dbml.rs`, so canvas-made code and
   exported code look the same.

Full re-parse on every pause, no incremental parsing to start with: tokens and tree take
19.62 ms on 2,000 tables in WebAssembly, so a parser with mapping several times that still fits
CM-03's pause (verify once built, with a CI timing next to PF-03's import test). `rowan` allows
re-parsing one block later if a larger diagram needs it.

Tests: this spike's 56 fixtures (each a construct, with the expected tree), cases from
`@dbml/core`'s test inputs (Apache-2.0, each with a note of its source file), a round-trip
check that the tree's text equals the source for every fixture, and our writer's
`every-branch-schema.dbml` parsing to the same model it was written from.

### Where it lives

**`core.wasm`.** Code mode parses on every pause and turns every canvas edit into text edits,
both against the open document, which `core.wasm` holds (D11: "The DBML parser lives where
code mode (D15) runs"). In `import.wasm` each pause would copy the whole model between the
two instances, and a canvas edit would need the tree from one instance and the model from the
other. The DBML import (opening a `.dbml` file) uses the same parser in
`core.wasm`; `import.wasm` keeps the SQL and Rails parsers and gets no DBML code.

Size (CR-04.10): `logos` and `rowan` add 13,287 gzip, and `core.wasm` has 34,399 left under
`coreGzipBytes`. The grammar, AST and mapping come on top (not measured; a hand-written
parser is usually smaller than pest's generated one, verify when built), so the code mode
pull request will likely pass the current budget and reset `coreGzipBytes` (and
`totalGzipBytes` if needed) by its rule, the measured size plus about 10%. Both modules stay far
under D11's 2,000,000 ceiling (998,479 today). To keep the parser small: no regex at run time
(`logos` compiles its automaton at build time), no serde in the parser, no pest.

### Work for code mode

What this means for Phase 2 (for the code mode criteria, `phase-2-criteria` part 8):

- the lexer and tree with recovery, and the round-trip test over every fixture;
- the typed AST and the model mapping for every Phase 2 construct (Coverage's list), with
  name-based id matching;
- the DBML checks as validation rules, with user-word messages and ranges (CM-05);
- the canvas-to-text edits (CM-04): rename, add and remove columns, indexes, relationships,
  settings and groups, with the trivia rules and indentation;
- a speed test: a full re-parse and mapping of 2,000 generated tables in the WebAssembly
  build, inside a budget set from CI (with this spike's 19.62 ms floor as the reference);
- the size budgets reset once, in the pull request that adds the parser to `core.wasm`.

Open for the adviser to carry into D15: the CodeMirror Lezer grammar for highlighting stays a
separate, JavaScript-side grammar (`05-code-mode.md`, Libraries); this spike did not look at
it.

## Sources

- `dbml-rs` 1.0.1 source as published on crates.io: `src/dbml.pest`,
  `src/ast/`, `src/parser/mod.rs`, `src/analyzer/` (read 2026-12-19).
- crates.io API for `dbml-rs`: versions, release dates and license
  (2026-12-19).
- `https://github.com/apskhem/dbml-rs`: latest commits on `main`
  (`release: v1.0.1`, 2026-03-31) and `src/dbml.pest` on `main`
  (2026-12-19).
- The official DBML language specification, core syntax and enrichment
  and visualization pages (their source files `dbml-homepage/docs/docs.md`
  and `dbml-homepage/docs/syntax/enrichment-visualization.md` in the DBML
  repository, read 2026-12-19).
- `@dbml/core` test inputs (Apache-2.0): `packages/dbml-parse/__tests__/examples/parser/optional_ref.test.ts`
  (the 12 `?` operator forms) and
  `packages/dbml-core/__tests__/examples/exporter/postgres_exporter/input/insert_records.in.dbml`
  (Records). The fixtures are written from the specification's examples,
  not copied from these files.
- Part 2 (2026-12-19): crates.io API for `dbml-rs` (versions, owners,
  reverse dependencies), `logos`, `rowan` and `cstree` (versions, release
  dates, licenses, downloads); GitHub API for `apskhem/dbml-rs` (repository,
  contributors, commits, issue and pull request search); `dbml-rs` 1.0.1
  `src/analyzer/mod.rs` (the ref check loop, line 402); `cargo metadata` of
  `wasm-size/`; the real module sizes from
  `docs/plans/archive/rust-core-wasm/README.md` (Handoff, CI on `da63036`)
  and the budgets in `performance-budgets.json`; the build settings from
  `docs/plans/archive/wasm-bundle-size/findings.md`.
