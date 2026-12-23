# Rails call fixtures

Shared cases for the reader of a Rails `schema.rb` (IM-10): the calls
each piece of Ruby makes, with their arguments, blocks and lines, or how
it is refused, with the place (IM-10.7). Both cores must give exactly
what `cases.json` says.

- TypeScript: `apps/web/src/lib/core/ts-core/import/rails/ruby-calls-fixtures.test.ts`
- Rust: `crates/dbtablesketch-core/tests/rails_calls.rs`

Each case has a `name`, a `source` and either `calls` or a `failure`
(`message`, `line`, `column`). To add one, write its `name` and `source`,
run the TypeScript test with `WRITE_RAILS_CALLS_FIXTURES=1`, format the
file and read what was written: it must be what Ruby means. When the Rust
test fails, fix the Rust reader, not this file.
