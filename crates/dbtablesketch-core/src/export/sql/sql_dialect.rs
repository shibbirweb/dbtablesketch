//! What differs between the SQL dialects the exporter writes (EX-02; `sql-dialect.ts`): quoting,
//! column types and counters, defaults, comments, where indexes go, dropping and transactions. A
//! new dialect is a new type in [`super::SQL_DIALECTS`], written against this trait.

use crate::model::{Column, ColumnDefault, Dialect, Enum, Index, Table};

/// What a column's type needs beyond the column itself.
#[derive(Debug, Clone, Copy, Default)]
pub struct SqlColumnContext<'context> {
    /// The enum a column uses, when its type is a named enum.
    pub named_enum: Option<&'context Enum>,
    /// The enum's name as it is written in SQL (with its schema).
    pub enum_type_name: Option<&'context str>,
}

/// One SQL dialect the exporter writes.
pub trait SqlDialect: Sync {
    /// The diagram dialects this SQL dialect writes.
    fn dialects(&self) -> &'static [Dialect];

    /// The longest name the dialect takes; longer generated index names are shortened (IX-05).
    fn maximum_name_length(&self) -> usize;

    /// A name as an identifier, quoted where the dialect needs it.
    fn quote_name(&self, name: &str) -> String;

    /// A string literal.
    fn quote_text(&self, text: &str) -> String;

    /// The column's type with its params, arrays and attributes (`int UNSIGNED`).
    fn column_type(&self, column: &Column, context: &SqlColumnContext<'_>) -> String;

    /// What follows the type for a counting column, or `None` when the type cannot count.
    fn auto_increment(&self, column: &Column) -> Option<String>;

    /// A default value as the dialect writes it.
    fn default_value(&self, value: &ColumnDefault) -> String;

    /// Writes named enums as types before the tables (PostgreSQL), or inline (MySQL).
    fn has_enum_types(&self) -> bool;

    /// Keeps the name of a composite primary key (MySQL always calls it PRIMARY).
    fn names_primary_keys(&self) -> bool;

    /// Writes schemas as `CREATE SCHEMA` before the tables.
    fn has_schemas(&self) -> bool;

    /// Column comments inside the column definition (MySQL) or as `COMMENT ON` after the table.
    fn comments_inline(&self) -> bool;

    /// An index inside `CREATE TABLE` (MySQL), or `None` when indexes are separate statements.
    fn inline_index(&self, index: &Index, parts: &str) -> Option<String>;

    /// A separate `CREATE INDEX` statement (PostgreSQL).
    fn create_index(&self, index: &Index, table_name: &str, parts: &str) -> String;

    /// Writes a column part's prefix length, `name(42)` (MySQL).
    fn writes_index_prefix_length(&self) -> bool;

    /// Takes a column's check only alone, unnamed and after the comment (MariaDB); others go in
    /// the table.
    fn takes_one_unnamed_column_check(&self) -> bool;

    /// Takes an index on an expression (not MariaDB).
    fn has_expression_indexes(&self) -> bool;

    /// An expression index part as written in the dialect.
    fn expression_part(&self, expression: &str) -> String;

    /// Options after the closing parenthesis of `CREATE TABLE`.
    fn table_options(&self, table: &Table) -> String;

    /// Statements that drop the tables (already quoted names) so the script can run again.
    fn drop_tables(&self, table_names: &[String]) -> String;

    /// A statement that drops a type (enum) the script creates, or `None` where there are none.
    fn drop_type(&self, type_name: &str) -> Option<String>;

    /// Whether DDL can run inside a transaction (PostgreSQL), offered as `wrap_in_transaction`.
    fn has_transactional_ddl(&self) -> bool;
}
