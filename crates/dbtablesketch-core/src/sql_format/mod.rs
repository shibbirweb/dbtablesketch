//! The SQL formatter (TL-01): `sql.format` lays SQL out anew and never changes it. The request is
//! checked in every build; the formatter needs sqlparser's tokenizer, so it sits behind the
//! `import` feature and runs in `import.wasm` (D3 of `04-decisions.md`), where a core without it
//! waits for its answer as an export does.

#[cfg(feature = "import")]
mod format_sql;
#[cfg(feature = "import")]
mod layout;
mod options;
#[cfg(feature = "import")]
mod spacing;
mod sql_format_request;
#[cfg(all(test, feature = "import"))]
mod tests;
#[cfg(feature = "import")]
mod tokens;
#[cfg(feature = "import")]
mod word_kinds;

#[cfg(feature = "import")]
pub use format_sql::format_sql;
pub use options::{
    LARGEST_WIDTH, MOST_BLANK_LINES, SqlFormatCase, SqlFormatIndent, SqlFormatLogicalOperators,
    SqlFormatOptions, SqlFormatSemicolon, SqlFormatStyle,
};
pub use sql_format_request::{SQL_FORMAT_REQUESTS, SqlToFormat};
