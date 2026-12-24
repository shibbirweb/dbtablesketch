//! SQL export (EX-02; `sql-exporter.ts`; DB-10, DB-11, DB-15: MySQL, MariaDB, PostgreSQL, SQLite and SQL Server), in
//! the diagram's own dialect, since types are written as they are in the diagram. Options
//! (`09-core-interface.md`, Export): `include_records` writes the sample rows as `INSERT`
//! statements (`06-data-model.md`, Records), `include_drop_statements` drops the tables and enum
//! types first, `include_comments` (on by default) keeps the table and column comments, in SQLite
//! and SQL Server the index comments too, and `wrap_in_transaction` puts the script inside `BEGIN;` and `COMMIT;`
//! where the dialect runs DDL in a transaction.

mod mariadb_dialect;
mod mysql_dialect;
mod postgresql_dialect;
mod sql_dialect;
mod sqlite_dialect;
#[cfg(test)]
mod sqlite_tests;
mod sqlserver_dialect;
#[cfg(test)]
mod sqlserver_tests;
#[cfg(test)]
mod tests;
mod write_sql;

use serde_json::{Map, Value, json};

use super::{ExportContent, ExportInput, ExportOutput, Exporter, export_file_name};
use crate::file_format::javascript_number_text;
use crate::model::{Dialect, TypeParameter};
use crate::protocol::{CoreFailure, ErrorCode};

pub use mariadb_dialect::MariaDbDialect;
pub use mysql_dialect::MySqlDialect;
pub use postgresql_dialect::PostgreSqlDialect;
pub use sql_dialect::{
    Batches, DescribedPlace, ForeignKeySwitch, SqlColumnContext, SqlDialect, Transaction,
};
pub use sqlite_dialect::SqliteDialect;
pub use sqlserver_dialect::{SqlServerDialect, missing_schema_statements};
pub use write_sql::{
    SqlWriteOptions, SqlWriter, TableStatement, many_to_many_text, on_one_line,
    referential_action_words, write_sql, written_action_words,
};

/// The dialects SQL export writes; a new dialect is a new type here.
pub static SQL_DIALECTS: &[&dyn SqlDialect] = &[
    &MySqlDialect,
    &MariaDbDialect,
    &PostgreSqlDialect,
    &SqliteDialect,
    &SqlServerDialect,
];

/// A type's params as SQL writes them, `(10, 2)`, or nothing without params. Numbers are written
/// as JavaScript writes them.
fn type_parameters_text(params: &[TypeParameter]) -> String {
    if params.is_empty() {
        return String::new();
    }
    let texts: Vec<String> = params
        .iter()
        .map(|parameter| match parameter {
            TypeParameter::Number(number) => javascript_number_text(*number),
            TypeParameter::Text(text) => text.clone(),
        })
        .collect();
    format!("({})", texts.join(", "))
}

/// The SQL dialect that writes a diagram dialect.
fn sql_dialect_for(dialect: Dialect) -> Result<&'static dyn SqlDialect, CoreFailure> {
    SQL_DIALECTS
        .iter()
        .copied()
        .find(|candidate| candidate.dialects().contains(&dialect))
        .ok_or_else(|| {
            let dialect_name = json!(dialect);
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!(
                    "SQL export does not write {}",
                    dialect_name.as_str().unwrap_or_default()
                ),
                Map::from_iter([("dialect".to_string(), dialect_name)]),
            )
        })
}

/// A boolean option: missing or `null` is the fallback, anything else but a boolean fails.
fn boolean_option(
    options: &Map<String, Value>,
    name: &str,
    fallback: bool,
) -> Result<bool, CoreFailure> {
    match options.get(name) {
        None | Some(Value::Null) => Ok(fallback),
        Some(Value::Bool(value)) => Ok(*value),
        Some(_) => Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("{name} must be true or false"),
        )),
    }
}

/// Writes the scope as SQL DDL.
#[derive(Debug, Clone, Copy)]
pub struct SqlExporter;

impl Exporter for SqlExporter {
    fn format(&self) -> &'static str {
        "sql"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let options = input.options;
        let write_options = SqlWriteOptions {
            include_records: boolean_option(options, "include_records", false)?,
            include_drop_statements: boolean_option(options, "include_drop_statements", false)?,
            include_comments: boolean_option(options, "include_comments", true)?,
            wrap_in_transaction: boolean_option(options, "wrap_in_transaction", false)?,
        };
        let document = input.document;
        let sql = sql_dialect_for(document.dialect)?;
        if write_options.wrap_in_transaction && !sql.has_transactional_ddl() {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!(
                    "{} cannot run DDL inside a transaction",
                    document.dialect.display_name()
                ),
            ));
        }
        Ok(ExportOutput {
            filename: export_file_name(&document.name, ".sql"),
            mime: "application/sql".to_owned(),
            content: ExportContent::Text(write_sql(document, sql, write_options)),
        })
    }
}
