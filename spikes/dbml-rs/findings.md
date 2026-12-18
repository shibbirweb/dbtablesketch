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
`cargo clean`. `cargo run --release -- <file.dbml>` checks one file.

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

Part 2 writes this section.

## License and upkeep

Part 2 writes this section. Dependency licenses so far (`cargo metadata`,
2026-12-19), all AGPL-compatible:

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

Part 2 writes this section.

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
