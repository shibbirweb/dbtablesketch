//! PostgreSQL export, following `apps/web/src/lib/core/ts-core/export/sql/` (`sql-exporter.ts`,
//! `sql-dialect.ts`, `postgresql-dialect.ts`, `write-sql.ts`), `index-names.ts` and
//! `export-file-name.ts`: schemas and enum types, one `CREATE TABLE` per table with its keys,
//! checks, indexes and comments, `INSERT`s for records, then foreign keys as `ALTER TABLE`.
//! Only PostgreSQL and scope `"all"`; the stand-in measures size, not every dialect.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::envelope::{ErrorCode, ProtocolError};
use crate::model::{
    Column, ColumnType, Default, Diagram, Dialect, Enum, Index, IndexKind, IndexPart, RecordValue,
    ReferentialAction, Relationship, RelationshipKind, SortOrder, Table,
};
use crate::search::type_param_text;

#[derive(Debug, Deserialize)]
pub struct ExportPayload {
    pub format: String,
    pub scope: Value,
    #[serde(default)]
    pub options: Map<String, Value>,
}

/// The stand-in sends the text where the real core transfers the bytes as an `ArrayBuffer`.
#[derive(Debug, Serialize)]
pub struct ExportResult {
    pub filename: String,
    pub mime: &'static str,
    pub bytes: String,
}

/// The export dialog's SQL options (09-core-interface.md, Export).
pub struct SqlWriteOptions {
    pub include_records: bool,
    pub include_drop_statements: bool,
    pub include_comments: bool,
    pub wrap_in_transaction: bool,
}

/// What differs between the SQL dialects the exporter writes; a new dialect is a new
/// implementation in `sql_dialect_for`.
pub trait SqlDialect {
    fn maximum_name_length(&self) -> usize;
    fn quote_name(&self, name: &str) -> String;
    fn quote_text(&self, text: &str) -> String;
    fn column_type(&self, column: &Column, enum_type_name: Option<&str>) -> String;
    fn auto_increment(&self, column: &Column) -> Option<&'static str>;
    fn default_value(&self, value: &Default) -> String;
    fn has_enum_types(&self) -> bool;
    fn names_primary_keys(&self) -> bool;
    fn has_schemas(&self) -> bool;
    fn comments_inline(&self) -> bool;
    fn create_index(
        &self,
        index_name: &str,
        index: &Index,
        table_name: &str,
        parts: &str,
    ) -> String;
    fn writes_index_prefix_length(&self) -> bool;
    fn expression_part(&self, expression: &str) -> String;
    fn drop_tables(&self, table_names: &[String]) -> String;
    fn drop_type(&self, type_name: &str) -> Option<String>;
    fn has_transactional_ddl(&self) -> bool;
}

/// Words PostgreSQL reserves; a name spelled like one is quoted.
const POSTGRESQL_RESERVED_WORDS: &[&str] = &[
    "all",
    "analyse",
    "analyze",
    "and",
    "any",
    "array",
    "as",
    "asc",
    "asymmetric",
    "authorization",
    "binary",
    "both",
    "case",
    "cast",
    "check",
    "collate",
    "collation",
    "column",
    "concurrently",
    "constraint",
    "create",
    "cross",
    "current_catalog",
    "current_date",
    "current_role",
    "current_schema",
    "current_time",
    "current_timestamp",
    "current_user",
    "default",
    "deferrable",
    "desc",
    "distinct",
    "do",
    "else",
    "end",
    "except",
    "false",
    "fetch",
    "for",
    "foreign",
    "freeze",
    "from",
    "full",
    "grant",
    "group",
    "having",
    "ilike",
    "in",
    "initially",
    "inner",
    "intersect",
    "into",
    "is",
    "isnull",
    "join",
    "lateral",
    "leading",
    "left",
    "like",
    "limit",
    "localtime",
    "localtimestamp",
    "natural",
    "not",
    "notnull",
    "null",
    "offset",
    "on",
    "only",
    "or",
    "order",
    "outer",
    "overlaps",
    "placing",
    "primary",
    "references",
    "returning",
    "right",
    "select",
    "session_user",
    "similar",
    "some",
    "symmetric",
    "system_user",
    "table",
    "tablesample",
    "then",
    "to",
    "trailing",
    "true",
    "union",
    "unique",
    "user",
    "using",
    "variadic",
    "verbose",
    "when",
    "where",
    "window",
    "with",
];

/// Integer types an identity column can have.
const COUNTING_TYPES: &[&str] = &[
    "smallint", "integer", "int", "int2", "int4", "int8", "bigint",
];

/// `^[a-z_][a-z0-9_$]*$` without a regular expression crate.
fn is_plain_name(name: &str) -> bool {
    let mut characters = name.chars();
    let Some(first) = characters.next() else {
        return false;
    };
    (first.is_ascii_lowercase() || first == '_')
        && characters.all(|character| {
            character.is_ascii_lowercase()
                || character.is_ascii_digit()
                || character == '_'
                || character == '$'
        })
}

fn number_text(number: f64) -> String {
    number.to_string()
}

pub struct PostgresqlDialect;

impl SqlDialect for PostgresqlDialect {
    fn maximum_name_length(&self) -> usize {
        63
    }

    fn quote_name(&self, name: &str) -> String {
        if is_plain_name(name) && !POSTGRESQL_RESERVED_WORDS.contains(&name) {
            name.to_owned()
        } else {
            format!("\"{}\"", name.replace('"', "\"\""))
        }
    }

    fn quote_text(&self, text: &str) -> String {
        format!("'{}'", text.replace('\'', "''"))
    }

    fn column_type(&self, column: &Column, enum_type_name: Option<&str>) -> String {
        let arrays = "[]".repeat(column.column_type.array_dims() as usize);
        match &column.column_type {
            // An inline enum gets a type of its own, made before the table (CO-09.2); other
            // inline values (a MySQL set) are text with a check, written by the table.
            ColumnType::NamedEnum { .. }
            | ColumnType::Named {
                values: Some(_), ..
            } => format!("{}{arrays}", enum_type_name.unwrap_or("text")),
            ColumnType::Named { name, params, .. } => {
                let params_text = if params.is_empty() {
                    String::new()
                } else {
                    let written: Vec<String> = params.iter().map(type_param_text).collect();
                    format!("({})", written.join(", "))
                };
                format!("{name}{params_text}{arrays}")
            }
        }
    }

    fn auto_increment(&self, column: &Column) -> Option<&'static str> {
        match &column.column_type {
            ColumnType::Named {
                name, array_dims, ..
            } if COUNTING_TYPES.contains(&name.as_str()) && *array_dims == 0 => {
                Some("GENERATED BY DEFAULT AS IDENTITY")
            }
            _ => None,
        }
    }

    fn default_value(&self, value: &Default) -> String {
        match value {
            Default::String { value } => self.quote_text(value),
            Default::Number { value } => number_text(*value),
            Default::Boolean { value } => (if *value { "TRUE" } else { "FALSE" }).to_owned(),
            Default::Null => "NULL".to_owned(),
            Default::Expression { value } => value.clone(),
        }
    }

    fn has_enum_types(&self) -> bool {
        true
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

    fn create_index(
        &self,
        index_name: &str,
        index: &Index,
        table_name: &str,
        parts: &str,
    ) -> String {
        let method = match &index.method {
            Some(method) if !method.is_empty() => format!(" USING {}", method.to_lowercase()),
            _ => String::new(),
        };
        let kind = if index.kind == IndexKind::Unique {
            "UNIQUE INDEX"
        } else {
            "INDEX"
        };
        format!(
            "CREATE {kind} {} ON {table_name}{method} ({parts});",
            self.quote_name(index_name)
        )
    }

    fn writes_index_prefix_length(&self) -> bool {
        false
    }

    fn expression_part(&self, expression: &str) -> String {
        format!("({expression})")
    }

    fn drop_tables(&self, table_names: &[String]) -> String {
        format!("DROP TABLE IF EXISTS {} CASCADE;", table_names.join(", "))
    }

    fn drop_type(&self, type_name: &str) -> Option<String> {
        Some(format!("DROP TYPE IF EXISTS {type_name} CASCADE;"))
    }

    fn has_transactional_ddl(&self) -> bool {
        true
    }
}

fn sql_dialect_for(dialect: Dialect) -> Result<&'static dyn SqlDialect, ProtocolError> {
    match dialect {
        Dialect::Postgresql => Ok(&PostgresqlDialect),
        other => Err(ProtocolError::new(
            ErrorCode::Unsupported,
            format!(
                "the core stand-in writes PostgreSQL only, not {}",
                other.name()
            ),
        )),
    }
}

fn referential_action_words(action: ReferentialAction) -> &'static str {
    match action {
        ReferentialAction::Cascade => "CASCADE",
        ReferentialAction::Restrict => "RESTRICT",
        ReferentialAction::SetNull => "SET NULL",
        ReferentialAction::SetDefault => "SET DEFAULT",
        ReferentialAction::NoAction => "NO ACTION",
    }
}

/// The generated name of an index: its table, its column names (or `expression`) and its kind.
fn generated_index_name(table: &Table, index: &Index) -> String {
    let mut words: Vec<&str> = vec![&table.name];
    for part in &index.parts {
        words.push(match part {
            IndexPart::Column { column_id, .. } => table
                .columns
                .iter()
                .find(|column| &column.id == column_id)
                .map_or("column", |column| column.name.as_str()),
            IndexPart::Expression { .. } => "expression",
        });
    }
    words.push(match index.kind {
        IndexKind::Index => "index",
        IndexKind::Unique => "unique",
        IndexKind::Primary => "pkey",
    });
    words.join("_")
}

/// FNV-1a over the UTF-16 code units: 32 bits, the same on every run and in every core.
fn stable_hash(text: &str) -> String {
    let mut hash: u32 = 0x811c_9dc5;
    for code_unit in text.encode_utf16() {
        hash ^= u32::from(code_unit);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    format!("{hash:08x}")
}

/// A name cut to `maximum_length` UTF-16 code units: its start, `_` and a hash of the whole name.
fn shortened_name(name: &str, maximum_length: usize) -> String {
    let code_units: Vec<u16> = name.encode_utf16().collect();
    if code_units.len() <= maximum_length {
        return name.to_owned();
    }
    let start = String::from_utf16_lossy(&code_units[..maximum_length - 9]);
    format!("{start}_{}", stable_hash(name))
}

fn is_file_name_whitespace(character: char) -> bool {
    character.is_whitespace() || character == '\u{feff}'
}

fn is_trimmed(character: char) -> bool {
    character == '.' || is_file_name_whitespace(character)
}

fn trim_dots_and_whitespace(characters: &[char]) -> &[char] {
    let mut start = 0;
    let mut end = characters.len();
    while start < end && is_trimmed(characters[start]) {
        start += 1;
    }
    while end > start && is_trimmed(characters[end - 1]) {
        end -= 1;
    }
    &characters[start..end]
}

/// The diagram's file name made safe for every file system, with `extension` in place of
/// `.dbts.json` (`diagramFileName` in `packages/file-format/src/file-name.ts`).
fn export_file_name(diagram_name: &str, extension: &str) -> String {
    const LONGEST_BASE_NAME: usize = 120;
    const REJECTED: &[char] = &['/', '\\', ':', '*', '?', '"', '<', '>', '|'];
    let mut safe: Vec<char> = Vec::new();
    for character in diagram_name.chars() {
        if is_file_name_whitespace(character) {
            if safe.last() != Some(&' ') {
                safe.push(' ');
            }
        } else if REJECTED.contains(&character)
            || (character as u32) < 0x20
            || character == '\u{7f}'
        {
            safe.push('-');
        } else {
            safe.push(character);
        }
    }
    let trimmed = trim_dots_and_whitespace(&safe);
    let shortened = &trimmed[..trimmed.len().min(LONGEST_BASE_NAME)];
    let base_name: String = trim_dots_and_whitespace(shortened).iter().collect();
    let base_name = if base_name.is_empty() {
        "diagram".to_owned()
    } else {
        base_name
    };
    format!("{base_name}{extension}")
}

/// An `enum` column that keeps its values on the column (MySQL style, CO-09.1).
fn inline_enum_values(column: &Column) -> Option<&Vec<String>> {
    match &column.column_type {
        ColumnType::Named {
            name,
            values: Some(values),
            ..
        } if name.to_lowercase() == "enum" => Some(values),
        _ => None,
    }
}

struct SqlWriter<'document> {
    document: &'document Diagram,
    sql: &'static dyn SqlDialect,
    schema_names: HashMap<&'document str, &'document str>,
    enums: HashMap<&'document str, &'document Enum>,
    tables: HashMap<&'document str, &'document Table>,
}

impl<'document> SqlWriter<'document> {
    fn new(document: &'document Diagram, sql: &'static dyn SqlDialect) -> Self {
        let schema = &document.schema;
        SqlWriter {
            document,
            sql,
            schema_names: schema
                .schemas
                .iter()
                .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
                .collect(),
            enums: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum))
                .collect(),
            tables: schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
        }
    }

    fn qualified_name(&self, schema_id: Option<&String>, name: &str) -> String {
        let schema_name = schema_id.and_then(|id| self.schema_names.get(id.as_str()));
        let quoted = self.sql.quote_name(name);
        match schema_name {
            Some(schema_name) if self.sql.has_schemas() => {
                format!("{}.{quoted}", self.sql.quote_name(schema_name))
            }
            _ => quoted,
        }
    }

    fn column_names(&self, table: &Table, column_ids: &[String]) -> String {
        column_ids
            .iter()
            .map(|column_id| {
                let name = table
                    .columns
                    .iter()
                    .find(|column| &column.id == column_id)
                    .map_or(column_id.as_str(), |column| column.name.as_str());
                self.sql.quote_name(name)
            })
            .collect::<Vec<_>>()
            .join(", ")
    }

    fn write(&self, options: &SqlWriteOptions) -> String {
        let mut blocks: Vec<String> = vec![format!(
            "-- {}\n-- SQL for {}, exported from DBTableSketch",
            self.document.name,
            self.document.dialect.name()
        )];
        if options.wrap_in_transaction {
            blocks.push("BEGIN;".to_owned());
        }
        if options.include_drop_statements
            && let Some(drop_statements) = self.drop_statements()
        {
            blocks.push(drop_statements);
        }
        let schema = &self.document.schema;
        if self.sql.has_schemas() && !schema.schemas.is_empty() {
            blocks.push(
                schema
                    .schemas
                    .iter()
                    .map(|namespace| {
                        format!(
                            "CREATE SCHEMA IF NOT EXISTS {};",
                            self.sql.quote_name(&namespace.name)
                        )
                    })
                    .collect::<Vec<_>>()
                    .join("\n"),
            );
        }
        if self.sql.has_enum_types() {
            for named_enum in &schema.enums {
                let values: Vec<String> = named_enum
                    .values
                    .iter()
                    .map(|value| self.sql.quote_text(&value.name))
                    .collect();
                blocks.push(format!(
                    "CREATE TYPE {} AS ENUM ({});",
                    self.enum_type_name(named_enum),
                    values.join(", ")
                ));
            }
            // An enum column with its own values gets a type of its own, named after it (CO-09.2).
            for table in &schema.tables {
                for column in &table.columns {
                    if let Some(values) = inline_enum_values(column) {
                        let values: Vec<String> = values
                            .iter()
                            .map(|value| self.sql.quote_text(value))
                            .collect();
                        blocks.push(format!(
                            "CREATE TYPE {} AS ENUM ({});",
                            self.inline_enum_type_name(table, column),
                            values.join(", ")
                        ));
                    }
                }
            }
        }
        for table in &schema.tables {
            blocks.push(self.table_statements(table));
        }
        if options.include_records {
            for table in &schema.tables {
                if let Some(inserts) = self.record_statements(table) {
                    blocks.push(inserts);
                }
            }
        }
        let foreign_keys: Vec<String> = schema
            .relationships
            .iter()
            .filter_map(|relationship| self.foreign_key_statement(relationship))
            .collect();
        if !foreign_keys.is_empty() {
            blocks.push(foreign_keys.join("\n"));
        }
        if options.wrap_in_transaction {
            blocks.push("COMMIT;".to_owned());
        }
        format!("{}\n", blocks.join("\n\n"))
    }

    /// The tables in reverse document order, then every enum type the script creates.
    fn drop_statements(&self) -> Option<String> {
        let tables = &self.document.schema.tables;
        let mut statements: Vec<String> = Vec::new();
        if !tables.is_empty() {
            let table_names: Vec<String> = tables
                .iter()
                .rev()
                .map(|table| self.qualified_name(table.schema_id.as_ref(), &table.name))
                .collect();
            statements.push(self.sql.drop_tables(&table_names));
        }
        if self.sql.has_enum_types() {
            let mut type_names: Vec<String> = self
                .document
                .schema
                .enums
                .iter()
                .map(|named_enum| self.enum_type_name(named_enum))
                .collect();
            for table in tables {
                for column in &table.columns {
                    if inline_enum_values(column).is_some() {
                        type_names.push(self.inline_enum_type_name(table, column));
                    }
                }
            }
            for type_name in &type_names {
                if let Some(drop_type) = self.sql.drop_type(type_name) {
                    statements.push(drop_type);
                }
            }
        }
        if statements.is_empty() {
            None
        } else {
            Some(statements.join("\n"))
        }
    }

    fn enum_type_name(&self, named_enum: &Enum) -> String {
        self.qualified_name(named_enum.schema_id.as_ref(), &named_enum.name)
    }

    fn inline_enum_type_name(&self, table: &Table, column: &Column) -> String {
        self.qualified_name(
            table.schema_id.as_ref(),
            &format!("{}_{}", table.name, column.name),
        )
    }

    fn table_statements(&self, table: &Table) -> String {
        let table_name = self.qualified_name(table.schema_id.as_ref(), &table.name);
        let mut lines: Vec<String> = table
            .columns
            .iter()
            .map(|column| self.column_definition(table, column))
            .collect();
        let primary_key = primary_key_columns(table);
        if !primary_key.is_empty() {
            let key_name = table
                .indexes
                .iter()
                .find(|index| index.kind == IndexKind::Primary)
                .and_then(|index| index.name.as_deref())
                .filter(|name| !name.is_empty());
            let constraint = match key_name {
                Some(key_name) if self.sql.names_primary_keys() => {
                    format!("CONSTRAINT {} ", self.sql.quote_name(key_name))
                }
                _ => String::new(),
            };
            lines.push(format!(
                "{constraint}PRIMARY KEY ({})",
                self.column_names(table, &primary_key)
            ));
        }
        for check in &table.checks {
            lines.push(format!(
                "{}CHECK ({})",
                self.constraint_name(check.name.as_deref()),
                check.expression
            ));
        }
        let mut separate_indexes: Vec<String> = Vec::new();
        for index in &table.indexes {
            if index.kind == IndexKind::Primary {
                continue;
            }
            let parts = self.index_parts(table, index);
            // An index without a name gets the generated one, cut to the dialect's limit (IX-05).
            let index_name = match &index.name {
                Some(name) => name.clone(),
                None => shortened_name(
                    &generated_index_name(table, index),
                    self.sql.maximum_name_length(),
                ),
            };
            separate_indexes.push(
                self.sql
                    .create_index(&index_name, index, &table_name, &parts),
            );
        }
        let indented: Vec<String> = lines.iter().map(|line| format!("  {line}")).collect();
        let mut statements = vec![format!(
            "CREATE TABLE {table_name} (\n{}\n);",
            indented.join(",\n")
        )];
        statements.extend(separate_indexes);
        if !self.sql.comments_inline() {
            if !table.comment.is_empty() {
                statements.push(format!(
                    "COMMENT ON TABLE {table_name} IS {};",
                    self.sql.quote_text(&table.comment)
                ));
            }
            for column in &table.columns {
                if !column.comment.is_empty() {
                    statements.push(format!(
                        "COMMENT ON COLUMN {table_name}.{} IS {};",
                        self.sql.quote_name(&column.name),
                        self.sql.quote_text(&column.comment)
                    ));
                }
            }
        }
        statements.join("\n")
    }

    fn constraint_name(&self, name: Option<&str>) -> String {
        match name {
            Some(name) if !name.is_empty() => {
                format!("CONSTRAINT {} ", self.sql.quote_name(name))
            }
            _ => String::new(),
        }
    }

    fn index_parts(&self, table: &Table, index: &Index) -> String {
        index
            .parts
            .iter()
            .map(|part| match part {
                IndexPart::Expression { expression, order } => {
                    format!(
                        "{}{}",
                        self.sql.expression_part(expression),
                        order_word(*order)
                    )
                }
                IndexPart::Column {
                    column_id,
                    order,
                    length,
                } => {
                    let prefix_length = match length {
                        Some(length) if self.sql.writes_index_prefix_length() => {
                            format!("({})", number_text(*length))
                        }
                        _ => String::new(),
                    };
                    format!(
                        "{}{prefix_length}{}",
                        self.column_names(table, std::slice::from_ref(column_id)),
                        order_word(*order)
                    )
                }
            })
            .collect::<Vec<_>>()
            .join(", ")
    }

    fn column_definition(&self, table: &Table, column: &Column) -> String {
        let named_enum = match &column.column_type {
            ColumnType::NamedEnum { enum_id, .. } => self.enums.get(enum_id.as_str()).copied(),
            ColumnType::Named { .. } => None,
        };
        let has_own_enum_type = self.sql.has_enum_types() && inline_enum_values(column).is_some();
        let enum_type_name = match named_enum {
            Some(named_enum) => Some(self.enum_type_name(named_enum)),
            None if has_own_enum_type => Some(self.inline_enum_type_name(table, column)),
            None => None,
        };
        let mut words = vec![
            self.sql.quote_name(&column.name),
            self.sql.column_type(column, enum_type_name.as_deref()),
        ];
        let counter = if column.auto_increment {
            self.sql.auto_increment(column)
        } else {
            None
        };
        if !column.nullable {
            words.push("NOT NULL".to_owned());
        }
        // A counting column takes its values from the counter, not from a default.
        if let Some(counter) = counter {
            words.push(counter.to_owned());
        } else if let Some(default) = &column.default {
            words.push(format!("DEFAULT {}", self.sql.default_value(default)));
        }
        if column.unique && !column.primary_key {
            words.push("UNIQUE".to_owned());
        }
        for check in &column.checks {
            words.push(format!(
                "{}CHECK ({})",
                self.constraint_name(check.name.as_deref()),
                check.expression
            ));
        }
        // A dialect without inline enums gets a check that keeps the values.
        if let ColumnType::Named {
            values: Some(values),
            ..
        } = &column.column_type
            && self.sql.has_enum_types()
            && !has_own_enum_type
        {
            let values: Vec<String> = values
                .iter()
                .map(|value| self.sql.quote_text(value))
                .collect();
            words.push(format!(
                "CHECK ({} IN ({}))",
                self.sql.quote_name(&column.name),
                values.join(", ")
            ));
        }
        if !column.comment.is_empty() && self.sql.comments_inline() {
            words.push(format!("COMMENT {}", self.sql.quote_text(&column.comment)));
        }
        words.join(" ")
    }

    fn record_value(&self, value: &RecordValue) -> String {
        match value {
            RecordValue::Null => "NULL".to_owned(),
            RecordValue::Text(text) => self.sql.quote_text(text),
            RecordValue::Number(number) => number_text(*number),
            RecordValue::Boolean(boolean) => (if *boolean { "TRUE" } else { "FALSE" }).to_owned(),
            RecordValue::Expression { expression } => expression.clone(),
        }
    }

    fn record_statements(&self, table: &Table) -> Option<String> {
        let records = table.records.as_ref()?;
        if records.rows.is_empty() {
            return None;
        }
        let table_name = self.qualified_name(table.schema_id.as_ref(), &table.name);
        let rows: Vec<String> = records
            .rows
            .iter()
            .map(|row| {
                let values: Vec<String> =
                    row.iter().map(|value| self.record_value(value)).collect();
                format!("  ({})", values.join(", "))
            })
            .collect();
        Some(format!(
            "INSERT INTO {table_name} ({}) VALUES\n{};",
            self.column_names(table, &records.columns),
            rows.join(",\n")
        ))
    }

    fn foreign_key_statement(&self, relationship: &Relationship) -> Option<String> {
        let from = self.tables.get(relationship.from.table_id.as_str())?;
        let to = self.tables.get(relationship.to.table_id.as_str())?;
        if relationship.kind == RelationshipKind::ManyToMany {
            return Some(format!(
                "-- {} and {} are many-to-many: that needs a join table, so no foreign key is written",
                from.name, to.name
            ));
        }
        let on_delete = relationship
            .on_delete
            .map(|action| format!(" ON DELETE {}", referential_action_words(action)))
            .unwrap_or_default();
        let on_update = relationship
            .on_update
            .map(|action| format!(" ON UPDATE {}", referential_action_words(action)))
            .unwrap_or_default();
        Some(format!(
            "ALTER TABLE {} ADD {}FOREIGN KEY ({}) REFERENCES {} ({}){on_delete}{on_update};",
            self.qualified_name(from.schema_id.as_ref(), &from.name),
            self.constraint_name(relationship.name.as_deref()),
            self.column_names(from, &relationship.from.column_ids),
            self.qualified_name(to.schema_id.as_ref(), &to.name),
            self.column_names(to, &relationship.to.column_ids),
        ))
    }
}

fn order_word(order: SortOrder) -> &'static str {
    match order {
        SortOrder::Desc => " DESC",
        SortOrder::Asc => "",
    }
}

/// The primary key: flagged columns, or the composite primary index.
fn primary_key_columns(table: &Table) -> Vec<String> {
    let flagged: Vec<String> = table
        .columns
        .iter()
        .filter(|column| column.primary_key)
        .map(|column| column.id.clone())
        .collect();
    if !flagged.is_empty() {
        return flagged;
    }
    table
        .indexes
        .iter()
        .find(|index| index.kind == IndexKind::Primary)
        .map(|index| {
            index
                .parts
                .iter()
                .filter_map(|part| match part {
                    IndexPart::Column { column_id, .. } => Some(column_id.clone()),
                    IndexPart::Expression { .. } => None,
                })
                .collect()
        })
        .unwrap_or_default()
}

fn boolean_option(
    options: &Map<String, Value>,
    name: &str,
    fallback: bool,
) -> Result<bool, ProtocolError> {
    match options.get(name) {
        None | Some(Value::Null) => Ok(fallback),
        Some(Value::Bool(value)) => Ok(*value),
        Some(_) => Err(ProtocolError::new(
            ErrorCode::InvalidRequest,
            format!("{name} must be true or false"),
        )),
    }
}

/// A copy of the diagram with every table and column comment left out.
fn without_comments(document: &Diagram) -> Diagram {
    let mut copy = document.clone();
    for table in &mut copy.schema.tables {
        table.comment.clear();
        for column in &mut table.columns {
            column.comment.clear();
        }
    }
    copy
}

pub fn export_document(
    document: &Diagram,
    payload: &ExportPayload,
) -> Result<ExportResult, ProtocolError> {
    if payload.format != "sql" {
        return Err(ProtocolError::new(
            ErrorCode::Unsupported,
            format!("the core stand-in exports sql only, not {}", payload.format),
        ));
    }
    if payload.scope != Value::String("all".to_owned()) {
        return Err(ProtocolError::new(
            ErrorCode::Unsupported,
            "the core stand-in exports scope \"all\" only",
        ));
    }
    let options = SqlWriteOptions {
        include_records: boolean_option(&payload.options, "include_records", false)?,
        include_drop_statements: boolean_option(
            &payload.options,
            "include_drop_statements",
            false,
        )?,
        include_comments: boolean_option(&payload.options, "include_comments", true)?,
        wrap_in_transaction: boolean_option(&payload.options, "wrap_in_transaction", false)?,
    };
    let sql = sql_dialect_for(document.dialect)?;
    if options.wrap_in_transaction && !sql.has_transactional_ddl() {
        return Err(ProtocolError::new(
            ErrorCode::InvalidRequest,
            "this dialect cannot run DDL inside a transaction",
        ));
    }
    let text = if options.include_comments {
        SqlWriter::new(document, sql).write(&options)
    } else {
        let written = without_comments(document);
        SqlWriter::new(&written, sql).write(&options)
    };
    Ok(ExportResult {
        filename: export_file_name(&document.name, ".sql"),
        mime: "application/sql",
        bytes: text,
    })
}
