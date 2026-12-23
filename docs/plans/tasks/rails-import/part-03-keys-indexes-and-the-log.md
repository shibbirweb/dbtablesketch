# Part 3: Keys, indexes and the log

## Goal

Foreign keys, indexes, enums and the log are complete, the format is detected, and Mastodon's file imports (IM-10.1, IM-10.5 to IM-10.7).

## Read first

1. This plan's README and part 2's Handoff.
2. IM-10 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Foreign keys to a table outside the file go into `outside_foreign_keys`, which link to the canvas (IM-13).
- Mastodon's file and license wait in the prefetch folder (Base); Rails' sources are in `rails/` beside them.
- Part 2 has the shared paths: `addRailsIndex` and `addRailsForeignKey` (`rails-keys.ts`), `RailsOptions` with its warnings, and the readers by name `schemaReaders` and `tableReaders` (`rails-tables.ts`), each with its Rust twin. A reader that gives `false` puts its call in `skipped`.
- The shared builder makes a unique index over one column the column's `unique` flag and drops its name (Handoff), so those `t.index` lines would be missing from the count of IM-10.1.
- `t.column "x", "my_enum"` already looks its enum up by name (`enumNames`); `create_enum` only has to call `builder.addEnum`.
- Rails names a foreign key's column by the referenced table's name in the singular (`foreign_key_column_for`: `statuses` gives `status_id`) and writes `column:` only when it differs. Of Mastodon's 166 lines 44 have `column:`; the others need the singular.
- What the dumper writes beside IM-10's list: `t.check_constraint` and `add_check_constraint`, `t.unique_constraint`, `t.exclusion_constraint`, `create_schema`, `create_virtual_table`; on MySQL an enum is `t.column "x", "enum('a','b')"`.
- Mastodon's two `add_index` lines are on `instances`, a materialized view, which is skipped; three of its tables have `primary_key: [...]`, which the builder keeps as an index of kind `primary`.
- The SQL import takes a unique index with `WHERE` in as a plain index and says so (`statement-kinds.ts`, `CREATE INDEX`): a unique key would refuse rows the database takes.
- `import.test.ts`, `outside_parse_tests.rs`, `wasm-core.test.ts`, `capabilities.rs` and the conformance checks list the import capabilities.

## Code

Files: both cores' `import/rails/` (new `rails-indexes.ts` or in `rails-keys.ts`, `rails-singulars.ts`, `rails-importer.ts`, `rails-dialect.ts`, and the Rust twins), `import/index.ts` and `import/mod.rs` (the registry), the capability lists named above, `packages/core-protocol/fixtures/rails-import/` and `import-links/cases.json`, `.gitattributes`; `website/lib/landing/product-facts.ts` with its test; this README.

1. **Foreign keys** (IM-10.5): `add_foreign_key "from", "to"` with `column:` (one or a list), `primary_key:`, `name:`, `on_delete:`, `on_update:` through `addRailsForeignKey`; `t.foreign_key "to"` in a block the same. Without `column:` the singular of the table's name and `_id`; with a list in `primary_key:` one column for each. The singular is data like part 2's plurals: `inflections.rb`'s `inflect.singular` rules in Rails' order, its irregular and uncountable words, tested with every name Mastodon needs. A schema in the name (`auth.users`) does not belong to the singular.
2. **Indexes** (IM-10.5): `t.index` and `add_index "table"` through `addRailsIndex`: a name, a list, or one text with something other than word characters, which is an expression (`expression_column_name?`); an expression with commas on its top level is several parts, as SQL reads it. `order:` one direction for all or by column; `:desc` and `"DESC NULLS LAST"` descending, the nulls' place in the log. `length:` as MySQL's prefix, one number or by column. `unique:`, `name:`, `using:`, `comment:`. A name Rails would hash stays empty.
   A unique index over one column stays an index with its name (D18): `builder.addIndex` makes it the column's `unique` flag today, so give it a way to ask for the index, which only Rails uses; SQL imports as before. A one-to-one relationship still follows from it (`isUniqueKey` reads both).
3. **What an index loses** (IM-10.6): `where:` and `opclass:` each a line in the log; a unique index with `where:` comes in as a plain one, with the SQL import's words (D15). `include:` and `nulls_not_distinct:` a line too.
4. **Enums** (IM-10.5): `create_enum "status", ["a", "b"]` an enum, its schema from the name; `t.enum "x", enum_type: "status"` (and `:status`) a column of it, wherever the enum stands in the file; `t.column "x", "enum('a','b')"` on MySQL and MariaDB as the SQL import reads that type. A dialect without named enums gets what the SQL import gives it. An `enum_type` nobody defines is text with a line in the log.
5. **The other keys of the dumper** (D16): check constraints become the table's checks and `t.unique_constraint` a unique index, since the diagram has both; `create_schema` a schema. `t.exclusion_constraint` and `create_virtual_table` go to the log.
6. **The log** (IM-10.6): `enable_extension`, `create_view` with its heredoc, `create_function`, `execute` and every unknown method are skipped with their line, the text shown as part 2 shows it, never a heredoc's body. An `add_index` or `add_foreign_key` on a table that is not in the file is a line in the log, once.
7. **Detection** (IM-10.7, IM-02.1): `detects` is true when the first thing after comments and blank lines is `ActiveRecord::Schema`, checked before SQL, since a `create_view` holds SQL; it is a few lines without the reader, as it goes into `core.wasm`. The importer is a registry entry `rails` in both cores, its parse behind the `import` feature; it reports progress by calls and stops when cancelled.
8. **The dialect** (IM-10.7): the chosen one; else PostgreSQL when the file enables an extension, makes an enum or uses a type only PostgreSQL has (from part 2's type table, no second list); else MySQL when a table has `charset:` or MySQL's `options:`, MariaDB when the diagram is MariaDB; else the diagram's, and PostgreSQL when there is none, as SQL does. Read from the calls, not from the text.
9. **Refusals** (IM-10.7): `parse_error` with line and column reaches the caller through `import.parse` in both cores and through the outside parse.
10. **Tests**, titles by criterion, both cores from shared fixtures:
    - IM-10.1 Mastodon's file, unchanged, in `fixtures/rails-import/mastodon/` with `LICENSE`, the address and commit in the README there, excluded from Prettier and marked in `.gitattributes`: 123 tables, 166 relationships, and the count of indexes equal to the 230 `t.index` lines. The three composite keys are indexes of kind `primary`: the test compares without them and says so (D17). Every line of the log is checked against the file.
    - IM-10.5 each option above; IM-10.6 a line for each kind; IM-10.7 each road to a dialect, a file with SQL in a heredoc, and the refusals.
    - IM-13.1 `add_foreign_key` to `users` on a canvas that holds `users (id)`: one case in `import-links/cases.json`.
    - The conformance checks import a small `schema.rb` in every core.
11. **Website facts:** `product-facts.test.ts` compares its list of import formats with the registry, so Rails' entry goes in with this part; its words on the page are part 4's.
12. **Size and speed:** the sizes in Handoff; stop as blocked above 815,000 for `import.wasm`. Mastodon's file and a 10 MB one must read in time that grows with their length.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Mastodon's file gives 123 tables and the counts of its lines.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
