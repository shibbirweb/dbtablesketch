//! Reading a Rails `schema.rb` (IM-10; `import/rails/` in the TypeScript core): the file as the
//! list of calls it makes. It is Ruby, but it is never run: [`read_ruby_calls`] knows the small
//! part of Ruby that Rails writes and refuses text whose shape it cannot follow (IM-10.7).

mod ruby_calls;
mod ruby_tokens;

pub use ruby_calls::{RubyBlock, RubyCall, RubyPair, RubyValue, read_ruby_calls};
