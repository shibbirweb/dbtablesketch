//! MySQL SQL (EX-02.1; `mysql-dialect.ts`; MariaDB builds on it, `mariadb_dialect.rs`): backtick
//! names, inline keys and comments, `AUTO_INCREMENT`, `UNSIGNED`, and named enums written as
//! inline `enum(...)` values.

use super::sql_dialect::{SqlColumnContext, SqlDialect};
use super::type_parameters_text;
use crate::file_format::javascript_number_text;
use crate::model::{Column, ColumnDefault, ColumnType, Dialect, Index, Table};

/// Defaults MySQL takes without parentheses (with an optional `(<digits>)`, in any letter case);
/// other expressions need them (MySQL 8).
const BARE_DEFAULT_EXPRESSIONS: [&str; 6] = [
    "current_timestamp",
    "now",
    "localtime",
    "localtimestamp",
    "current_date",
    "current_time",
];

/// Whether an expression default is written without parentheses: one of
/// [`BARE_DEFAULT_EXPRESSIONS`], then nothing or `(` digits `)`.
fn is_bare_default_expression(expression: &str) -> bool {
    BARE_DEFAULT_EXPRESSIONS.iter().any(|word| {
        let Some(start) = expression.get(..word.len()) else {
            return false;
        };
        if !start.eq_ignore_ascii_case(word) {
            return false;
        }
        let rest = &expression[word.len()..];
        rest.is_empty()
            || rest
                .strip_prefix('(')
                .and_then(|inside| inside.strip_suffix(')'))
                .is_some_and(|digits| digits.bytes().all(|byte| byte.is_ascii_digit()))
    })
}

/// A string literal. NUL and Ctrl-Z are written as `\0` and `\Z`, as mysqldump writes them: the
/// mysql client refuses a raw NUL in a statement (EX-02.2).
fn quote_mysql_text(text: &str) -> String {
    let escaped = text
        .replace('\\', "\\\\")
        .replace('\'', "''")
        .replace('\0', "\\0")
        .replace('\u{1a}', "\\Z");
    format!("'{escaped}'")
}

/// A name in backticks.
fn quote_mysql_name(name: &str) -> String {
    format!("`{}`", name.replace('`', "``"))
}

/// MySQL.
#[derive(Debug, Clone, Copy)]
pub struct MySqlDialect;

impl SqlDialect for MySqlDialect {
    fn dialects(&self) -> &'static [Dialect] {
        &[Dialect::Mysql]
    }

    fn maximum_name_length(&self) -> usize {
        64
    }

    fn quote_name(&self, name: &str) -> String {
        quote_mysql_name(name)
    }

    fn quote_text(&self, text: &str) -> String {
        quote_mysql_text(text)
    }

    fn column_type(&self, column: &Column, context: &SqlColumnContext<'_>) -> String {
        let (written, array_dims) = match &column.column_type {
            ColumnType::NamedEnum { array_dims, .. } => {
                let values: Vec<String> = context
                    .named_enum
                    .map(|named_enum| {
                        named_enum
                            .values
                            .iter()
                            .map(|value| quote_mysql_text(&value.name))
                            .collect()
                    })
                    .unwrap_or_default();
                (format!("enum({})", values.join(", ")), *array_dims)
            }
            ColumnType::Named {
                name,
                params,
                array_dims,
                values,
            } => match values {
                Some(values) => {
                    let quoted: Vec<String> =
                        values.iter().map(|value| quote_mysql_text(value)).collect();
                    (format!("{name}({})", quoted.join(", ")), *array_dims)
                }
                None => (
                    format!("{name}{}", type_parameters_text(params)),
                    *array_dims,
                ),
            },
        };
        // MySQL has no array columns; an array is kept as JSON.
        let written = if array_dims > 0 {
            "json".to_string()
        } else {
            written
        };
        if column.unsigned {
            format!("{written} UNSIGNED")
        } else {
            written
        }
    }

    fn auto_increment(&self, _column: &Column) -> Option<String> {
        Some("AUTO_INCREMENT".to_string())
    }

    fn default_value(&self, value: &ColumnDefault) -> String {
        match value {
            ColumnDefault::String { value } => quote_mysql_text(value),
            ColumnDefault::Number { value } => javascript_number_text(*value),
            ColumnDefault::Boolean { value } => {
                if *value {
                    "TRUE".to_string()
                } else {
                    "FALSE".to_string()
                }
            }
            ColumnDefault::Null => "NULL".to_string(),
            ColumnDefault::Expression { value } => {
                if is_bare_default_expression(value) {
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
        false
    }

    fn has_schemas(&self) -> bool {
        false
    }

    fn comments_inline(&self) -> bool {
        true
    }

    fn inline_index(&self, index: &Index, parts: &str) -> Option<String> {
        let name = index
            .name
            .as_deref()
            .map_or_else(String::new, |name| format!(" {}", quote_mysql_name(name)));
        let method = index.method.as_deref().map(str::to_lowercase);
        if let Some(method @ ("fulltext" | "spatial")) = method.as_deref() {
            return Some(format!("{} KEY{name} ({parts})", method.to_uppercase()));
        }
        let using = match method.as_deref() {
            Some(method @ ("btree" | "hash")) => format!(" USING {}", method.to_uppercase()),
            _ => String::new(),
        };
        let comment = if index.comment.is_empty() {
            String::new()
        } else {
            format!(" COMMENT {}", quote_mysql_text(&index.comment))
        };
        let key = if index.kind == crate::model::IndexKind::Unique {
            "UNIQUE KEY"
        } else {
            "KEY"
        };
        Some(format!("{key}{name} ({parts}){using}{comment}"))
    }

    fn create_index(&self, _index: &Index, _table_name: &str, _parts: &str) -> String {
        String::new()
    }

    fn writes_index_prefix_length(&self) -> bool {
        true
    }

    fn takes_one_unnamed_column_check(&self) -> bool {
        false
    }

    fn expression_part(&self, expression: &str) -> String {
        format!("({expression})")
    }

    fn table_options(&self, table: &Table) -> String {
        if table.comment.is_empty() {
            String::new()
        } else {
            format!(" COMMENT={}", quote_mysql_text(&table.comment))
        }
    }

    fn drop_tables(&self, table_names: &[String]) -> String {
        [
            "SET FOREIGN_KEY_CHECKS = 0;".to_string(),
            format!("DROP TABLE IF EXISTS {};", table_names.join(", ")),
            "SET FOREIGN_KEY_CHECKS = 1;".to_string(),
        ]
        .join("\n")
    }

    fn drop_type(&self, _type_name: &str) -> Option<String> {
        None
    }

    fn has_transactional_ddl(&self) -> bool {
        false
    }

    fn takes_set_null_on_required_columns(&self) -> bool {
        false
    }

    fn creates_tables_without_columns(&self) -> bool {
        false
    }

    fn takes_enums_without_values(&self) -> bool {
        false
    }
}
