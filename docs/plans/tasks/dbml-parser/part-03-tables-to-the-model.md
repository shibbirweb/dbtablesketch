# Part 3: Tables, columns, indexes, checks and enums to the model

## Goal

A typed view over the tree, and its mapping to the core's schema for tables, columns with their types, settings and defaults, indexes, checks and enums, one fixture each with its expected document (the first half of CM-03.2).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- The model is `crates/dbtablesketch-core/src/model/` (`table.rs`, `diagram.rs`); `write_dbml.rs` shows how each field is written today, and `docs/plans/06-data-model.md`, Mapping to other formats, which field is which.
- A column type may be a named enum, with or without its schema. Our writer writes an enum's name without its schema (`status "order status"` for `sales."order status"`), and a type that is not plain as one quoted text: `"text[][]"`, `"timestamp with time zone"`, `"numeric(10, 2)[]"`.
- A color in the file format is `#` with 3 or 6 hex digits; an empty type name is refused.
- `@dbml/core` at `15bd5700` (read 2026-12-23, `dbml-parse/src/core/lexer/lexer.ts`, `escapedString`): `\t`, `\n`, `\r`, `\0`, `\b`, `\v`, `\f`, `\\`, `\'`, `\"`, `` \` `` and `\uHHHH` are escapes; a backslash at a line's end joins the lines; `\` and a space stay both; before any other character the backslash is dropped. Its notes lose their first blank lines and the spaces all their lines begin with (`normalizeNote`).
- `type_catalog::find_catalog_type(dialect, name)` finds a type by name or alias in any case. The SQL importer lowers type names, keeps `public` as the diagram's own schema (null) and makes a primary key's columns not null (`import/sql/schema_builder.rs`).
- `find_catalog_type`'s entries say whether a type takes `unsigned` and `values`.

## Code

Files, all in `crates/dbtablesketch-core/src/dbml/`: new `syntax_view.rs` (the typed view), `literals.rs` (strings, numbers, names), `type_text.rs` (a column's type), new folder `mapping/` with `mod.rs` and `tables.rs`; new `mapping_tests.rs` and `literal_tests.rs`; new folder `fixtures/documents/`; `mod.rs`, `parser/mod.rs` (the dead code allowances), `fixtures/README.md`; this README.

1. **The typed view.** One small struct per node kind over `SyntaxNode`, made by hand: `TableSyntax`, `ColumnSyntax`, `IndexSyntax`, `IndexPartSyntax`, `CheckSyntax`, `EnumSyntax`, `EnumValueSyntax`, `SettingSyntax`, `NameSyntax`, `ValueSyntax`, with `cast(node) -> Option<Self>`, `syntax() -> &SyntaxNode` and accessors that give the child's view, never a panic: each part may be missing in broken code. A macro for the first two is fine. `SettingSyntax::name()` is its words in lower case with one space between them (`not null`). Part 4 adds the rest, so keep the accessors for notes, settings and names shared.
2. **Literals.** `string_value(token)` for the three string forms and quoted names, by the escapes in Known facts; an unfinished `\u` stays as written. For `'''` first, on the text as written: a first line and a last line that hold only spaces are dropped, then the spaces every line that has text begins with (D14); escapes are read after that. `expression_value(token)` turns only `` \` `` into `` ` ``; every other backslash belongs to the SQL. `number_value(value)` reads the signs (an odd number of `-` is negative) and the number as `f64`; one that is not finite gives none.
   A name is its token's text, or the unescaped text of a quoted one. Names compare exactly, as in DBML.
3. **Types** (`type_text.rs`): from a `ColumnType` node, or from the text of a quoted type, to a name, params, array dimensions and values, with one reader for both: put a quoted type's text through it when its text has `(` or `[`. Params are numbers where they are numbers (signs too), else words. `enum(...)` and `set(...)` give `values` and no params, `''` being one quote. `[]` and `[3]` each count one dimension.
   Given the diagram's dialect: a name the catalog knows is written in lower case, any other as typed; with MySQL and MariaDB a name ending in ` unsigned` (any case) gives `unsigned` and the name before it, when the catalog says that type takes it.
4. **The mapping.** `pub fn map_to_schema(parsed: &ParsedText, dialect: Dialect) -> MappedText` with `schema: SchemaSection`; part 4 adds the project, part 5 the problems, part 6 the ids, so `MappedText` is a struct. Ids are `dbml-1`, `dbml-2` and so on from one counter in the order things are made; nothing else in them. It works on broken trees too and leaves out what it cannot read. Lookups are hash maps, so the time grows with the text.
   Three passes, since names may be used before their block: names of every table and enum (with their schemas), then the tables' columns, then what refers to columns (indexes; part 4's records, groups and relationships).
5. **Schemas and enums.** `public` is the diagram's own schema, null (D15). Other schemas are made in the order they are first named. Of a name with three parts the last two count. Enum values keep their notes as `comment`. A column's type is an enum when, without params: the dotted name is one; else a bare name is one in the table's own schema, then in the null schema, then the only one of that name anywhere. An enum wins over a catalog type of the same name.
6. **Tables.** Name, schema, alias, `headercolor` as `color`, `comment` from the `Note` line or block or the header's `note` (the last one written wins), columns in order, column checks and `checks { }` with their `name`. `group_id` and `records` stay null for part 4.
7. **Columns.** `pk` and `primary key`; `increment` as `auto_increment`; `unique`; `note`; each `check`. Nullable unless `not null`, `pk`, or a part of an index with `pk`; `null` on such a column changes nothing. `identity` is always null.
   `default`: a string of any form is a string; a number, a number; `true` and `false` in any case, a boolean; `null`, null; an expression, an expression; a dotted name (`Status.active`), the string of its last part; any other word, the string of it.
   A setting named twice: the last one counts, but every `check` is kept.
8. **Indexes.** A part is a column by name, or an expression; `[desc]` and `[asc]` of the part, else ascending. `pk` makes it `primary` (over `unique`), `unique` unique; `name`, `type` as `method` in lower case, `note` as `comment`. It stays an index also with one column: the flag on the column is only what the column's own settings say (D16). A part naming a column the table does not have is left out, and an index with no part left is not made; part 5 reports both.
9. **Expected documents** (CM-03.2). `fixtures/documents/<fixture name>.json` holds the `SchemaSection` of a fixture, two spaces, a final newline, mapped with `postgresql`. A test lists the fixtures of this half (every `column-*` but `column-inline-ref`, `table-*` but the groups, `index-*`, `enum-*`, `checks-block`, `comments-line-and-block`, `note-*`, `names-in-other-scripts`, `header-forms`) and compares the whole schema; with `WRITE_DBML_DOCUMENTS=1` it writes the files instead. Read every written file against its DBML by hand before committing it, and say so in Handoff. What part 4 will read (projects) shows up as missing there: leave such a fixture to part 4.
10. **Tests** beside them, on small texts:
    - `// AC: CM-03.2` above the documents test.
    - Every escape of Known facts, in each string form; `'''` with an indentation, with one line less indented, with Windows line ends, on one line, with an escaped space first.
    - Numbers: `-10`, `--1`, `+-2`, `1.25e-7`, `1e999`.
    - Types: each form above, quoted and bare, `BIGINT UNSIGNED` with MySQL and with PostgreSQL, `VARCHAR(45)`, `decimal(12, 2)`, a custom name with capitals.
    - Enums: each way a name is found, one named like a catalog type, two of a name in two schemas.
    - Every prefix of `every-branch-schema.dbml` maps without a panic.
11. `mod.rs`: the dead code allowance moves to `map_to_schema`. No CHANGELOG line.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each construct of this half has a fixture and its expected document.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
