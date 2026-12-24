//! SQL Server's SQL (DB-15.7; `sqlserver-dialect.ts`), from Microsoft's Transact-SQL reference
//! (read 2026-12-23): names in brackets, texts as `N'...'`, `IDENTITY`, comments as the extended
//! property `MS_Description`, and batches that end with `GO` lines, as `sqlcmd` and SQL Server
//! Management Studio read them.

use super::sql_dialect::{
    Batches, DescribedPlace, SqlColumnContext, SqlDialect, Transaction, has_expression_part,
};
use super::type_parameters_text;
use crate::file_format::javascript_number_text;
use crate::model::{
    Column, ColumnDefault, ColumnType, Dialect, Index, IndexKind, IndexPart, Schema, Table,
    TypeParameter,
};
use crate::sqlserver_reserved_words::SQLSERVER_RESERVED_WORDS;

fn quote_sqlserver_name(name: &str) -> String {
    format!("[{}]", name.replace(']', "]]"))
}

fn quote_sqlserver_text(text: &str) -> String {
    format!("N'{}'", text.replace('\'', "''"))
}

/// Types of several words, such as `double precision` (Data type synonyms).
fn is_long_type_name(name: &str) -> bool {
    let words: Vec<String> = name.split(' ').map(str::to_ascii_lowercase).collect();
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    matches!(
        words.as_slice(),
        [
            "double" | "national" | "char" | "character" | "binary",
            "precision" | "varying" | "char" | "character" | "text"
        ] | [
            "double" | "national" | "char" | "character" | "binary",
            "precision" | "varying" | "char" | "character" | "text",
            "varying"
        ]
    )
}

/// Whether a word is `[a-z_][a-z0-9_]*` in any letter case and SQL Server does not reserve it.
fn is_plain_word(word: &str) -> bool {
    word.starts_with(|first: char| first.is_ascii_alphabetic() || first == '_')
        && word
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
        && !SQLSERVER_RESERVED_WORDS
            .split_ascii_whitespace()
            .any(|reserved| reserved.eq_ignore_ascii_case(word))
}

/// A type name as it is, with its schema if it has one; in brackets when it is not plain words.
fn written_type_name(name: &str) -> String {
    if is_long_type_name(name) {
        return name.to_string();
    }
    let words: Vec<String> = name
        .split('.')
        .map(|word| {
            if is_plain_word(word) {
                word.to_string()
            } else {
                quote_sqlserver_name(word)
            }
        })
        .collect();
    words.join(".")
}

/// The comment of the object that the levels lead to, each a type and a name.
fn description(levels: &[(&str, &str)], comment: &str) -> String {
    let mut statement = format!(
        "EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = {}",
        quote_sqlserver_text(comment)
    );
    for (level, (kind, name)) in levels.iter().enumerate() {
        statement.push_str(&format!(
            ", @level{level}type = N'{kind}', @level{level}name = {}",
            quote_sqlserver_text(name)
        ));
    }
    statement.push(';');
    statement
}

/// The statements that make a schema and its comment where they are not there yet, each to be sent
/// alone: a framework's migrations have no batches, and CREATE SCHEMA takes no condition.
pub fn missing_schema_statements(schema: &Schema) -> Vec<String> {
    let name = &schema.name;
    let schema_id = format!("SCHEMA_ID({})", quote_sqlserver_text(name));
    let create = quote_sqlserver_text(&format!("CREATE SCHEMA {}", quote_sqlserver_name(name)));
    let mut statements = vec![format!("IF {schema_id} IS NULL EXEC({create});")];
    if !schema.comment.is_empty() {
        statements.push(format!(
            "IF NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class = 3 AND major_id = {schema_id} AND name = N'MS_Description') {}",
            description(&[("SCHEMA", name)], &schema.comment)
        ));
    }
    statements
}

/// SQL Server and Azure SQL.
#[derive(Debug, Clone, Copy)]
pub struct SqlServerDialect;

impl SqlDialect for SqlServerDialect {
    fn dialects(&self) -> &'static [Dialect] {
        &[Dialect::Sqlserver]
    }

    fn maximum_name_length(&self) -> usize {
        128
    }

    fn quote_name(&self, name: &str) -> String {
        quote_sqlserver_name(name)
    }

    fn quote_text(&self, text: &str) -> String {
        quote_sqlserver_text(text)
    }

    /// There are no enums, sets, arrays or unsigned numbers; these are the types a change of
    /// dialect gives them (DB-15.9).
    fn column_type(&self, column: &Column, _context: &SqlColumnContext<'_>) -> String {
        match &column.column_type {
            ColumnType::NamedEnum { array_dims: 0, .. } => "nvarchar(255)".to_string(),
            ColumnType::Named {
                name,
                params,
                array_dims: 0,
                values,
            } if !name.eq_ignore_ascii_case("set") => {
                if values.is_some() || name.eq_ignore_ascii_case("enum") {
                    "nvarchar(255)".to_string()
                } else {
                    format!(
                        "{}{}",
                        written_type_name(name),
                        type_parameters_text(params)
                    )
                }
            }
            _ => "nvarchar(max)".to_string(),
        }
    }

    /// The types an identity may have; a decimal only without decimals (IDENTITY (Property)).
    fn auto_increment(&self, column: &Column) -> Option<String> {
        let ColumnType::Named {
            name,
            params,
            array_dims: 0,
            ..
        } = &column.column_type
        else {
            return None;
        };
        let can_count = match name.to_ascii_lowercase().as_str() {
            "tinyint" | "smallint" | "int" | "integer" | "bigint" => true,
            "decimal" | "dec" | "numeric" => params
                .get(1)
                .is_none_or(|scale| *scale == TypeParameter::Number(0.0)),
            _ => false,
        };
        let (seed, increment) = column
            .identity
            .as_ref()
            .map_or((1.0, 1.0), |identity| (identity.seed, identity.increment));
        can_count.then(|| {
            format!(
                "IDENTITY({},{})",
                javascript_number_text(seed),
                javascript_number_text(increment)
            )
        })
    }

    fn default_value(&self, value: &ColumnDefault) -> String {
        match value {
            ColumnDefault::String { value } => quote_sqlserver_text(value),
            ColumnDefault::Number { value } => javascript_number_text(*value),
            ColumnDefault::Boolean { value: true } => "1".to_string(),
            ColumnDefault::Boolean { value: false } => "0".to_string(),
            ColumnDefault::Null => "NULL".to_string(),
            ColumnDefault::Expression { value } => format!("({value})"),
        }
    }

    fn has_enum_types(&self) -> bool {
        false
    }

    fn names_primary_keys(&self) -> bool {
        true
    }

    fn has_schemas(&self) -> bool {
        true
    }

    fn comments_inline(&self) -> bool {
        false
    }

    fn inline_index(&self, _index: &Index, _parts: &str) -> Option<String> {
        None
    }

    fn create_index(&self, index: &Index, table_name: &str, parts: &str) -> String {
        let kind = if index.method.as_deref() == Some("spatial") {
            "SPATIAL "
        } else if index.kind == IndexKind::Unique {
            "UNIQUE "
        } else {
            ""
        };
        let name = quote_sqlserver_name(index.name.as_deref().unwrap_or_default());
        format!("CREATE {kind}INDEX {name} ON {table_name} ({parts});")
    }

    fn writes_index_prefix_length(&self) -> bool {
        false
    }

    fn takes_one_unnamed_column_check(&self) -> bool {
        false
    }

    fn refused_index_reason(&self, index: &Index, table: &Table) -> Option<&'static str> {
        if has_expression_part(index) {
            return Some("is on an expression, which SQL Server does not index");
        }
        match index.method.as_deref() {
            Some("fulltext") => {
                Some("is a full-text index, which SQL Server keeps in a catalog of its own")
            }
            // CREATE SPATIAL INDEX takes a bounding box for `geometry`, which a diagram does not
            // have.
            Some("spatial") if !is_on_geography(index, table) => Some(
                "is a spatial index, which SQL Server makes only with the bounds of its values",
            ),
            _ => None,
        }
    }

    fn expression_part(&self, expression: &str) -> String {
        format!("({expression})")
    }

    fn table_options(&self, _table: &Table) -> String {
        String::new()
    }

    /// A table that a foreign key names cannot be dropped (DROP TABLE), so those keys go first, the
    /// ones of other tables too.
    fn drop_tables(&self, table_names: &[String]) -> String {
        let table_ids: Vec<String> = table_names
            .iter()
            .map(|table_name| format!("  OBJECT_ID({})", quote_sqlserver_text(table_name)))
            .collect();
        format!(
            "DECLARE @dropForeignKeys nvarchar(max) = N'';\n\
             SELECT @dropForeignKeys = COALESCE(STRING_AGG(CONVERT(nvarchar(max), N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(parent_object_id)) + N' DROP CONSTRAINT ' + QUOTENAME(name) + N';'), N' '), N'')\n\
             FROM sys.foreign_keys\n\
             WHERE referenced_object_id IN (\n{}\n);\n\
             EXEC sys.sp_executesql @dropForeignKeys;\n\
             DROP TABLE IF EXISTS {};",
            table_ids.join(",\n"),
            table_names.join(", ")
        )
    }

    fn drop_type(&self, _type_name: &str) -> Option<String> {
        None
    }

    fn has_transactional_ddl(&self) -> bool {
        true
    }

    fn unique_keys_in_table(&self) -> bool {
        true
    }

    fn values_become_checks(&self) -> bool {
        true
    }

    fn transaction(&self) -> Transaction {
        Transaction {
            begin: "SET XACT_ABORT ON;\nBEGIN TRANSACTION;\nGO",
            commit: "COMMIT;",
        }
    }

    /// `sqlcmd` starts with `QUOTED_IDENTIFIER` off, and a filtered index needs both on (CREATE
    /// INDEX).
    fn batches(&self) -> Option<Batches> {
        Some(Batches {
            start: "SET ANSI_NULLS ON;\nSET QUOTED_IDENTIFIER ON;\nGO",
            end: "GO",
        })
    }

    /// CREATE SCHEMA has to be alone in its batch, so NOEXEC passes over it when the schema is
    /// there.
    fn create_schema(&self, schema: &Schema, is_repeatable: bool) -> String {
        let name = &schema.name;
        let mut script = format!("CREATE SCHEMA {};\nGO", quote_sqlserver_name(name));
        if !schema.comment.is_empty() {
            let statement = description(&[("SCHEMA", name)], &schema.comment);
            script = format!("{script}\n{statement}\nGO");
        }
        if is_repeatable {
            script = format!(
                "IF SCHEMA_ID({}) IS NOT NULL SET NOEXEC ON;\nGO\n{script}\nSET NOEXEC OFF;\nGO",
                quote_sqlserver_text(name)
            );
        }
        script
    }

    fn has_descriptions(&self) -> bool {
        true
    }

    fn describe(&self, place: &DescribedPlace<'_>, comment: &str) -> String {
        let mut levels = vec![
            ("SCHEMA", place.schema_name.unwrap_or("dbo")),
            ("TABLE", place.table_name),
        ];
        levels.extend(place.part);
        description(&levels, comment)
    }

    fn writes_null_after_counter(&self) -> bool {
        true
    }

    fn unique_keys_take_one_null(&self) -> bool {
        true
    }

    fn orders_primary_keys(&self) -> bool {
        true
    }

    fn has_restrict(&self) -> bool {
        false
    }

    fn counter_switch(&self, table_name: &str) -> Option<(String, String)> {
        Some((
            format!("SET IDENTITY_INSERT {table_name} ON;"),
            format!("SET IDENTITY_INSERT {table_name} OFF;"),
        ))
    }

    fn maximum_insert_rows(&self) -> Option<usize> {
        Some(1000)
    }

    /// Error 1761
    fn takes_set_null_on_required_columns(&self) -> bool {
        false
    }

    fn creates_tables_without_columns(&self) -> bool {
        false
    }

    fn counts_one_column(&self) -> bool {
        true
    }

    // Error 8148
    fn takes_one_column_check(&self) -> bool {
        true
    }
}

/// Whether every part of the index is a `geography` column.
fn is_on_geography(index: &Index, table: &Table) -> bool {
    index.parts.iter().all(|part| {
        table.columns.iter().any(|column| {
            matches!(part, IndexPart::Column { column_id, .. } if *column_id == column.id)
                && matches!(
                    &column.column_type,
                    ColumnType::Named { name, .. } if name.eq_ignore_ascii_case("geography")
                )
        })
    })
}
