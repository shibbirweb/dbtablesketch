//! The SQL DDL importer (IM-05, IM-06, IM-07; `sql/sql-importer.ts` in the TypeScript core):
//! MySQL, MariaDB, PostgreSQL, SQLite and SQL Server. The input is cut into statements by our own splitter,
//! each statement is tokenized and parsed alone by sqlparser (decision D3, pinned exactly,
//! CR-03.12; SQLite's and SQL Server's are only tokenized), so one statement that cannot be read never fails the
//! file (CR-03.6). The dialect is the user's choice, or detected (IM-02.1), or the diagram's.
//!
//! Detection needs no sqlparser and is always built, so a core without the `import` feature
//! still recognizes SQL; everything that reads the statements sits behind the feature.

#[cfg(feature = "import")]
pub(super) mod column_definition;
mod dialect_detection;
#[cfg(feature = "import")]
mod generated_column_pre_pass;
#[cfg(feature = "import")]
mod identity_pre_pass;
#[cfg(feature = "import")]
mod index_on_only_pre_pass;
#[cfg(feature = "import")]
mod partition_pre_pass;
#[cfg(feature = "import")]
pub(super) mod schema_builder;
#[cfg(feature = "import")]
pub(super) mod source_text;
#[cfg(feature = "import")]
mod sql_parse;
#[cfg(feature = "import")]
mod sqlserver_columns;
#[cfg(feature = "import")]
mod sqlserver_statements;
#[cfg(all(test, feature = "import"))]
mod sqlserver_tests;
#[cfg(feature = "import")]
mod statement_kinds;
#[cfg(feature = "import")]
mod statement_splitter;
#[cfg(feature = "import")]
pub(super) mod table_constraint;
#[cfg(all(test, feature = "import"))]
mod tests;
#[cfg(feature = "import")]
pub(super) mod token_reader;

use super::Importer;
#[cfg(feature = "import")]
use super::{ImportInput, ImportParse};
use crate::model::Dialect;
use crate::schema_names::{is_default_schema_name, schema_name_key};

pub use dialect_detection::{detect_sql_dialect, looks_like_sql};
#[cfg(feature = "import")]
pub use generated_column_pre_pass::add_stored_to_generated_columns;
#[cfg(feature = "import")]
pub use identity_pre_pass::drop_identity_sequence_name;
#[cfg(feature = "import")]
pub use index_on_only_pre_pass::drop_index_on_only;
#[cfg(feature = "import")]
pub use partition_pre_pass::drop_table_partitions;
#[cfg(feature = "import")]
pub use source_text::statement_summary_of;
#[cfg(feature = "import")]
pub use sql_parse::{ParsedStatement, parse_statement};
#[cfg(all(test, feature = "import"))]
pub(crate) use statement_splitter::scanned_token_texts;
#[cfg(feature = "import")]
pub(crate) use statement_splitter::{
    BATCH_STATEMENT_WORDS, SqlLandmark, SqlLandmarkKind, sql_landmarks,
};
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
    /// SQL Server and Azure SQL.
    SqlServer,
}

impl SqlFlavor {
    /// The dialect whose rules the flavor's names follow.
    fn dialect_of_names(self) -> Dialect {
        match self {
            Self::MySql => Dialect::Mysql,
            Self::PostgreSql => Dialect::Postgresql,
            Self::Sqlite => Dialect::Sqlite,
            Self::SqlServer => Dialect::Sqlserver,
        }
    }

    /// Two written schema names with the same key are one schema.
    pub fn schema_name_key(self, schema_name: &str) -> String {
        schema_name_key(self.dialect_of_names(), schema_name)
    }

    /// Whether a written schema name is the default schema, which the diagram leaves out; SQLite
    /// calls the database file itself `main`.
    pub fn is_default_schema(self, schema_name: &str) -> bool {
        match self {
            Self::Sqlite => schema_name.to_lowercase() == "main",
            _ => is_default_schema_name(self.dialect_of_names(), schema_name),
        }
    }
}

/// The flavor a dialect is read with.
pub fn flavor_of_dialect(dialect: Dialect) -> SqlFlavor {
    match dialect {
        Dialect::Mysql | Dialect::Mariadb => SqlFlavor::MySql,
        Dialect::Postgresql => SqlFlavor::PostgreSql,
        Dialect::Sqlite => SqlFlavor::Sqlite,
        Dialect::Sqlserver => SqlFlavor::SqlServer,
    }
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
    fn start(&self, input: ImportInput) -> Option<Box<dyn ImportParse>> {
        Some(sql_parse::start_sql_parse(input))
    }
}
