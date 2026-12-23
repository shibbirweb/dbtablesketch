//! MariaDB SQL (DB-11.2; `mariadb-dialect.ts`): MySQL's, but for the UUID defaults, which MariaDB
//! writes without parentheses, and for the column checks and expression indexes it refuses
//! (MariaDB 12.3).

use super::mysql_dialect::MySqlDialect;
use super::sql_dialect::{SqlColumnContext, SqlDialect, has_expression_part};
use crate::model::{Column, ColumnDefault, Dialect, Index, Table};

/// The UUID functions, written as they are in a default (in any letter case).
const UUID_DEFAULT_EXPRESSIONS: [&str; 3] = ["uuid()", "uuid_v4()", "uuid_v7()"];

fn is_uuid_default_expression(expression: &str) -> bool {
    UUID_DEFAULT_EXPRESSIONS
        .iter()
        .any(|uuid_expression| expression.eq_ignore_ascii_case(uuid_expression))
}

/// MariaDB.
#[derive(Debug, Clone, Copy)]
pub struct MariaDbDialect;

impl SqlDialect for MariaDbDialect {
    fn dialects(&self) -> &'static [Dialect] {
        &[Dialect::Mariadb]
    }

    fn maximum_name_length(&self) -> usize {
        MySqlDialect.maximum_name_length()
    }

    fn quote_name(&self, name: &str) -> String {
        MySqlDialect.quote_name(name)
    }

    fn quote_text(&self, text: &str) -> String {
        MySqlDialect.quote_text(text)
    }

    fn column_type(&self, column: &Column, context: &SqlColumnContext<'_>) -> String {
        MySqlDialect.column_type(column, context)
    }

    fn auto_increment(&self, column: &Column) -> Option<String> {
        MySqlDialect.auto_increment(column)
    }

    fn default_value(&self, value: &ColumnDefault) -> String {
        match value {
            ColumnDefault::Expression { value } if is_uuid_default_expression(value) => {
                value.clone()
            }
            _ => MySqlDialect.default_value(value),
        }
    }

    fn has_enum_types(&self) -> bool {
        MySqlDialect.has_enum_types()
    }

    fn names_primary_keys(&self) -> bool {
        MySqlDialect.names_primary_keys()
    }

    fn has_schemas(&self) -> bool {
        MySqlDialect.has_schemas()
    }

    fn comments_inline(&self) -> bool {
        MySqlDialect.comments_inline()
    }

    fn inline_index(&self, index: &Index, parts: &str) -> Option<String> {
        MySqlDialect.inline_index(index, parts)
    }

    fn create_index(&self, index: &Index, table_name: &str, parts: &str) -> String {
        MySqlDialect.create_index(index, table_name, parts)
    }

    fn writes_index_prefix_length(&self) -> bool {
        MySqlDialect.writes_index_prefix_length()
    }

    fn takes_one_unnamed_column_check(&self) -> bool {
        true
    }

    fn refused_index_reason(&self, index: &Index, _table: &Table) -> Option<&'static str> {
        has_expression_part(index).then_some("is on an expression, which MariaDB does not index")
    }

    fn expression_part(&self, expression: &str) -> String {
        MySqlDialect.expression_part(expression)
    }

    fn table_options(&self, table: &Table) -> String {
        MySqlDialect.table_options(table)
    }

    fn drop_tables(&self, table_names: &[String]) -> String {
        MySqlDialect.drop_tables(table_names)
    }

    fn drop_type(&self, type_name: &str) -> Option<String> {
        MySqlDialect.drop_type(type_name)
    }

    fn has_transactional_ddl(&self) -> bool {
        MySqlDialect.has_transactional_ddl()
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
