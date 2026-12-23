//! SQLite SQL (DB-10.5, DB-10.4; `sqlite-dialect.ts`): every name in double quotes, keys, foreign
//! keys and checks inside `CREATE TABLE`, `INTEGER PRIMARY KEY AUTOINCREMENT` for a counting key,
//! `CREATE INDEX` after each table and comments as `--` lines. Checked in `sqlite3` 3.51.0.

use super::sql_dialect::{ForeignKeySwitch, SqlColumnContext, SqlDialect};
use super::type_parameters_text;
use crate::file_format::javascript_number_text;
use crate::model::{
    Column, ColumnDefault, ColumnType, Dialect, Index, IndexKind, Table, TypeParameter,
};
use crate::sqlite_reserved_words::needs_quotes_in_type;
use crate::type_catalog::{SqliteAffinity, sqlite_affinity};

/// The defaults SQLite takes without parentheses, in any letter case.
const BARE_DEFAULT_EXPRESSIONS: [&str; 3] = ["current_timestamp", "current_date", "current_time"];

fn quote_sqlite_name(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn quote_sqlite_text(text: &str) -> String {
    format!("'{}'", text.replace('\'', "''"))
}

/// Whether a word is `[a-z_][a-z0-9_$]*` in any letter case and SQLite reads it in a type name.
fn is_plain_type_word(word: &str) -> bool {
    word.starts_with(|first: char| first.is_ascii_alphabetic() || first == '_')
        && word
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'$')
        && !needs_quotes_in_type(word)
}

/// A type name may be several words; it is quoted whole when SQLite cannot read one of them.
fn written_type_name(name: &str) -> String {
    if name.split(' ').all(is_plain_type_word) {
        name.to_string()
    } else {
        quote_sqlite_name(name)
    }
}

/// SQLite takes one or two numbers after a type name and nothing else.
fn written_type_parameters(params: &[TypeParameter]) -> String {
    let are_numbers = params
        .iter()
        .all(|parameter| matches!(parameter, TypeParameter::Number(_)));
    if are_numbers && params.len() <= 2 {
        type_parameters_text(params)
    } else {
        String::new()
    }
}

/// The name and params of a type that is not an enum, a set or an array, which SQLite keeps as
/// text.
fn plain_type(column_type: &ColumnType) -> Option<(&str, &[TypeParameter])> {
    match column_type {
        ColumnType::Named {
            name,
            params,
            array_dims: 0,
            values: None,
        } => Some((name, params)),
        _ => None,
    }
}

/// SQLite.
#[derive(Debug, Clone, Copy)]
pub struct SqliteDialect;

impl SqlDialect for SqliteDialect {
    fn dialects(&self) -> &'static [Dialect] {
        &[Dialect::Sqlite]
    }

    /// SQLite has no limit of its own; MySQL's keeps generated names readable.
    fn maximum_name_length(&self) -> usize {
        64
    }

    fn quote_name(&self, name: &str) -> String {
        quote_sqlite_name(name)
    }

    fn quote_text(&self, text: &str) -> String {
        quote_sqlite_text(text)
    }

    fn column_type(&self, column: &Column, _context: &SqlColumnContext<'_>) -> String {
        plain_type(&column.column_type).map_or_else(
            || "text".to_string(),
            |(name, params)| {
                format!(
                    "{}{}",
                    written_type_name(name),
                    written_type_parameters(params)
                )
            },
        )
    }

    /// Only `key_in_column` counts; SQLite refuses `AUTOINCREMENT` anywhere else.
    fn auto_increment(&self, _column: &Column) -> Option<String> {
        None
    }

    fn default_value(&self, value: &ColumnDefault) -> String {
        match value {
            ColumnDefault::String { value } => quote_sqlite_text(value),
            ColumnDefault::Number { value } => javascript_number_text(*value),
            ColumnDefault::Boolean { value: true } => "TRUE".to_string(),
            ColumnDefault::Boolean { value: false } => "FALSE".to_string(),
            ColumnDefault::Null => "NULL".to_string(),
            ColumnDefault::Expression { value } => {
                let is_bare = BARE_DEFAULT_EXPRESSIONS
                    .iter()
                    .any(|expression| expression.eq_ignore_ascii_case(value));
                if is_bare {
                    value.clone()
                } else {
                    format!("({value})")
                }
            }
        }
    }

    fn has_enum_types(&self) -> bool {
        false
    }

    fn names_primary_keys(&self) -> bool {
        true
    }

    fn has_schemas(&self) -> bool {
        false
    }

    fn comments_inline(&self) -> bool {
        false
    }

    fn inline_index(&self, _index: &Index, _parts: &str) -> Option<String> {
        None
    }

    fn create_index(&self, index: &Index, table_name: &str, parts: &str) -> String {
        let name = index
            .name
            .as_deref()
            .map_or_else(String::new, |name| format!(" {}", quote_sqlite_name(name)));
        let kind = if index.kind == IndexKind::Unique {
            "UNIQUE INDEX"
        } else {
            "INDEX"
        };
        format!("CREATE {kind}{name} ON {table_name} ({parts});")
    }

    fn writes_index_prefix_length(&self) -> bool {
        false
    }

    fn takes_one_unnamed_column_check(&self) -> bool {
        false
    }

    fn expression_part(&self, expression: &str) -> String {
        format!("({expression})")
    }

    fn table_options(&self, _table: &Table) -> String {
        String::new()
    }

    /// SQLite drops one table per statement.
    fn drop_tables(&self, table_names: &[String]) -> String {
        table_names
            .iter()
            .map(|table_name| format!("DROP TABLE IF EXISTS {table_name};"))
            .collect::<Vec<String>>()
            .join("\n")
    }

    fn drop_type(&self, _type_name: &str) -> Option<String> {
        None
    }

    fn has_transactional_ddl(&self) -> bool {
        true
    }

    fn creates_tables_without_columns(&self) -> bool {
        false
    }

    fn foreign_keys_in_table(&self) -> bool {
        true
    }

    fn key_in_column(&self, column: &Column) -> Option<&'static str> {
        let (name, params) = plain_type(&column.column_type)?;
        // A counting key of any integer type: SQLite takes AUTOINCREMENT only on the name INTEGER
        // (D17).
        if column.auto_increment {
            return (sqlite_affinity(name) == SqliteAffinity::Integer)
                .then_some("INTEGER PRIMARY KEY AUTOINCREMENT");
        }
        (name.eq_ignore_ascii_case("integer") && params.is_empty()).then_some("INTEGER PRIMARY KEY")
    }

    fn unique_keys_in_table(&self) -> bool {
        true
    }

    fn values_become_checks(&self) -> bool {
        true
    }

    fn comment_lines(&self) -> bool {
        true
    }

    fn index_names_are_global(&self) -> bool {
        true
    }

    fn foreign_key_switch(&self) -> Option<ForeignKeySwitch> {
        Some(ForeignKeySwitch {
            off: "PRAGMA foreign_keys = OFF;",
            on: "PRAGMA foreign_keys = ON;",
        })
    }
}
