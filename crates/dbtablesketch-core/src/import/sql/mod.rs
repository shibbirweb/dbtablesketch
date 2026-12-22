//! The SQL DDL importer (IM-05, IM-06, IM-07; `sql/sql-importer.ts` in the TypeScript core):
//! MySQL, MariaDB, PostgreSQL and SQLite. The input is cut into statements by our own splitter,
//! each statement is tokenized and parsed alone by sqlparser (decision D3, pinned exactly,
//! CR-03.12; SQLite's are only tokenized), so one statement that cannot be read never fails the
//! file (CR-03.6). The dialect is the user's choice, or detected (IM-02.1), or the diagram's.
//!
//! Detection needs no sqlparser and is always built, so a core without the `import` feature
//! still recognizes SQL; everything that reads the statements sits behind the feature.

#[cfg(feature = "import")]
mod column_definition;
mod dialect_detection;
#[cfg(feature = "import")]
mod generated_column_pre_pass;
#[cfg(feature = "import")]
mod identity_pre_pass;
#[cfg(feature = "import")]
mod index_on_only_pre_pass;
#[cfg(feature = "import")]
mod schema_builder;
#[cfg(feature = "import")]
mod source_text;
#[cfg(feature = "import")]
mod sql_parse;
#[cfg(feature = "import")]
mod statement_kinds;
#[cfg(feature = "import")]
mod statement_splitter;
#[cfg(feature = "import")]
mod table_constraint;
#[cfg(all(test, feature = "import"))]
mod tests;
#[cfg(feature = "import")]
mod token_reader;

use super::Importer;
#[cfg(feature = "import")]
use super::{ImportInput, ImportParse};

pub use dialect_detection::{detect_sql_dialect, looks_like_sql};
#[cfg(feature = "import")]
pub use generated_column_pre_pass::add_stored_to_generated_columns;
#[cfg(feature = "import")]
pub use identity_pre_pass::drop_identity_sequence_name;
#[cfg(feature = "import")]
pub use index_on_only_pre_pass::drop_index_on_only;
#[cfg(feature = "import")]
pub use source_text::statement_summary_of;
#[cfg(feature = "import")]
pub use sql_parse::{ParsedStatement, flavor_of_dialect, parse_statement};
#[cfg(feature = "import")]
pub use statement_splitter::{SqlStatement, split_statements};

/// The rules a dialect's SQL is read with; MariaDB is read with the MySQL rules.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SqlFlavor {
    /// MySQL and MariaDB.
    MySql,
    /// PostgreSQL.
    PostgreSql,
    /// SQLite.
    Sqlite,
}

/// The SQL importer, format `sql`.
#[derive(Debug, Clone, Copy)]
pub struct SqlImporter;

impl Importer for SqlImporter {
    fn format(&self) -> &'static str {
        "sql"
    }

    fn detects(&self, text: &str) -> bool {
        looks_like_sql(text)
    }

    #[cfg(feature = "import")]
    fn start(&self, input: ImportInput) -> Box<dyn ImportParse> {
        sql_parse::start_sql_parse(input)
    }
}
