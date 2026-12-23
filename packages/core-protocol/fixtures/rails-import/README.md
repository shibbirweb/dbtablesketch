# Rails import fixtures

Shared cases for the import of a Rails `schema.rb` (IM-10). Both cores must
give exactly what these files say.

- TypeScript: `apps/web/src/lib/core/ts-core/import/rails/rails-import-fixtures.test.ts`
  and `rails-importer.test.ts` beside it
- Rust: `crates/dbtablesketch-core/tests/rails_import.rs` and
  `crates/dbtablesketch-core/src/import/rails/rails_importer_tests.rs`

`cases.json` has a `name`, a `source` and, for each dialect in `results`,
the objects and the import log. `types.json` has one `call` of a table's
block for every Rails type and every size option, with the column it makes
in each dialect.

`detection.json` is written by hand: texts that are Rails or not, calls
with the dialect they are read as, and Ruby that is refused with its place.
`mastodon/` is Mastodon's own `schema.rb`; its README names its source.

To add a case, write its `name`, its `source` and `results` with the
dialects as keys and `null` as values. To add a type or a size, add it to
the table (`rails-types.ts`) or to the test's list. Then run the TypeScript
test with `WRITE_RAILS_IMPORT_FIXTURES=1`, format the files and read what was
written: it must be what Rails makes on that database (its source names the
types in `NATIVE_DATABASE_TYPES` and `type_to_sql`). When the Rust test
fails, fix the Rust reader, not these files.
