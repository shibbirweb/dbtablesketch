//! Reading a Rails `schema.rb` (IM-10; `import/rails/` in the TypeScript core). It is Ruby, but it
//! is never run: [`read_ruby_calls`] gives the file as the list of calls it makes, knowing the
//! small part of Ruby that Rails writes and refusing text whose shape it cannot follow (IM-10.7),
//! and [`read_rails_schema`] makes the tables of them.

mod rails_columns;
mod rails_keys;
mod rails_options;
mod rails_plurals;
mod rails_tables;
mod rails_types;
mod ruby_calls;
mod ruby_tokens;

pub use rails_tables::read_rails_schema;
pub use ruby_calls::{RubyBlock, RubyCall, RubyPair, RubyValue, read_ruby_calls};
