//! A stand-in for `import.wasm` (D11): spike #306's statement splitter and extraction on
//! sqlparser 0.64.0 behind one wasm-bindgen function, so its size and its speed in WebAssembly are
//! what CR-03 would ship. The extraction result stays inside; only a JSON summary crosses the
//! boundary, as the real module returns a payload.

pub mod extraction;
pub mod statement_splitter;

use std::collections::BTreeMap;

use serde::Serialize;
use sqlparser::ast::Statement;
use sqlparser::dialect::{Dialect, MySqlDialect, PostgreSqlDialect};
use sqlparser::parser::{Parser, ParserError};
use wasm_bindgen::prelude::wasm_bindgen;

use crate::statement_splitter::{SourceStatement, split_statements};

/// What one import read, the counts the timing script compares between native and WebAssembly.
#[derive(Serialize)]
pub struct ImportSummary {
    pub tables: usize,
    pub columns: usize,
    pub relationships: usize,
    pub indexes: usize,
    pub table_comments: usize,
    pub column_comments: usize,
    pub enums: usize,
    pub statements: usize,
    pub failed: usize,
    /// How many statements of each kind failed to parse (`CREATE FUNCTION`: 3).
    pub failed_kinds: BTreeMap<String, usize>,
    /// The first error message of each failed statement kind, for the deep nesting check.
    pub first_errors: BTreeMap<String, String>,
}

fn dialect_named(dialect_name: &str) -> Option<Box<dyn Dialect>> {
    match dialect_name {
        "mysql" => Some(Box::new(MySqlDialect {})),
        "postgresql" => Some(Box::new(PostgreSqlDialect {})),
        _ => None,
    }
}

fn parse_statement(
    dialect: &dyn Dialect,
    statement: &SourceStatement,
) -> Result<Vec<Statement>, ParserError> {
    Parser::new(dialect)
        .try_with_sql(&statement.text)?
        .parse_statements()
}

/// Splits, parses every statement and extracts the diagram, returning the summary.
pub fn summarize_import(text: &str, dialect_name: &str) -> Result<ImportSummary, String> {
    let dialect =
        dialect_named(dialect_name).ok_or_else(|| format!("unknown dialect {dialect_name}"))?;
    let is_mysql = dialect_name == "mysql";
    let split = split_statements(text, dialect.as_ref(), is_mysql);
    let mut parsed_statements = Vec::new();
    let mut failed_kinds: BTreeMap<String, usize> = BTreeMap::new();
    let mut first_errors: BTreeMap<String, String> = BTreeMap::new();
    for statement in &split.statements {
        match parse_statement(dialect.as_ref(), statement) {
            Ok(statements) => parsed_statements.extend(statements),
            Err(error) => {
                *failed_kinds.entry(statement.kind.clone()).or_default() += 1;
                first_errors
                    .entry(statement.kind.clone())
                    .or_insert_with(|| error.to_string());
            }
        }
    }
    let extracted = extraction::extract(&parsed_statements, is_mysql);
    Ok(ImportSummary {
        tables: extracted.table_names.len(),
        columns: extracted.column_names.len(),
        relationships: extracted.relationship_names.len(),
        indexes: extracted.index_names.len(),
        table_comments: extracted.commented_table_names.len(),
        column_comments: extracted.commented_column_names.len(),
        enums: extracted.enum_names.len(),
        statements: split.statements.len(),
        failed: failed_kinds.values().sum(),
        failed_kinds,
        first_errors,
    })
}

/// The one export of the module: the import summary of a dump as JSON, or `{"error": ...}`.
#[wasm_bindgen]
pub fn import_sql(text: &str, dialect_name: &str) -> String {
    match summarize_import(text, dialect_name) {
        Ok(summary) => serde_json::to_string(&summary).expect("the summary serializes"),
        Err(error) => serde_json::json!({ "error": error }).to_string(),
    }
}
