//! The importer of a Rails `db/schema.rb` (IM-10; `import/rails/` in the TypeScript core). It is
//! Ruby, but it is never run: [`read_ruby_calls`] gives the file as the list of calls it makes,
//! knowing the small part of Ruby that Rails writes and refusing text whose shape it cannot follow
//! (IM-10.7), and [`read_rails_schema`] makes the tables of them.
//!
//! Detection needs no reader and is always built, so a core without the `import` feature still
//! recognizes the file; everything that reads it sits behind the feature.

#[cfg(feature = "import")]
mod rails_columns;
#[cfg(feature = "import")]
mod rails_dialect;
#[cfg(all(test, feature = "import"))]
mod rails_importer_tests;
#[cfg(feature = "import")]
mod rails_indexes;
#[cfg(feature = "import")]
mod rails_keys;
#[cfg(feature = "import")]
mod rails_options;
#[cfg(feature = "import")]
mod rails_parse;
#[cfg(feature = "import")]
mod rails_plurals;
#[cfg(feature = "import")]
mod rails_singulars;
#[cfg(feature = "import")]
mod rails_sql;
#[cfg(feature = "import")]
mod rails_tables;
#[cfg(feature = "import")]
mod rails_types;
#[cfg(feature = "import")]
mod ruby_calls;
#[cfg(feature = "import")]
mod ruby_tokens;

use super::Importer;
#[cfg(feature = "import")]
use super::{ImportInput, ImportParse};

#[cfg(feature = "import")]
pub use rails_tables::read_rails_schema;
#[cfg(feature = "import")]
pub use ruby_calls::{RubyBlock, RubyCall, RubyPair, RubyValue, read_ruby_calls};

/// The importer of a Rails `schema.rb`, format `rails`.
#[derive(Debug, Clone, Copy)]
pub struct RailsImporter;

/// Whether the first thing after comments and blank lines is `ActiveRecord::Schema`.
fn looks_like_rails_schema(text: &str) -> bool {
    let mut rest = text.trim_start();
    loop {
        let end = if rest.starts_with('#') {
            "\n"
        } else if rest.starts_with("=begin") {
            "\n=end"
        } else {
            break;
        };
        let Some((_, after)) = rest.split_once(end) else {
            return false;
        };
        rest = after.trim_start();
    }
    rest.strip_prefix("ActiveRecord::Schema")
        .is_some_and(|after| {
            !after.starts_with(|letter: char| letter.is_ascii_alphanumeric() || letter == '_')
        })
}

impl Importer for RailsImporter {
    fn format(&self) -> &'static str {
        "rails"
    }

    fn detects(&self, text: &str) -> bool {
        looks_like_rails_schema(text)
    }

    #[cfg(feature = "import")]
    fn start(&self, input: ImportInput) -> Option<Box<dyn ImportParse>> {
        Some(rails_parse::start_rails_parse(input))
    }
}
