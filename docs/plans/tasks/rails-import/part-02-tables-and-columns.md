# Part 2: Tables and columns

## Goal

The calls become tables with their keys and columns, in the types of the diagram's database (IM-10.2 to IM-10.4).

## Read first

1. This plan's README and part 1's Handoff.
2. IM-10 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `readRubyCalls` / `read_ruby_calls` give the calls; the whole schema is one call, receiver `ActiveRecord::Schema`, name `define`, with the tables in its block. A call has `arguments`, `options`, `block` (`parameter`, `calls`), `line`; values have a `kind`.
- `ParsedImport` (`import/mod.rs`, `importer.ts`) is what an importer gives: schema, layout, warnings, skipped, `outside_foreign_keys`. `import/sql/schema_builder.rs` makes ids, tables and the start layout for SQL; `foreign_key_columns.rs` has the rules a foreign key's columns follow.
- Mastodon's 959 columns: datetime 283, bigint 210, string 210, integer 95, boolean 93, text 42, jsonb 7, inet 5, float 5, json 4, date 3, decimal 1, binary 1; 11 tables without the plain `id`.
- Rails' own type tables are `NATIVE_DATABASE_TYPES` and `type_to_sql` in `activerecord/lib/active_record/connection_adapters/` (`postgresql_adapter.rb`, `abstract_mysql_adapter.rb`, `sqlite3_adapter.rb` and their `schema_statements.rb`), branch `8-1-stable`: fetch them into the prefetch folder and read them there.
- `schema.rb` leaves out what is Rails' default: a `datetime` without `precision:` has 6, `precision: nil` none.
- SQL Server has no part in IM-10; a diagram of it reads the file by PostgreSQL's table with the existing dialect conversion, if that is simple, else the general "column types are kept as written" warning.

## Code

Files: new `ts-core/import/rails/` `rails-types.ts`, `rails-tables.ts` with tests, and `crates/dbtablesketch-core/src/import/rails/` `rails_types.rs`, `rails_tables.rs`; the SQL builder only where a helper is shared; new shared fixture `packages/core-protocol/fixtures/rails-import/`; this README. The registry stays as it is until part 3.

1. **The entry:** `readRailsSchema(text, dialect)` gives a `ParsedImport` with the tables of this part; every call it does not take yet goes into `skipped`, so part 3 only adds readers. One reader per method in a table by name (`create_table`, `t.string`, `t.references`), never a growing match.
2. **The key** (IM-10.2): `create_table "x"` gives `id` `bigint`, counting, not null, primary; `id: :uuid` (or `:string`, `:integer`, and `id: { type: :uuid, default: -> {...} }`) that type, counting only for whole numbers; `id: false` none; `primary_key: "code"` its name; `primary_key: ["a", "b"]` a composite key over columns of the block. The table's `default:`, `limit:`, `comment:` and `charset:`, `collation:`, `options:` as the document has a place for them, the rest silently as they are Rails' own (`force:`, `if_not_exists:`).
3. **Types** (IM-10.3), one table in the importer, a row per Rails type and a column per dialect: the types IM-10.3 names, `timestamp`, `timestamptz`, `virtual`, and PostgreSQL's own that Rails has methods for (`inet`, `cidr`, `macaddr`, `hstore`, `citext`, `interval`, the ranges, `tsvector`, `xml`, `bit`, `money`, `oid`, the shapes) and MySQL's (`tinytext`, `mediumtext`, `unsigned_integer` and the like). `limit:` picks the size as Rails does (`integer` 1 to 8, MySQL's `text` and `binary` by length or `size:`); `precision:` and `scale:`; `array: true` where the dialect has arrays. A type the dialect lacks gets the nearest with a line in the log (`jsonb` in MySQL is `json`), `t.column "x", "tsvector"` the written type.
4. **The rest of a column:** `null: false`; `default:` by its kind: text, number, boolean, `nil` is none, `[]` and `{}` as the dialect writes them, `-> { "..." }` an expression; `comment:`; `unsigned:`, `collation:` where the document has them. An `unknown` value leaves the option out with a line in the log.
   `t.virtual "x", type: :string, as: "...", stored: true` as the SQL import keeps generated columns.
5. **`t.timestamps`** (IM-10.4): `created_at` and `updated_at`, `datetime`, not null, its options on both. **`t.references`, `t.belongs_to`**: `<name>_id` `bigint` (or `type:`), an index on it unless `index: false`, with its options; `polymorphic: true` also `<name>_type`, before the id as Rails makes them, an index over both and a line in the log; `foreign_key: true` or `{ to_table: ... }` a foreign key to the table's primary key.
6. **Plural names** (IM-10.4): Rails' regular rules in its order, its irregular words and its uncountable ones (`inflections.rb`), as data; `category` to `categories`, `person` to `people`, `news` as it is. Only for `foreign_key: true`.
7. **Foreign keys of point 5** go the way SQL's do: to a table of the file a relationship, to another one `outside_foreign_keys` (IM-13). One shared path with part 3's `add_foreign_key`.
8. **Tests**, titles by criterion, both cores from the shared fixture: IM-10.2 each form of the key; IM-10.3 every row of the table for every dialect, written by the TypeScript test and checked by hand against Rails' source once; the options; IM-10.4 with every option above and the plural words; Mastodon's file by hand: 123 tables and 959 columns beside the keys, none skipped, in both cores, the counts in Handoff.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every row of the type table has a test for every dialect.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
