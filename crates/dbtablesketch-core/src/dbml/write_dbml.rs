//! Writes a schema as DBML text (`write-dbml.ts`): enums, tables with their columns, indexes,
//! checks, notes and records, relationships as `Ref`, groups as `TableGroup` and sticky notes, byte
//! for byte as the TypeScript core writes them. Reading the text again gives the same schema, except
//! for what DBML has no words for (CM-03.3; `as_dbml_can_say` in the tests lists that).

use std::collections::{HashMap, HashSet};

use super::dbml_text::{dbml_expression, dbml_name, dbml_string, in_double_quotes, is_plain_name};
use crate::file_format::javascript_number_text;
use crate::model::{
    Check, Column, ColumnDefault, ColumnType, Enum, Id, Index, IndexKind, IndexPart, RecordValue,
    Records, ReferentialAction, Relationship, RelationshipEnd, RelationshipKind, SchemaSection,
    SortOrder, Table,
};
use crate::rendering::format_column_type;

/// DBML's default schema, which readers take for the diagram's own.
const DEFAULT_SCHEMA_NAME: &str = "public";

/// Whether DBML reads one of the texts in a type's parentheses without quotes around the type: a
/// number, a word, or a string without quotes, backslashes, parentheses and control characters.
fn is_plain_type_argument(argument: &str) -> bool {
    if let Some(string) = argument
        .strip_prefix('\'')
        .and_then(|rest| rest.strip_suffix('\''))
    {
        return !string.contains(|character: char| {
            character.is_control() || matches!(character, '\'' | '\\' | '(' | ')')
        });
    }
    !argument.is_empty()
        && argument.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '_' | '.' | '+' | '-')
        })
}

/// A type DBML reads without quotes (`plainType`): a plain name, with plain arguments in its
/// parentheses.
fn is_plain_type(type_text: &str) -> bool {
    let Some((name, arguments)) = type_text.split_once('(') else {
        return is_plain_name(type_text);
    };
    let Some(arguments) = arguments.strip_suffix(')') else {
        return false;
    };
    is_plain_name(name) && has_plain_arguments(arguments)
}

/// Whether `text` is plain arguments with `, ` between them. A string can hold that too.
fn has_plain_arguments(text: &str) -> bool {
    let mut rest = text;
    loop {
        let string_length = rest
            .strip_prefix('\'')
            .and_then(|inside| inside.find('\''))
            .map(|length| length + 2);
        let argument_length = string_length
            .or_else(|| rest.find(", "))
            .unwrap_or(rest.len());
        let (argument, after_argument) = rest.split_at(argument_length);
        if !is_plain_type_argument(argument) {
            return false;
        }
        if after_argument.is_empty() {
            return true;
        }
        let Some(next) = after_argument.strip_prefix(", ") else {
            return false;
        };
        rest = next;
    }
}

/// A column default as DBML writes it.
fn default_value(default: &ColumnDefault) -> String {
    match default {
        ColumnDefault::String { value } => dbml_string(value),
        ColumnDefault::Number { value } => javascript_number_text(*value),
        ColumnDefault::Boolean { value } => value.to_string(),
        ColumnDefault::Null => "null".to_owned(),
        ColumnDefault::Expression { value } => dbml_expression(value),
    }
}

/// A value of a record's row.
fn record_value(value: &RecordValue) -> String {
    match value {
        RecordValue::Null => "null".to_owned(),
        RecordValue::Boolean(value) => value.to_string(),
        RecordValue::Number(value) => javascript_number_text(*value),
        RecordValue::Text(value) => dbml_string(value),
        RecordValue::Expression { expression } => dbml_expression(expression),
    }
}

/// ` [a, b]` for the settings, or nothing when there are none.
fn settings(parts: &[String]) -> String {
    if parts.is_empty() {
        return String::new();
    }
    format!(" [{}]", parts.join(", "))
}

/// A referential action as DBML writes it, with spaces for underscores (`set null`).
fn referential_action_text(action: ReferentialAction) -> &'static str {
    match action {
        ReferentialAction::Cascade => "cascade",
        ReferentialAction::Restrict => "restrict",
        ReferentialAction::SetNull => "set null",
        ReferentialAction::SetDefault => "set default",
        ReferentialAction::NoAction => "no action",
    }
}

/// The `Ref` sign of a relationship kind.
fn relationship_sign(kind: RelationshipKind) -> &'static str {
    match kind {
        RelationshipKind::ManyToOne => ">",
        RelationshipKind::OneToOne => "-",
        RelationshipKind::ManyToMany => "<>",
    }
}

/// The text of an optional field the TypeScript core tests for truth: `None` and `""` are absent.
fn present(text: Option<&String>) -> Option<&str> {
    text.map(String::as_str).filter(|text| !text.is_empty())
}

/// One column or more: the name alone, or `(a, b)`.
fn column_list(names: &[String]) -> String {
    match names {
        [name] => name.clone(),
        _ => format!("({})", names.join(", ")),
    }
}

/// The name of the column `column_id` in `table`, or the id itself when the table has no such
/// column.
fn column_name(table: &Table, column_id: &str) -> String {
    let column = table.columns.iter().find(|column| column.id == column_id);
    dbml_name(column.map_or(column_id, |column| column.name.as_str()))
}

/// The names of the columns of these ids.
fn column_names(table: &Table, column_ids: &[Id]) -> Vec<String> {
    column_ids
        .iter()
        .map(|column_id| column_name(table, column_id))
        .collect()
}

/// A part of an index with its order.
fn index_part(table: &Table, part: &IndexPart) -> String {
    let (written, order) = match part {
        IndexPart::Column {
            column_id, order, ..
        } => (column_name(table, column_id), order),
        IndexPart::Expression { expression, order } => (dbml_expression(expression), order),
    };
    match order {
        SortOrder::Asc => written,
        SortOrder::Desc => format!("{written} [desc]"),
    }
}

/// `note: '...'` for a comment that is not empty.
fn note_setting(comment: &str) -> Option<String> {
    (!comment.is_empty()).then(|| format!("note: {}", dbml_string(comment)))
}

fn has_name(check: &Check) -> bool {
    present(check.name.as_ref()).is_some()
}

/// The writer's state: the lines so far and the schema's lookups (`DbmlWriter`).
struct DbmlWriter<'schema> {
    lines: Vec<String>,
    schema: &'schema SchemaSection,
    schema_names: HashMap<&'schema str, &'schema str>,
    tables: HashMap<&'schema str, &'schema Table>,
    enums: HashMap<&'schema str, &'schema Enum>,
    /// The schema id and name of every enum in a schema.
    enum_names_by_schema: HashSet<(&'schema str, &'schema str)>,
}

impl<'schema> DbmlWriter<'schema> {
    fn new(schema: &'schema SchemaSection) -> Self {
        Self {
            lines: Vec::new(),
            schema,
            schema_names: schema
                .schemas
                .iter()
                .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
                .collect(),
            tables: schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
            enums: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum))
                .collect(),
            enum_names_by_schema: schema
                .enums
                .iter()
                .filter_map(|named_enum| {
                    Some((named_enum.schema_id.as_deref()?, named_enum.name.as_str()))
                })
                .collect(),
        }
    }

    fn push(&mut self, line: impl Into<String>) {
        self.lines.push(line.into());
    }

    /// `schema.name` when the object is in a known schema, otherwise the name alone.
    fn qualified(&self, schema_id: Option<&Id>, name: &str) -> String {
        let schema_name = schema_id
            .and_then(|schema_id| self.schema_names.get(schema_id.as_str()))
            .filter(|schema_name| !schema_name.is_empty());
        match schema_name {
            Some(schema_name) => format!("{}.{}", dbml_name(schema_name), dbml_name(name)),
            None => dbml_name(name),
        }
    }

    /// An enum's name as the type of a column of `table`. A bare name means the enum of the
    /// table's schema first, so the diagram's own enum says its schema when that one has the name
    /// too.
    fn enum_type_name(&self, table: &Table, named_enum: &Enum) -> String {
        let name = named_enum.name.as_str();
        let is_name_in_table_schema = table
            .schema_id
            .as_deref()
            .is_some_and(|schema_id| self.enum_names_by_schema.contains(&(schema_id, name)));
        if named_enum.schema_id.is_none() && is_name_in_table_schema {
            return format!("{DEFAULT_SCHEMA_NAME}.{}", dbml_name(name));
        }
        self.qualified(named_enum.schema_id.as_ref(), name)
    }

    fn column_type(&self, table: &Table, column: &Column) -> String {
        if let ColumnType::NamedEnum {
            enum_id,
            array_dims,
        } = &column.column_type
        {
            let name = self.enums.get(enum_id.as_str()).map_or_else(
                || "enum".to_owned(),
                |found| self.enum_type_name(table, found),
            );
            return format!("{name}{}", "[]".repeat(*array_dims as usize));
        }
        let mut type_text = format_column_type(&column.column_type, &HashMap::new());
        if column.unsigned {
            type_text.push_str(" unsigned");
        }
        if is_plain_type(&type_text) {
            return type_text;
        }
        in_double_quotes(&type_text)
    }

    fn write_column(&mut self, table: &Table, column: &Column) {
        let mut parts = Vec::new();
        if column.primary_key {
            parts.push("pk".to_owned());
        }
        if column.auto_increment || column.identity.is_some() {
            parts.push("increment".to_owned());
        }
        parts.push(if column.nullable { "null" } else { "not null" }.to_owned());
        if column.unique {
            parts.push("unique".to_owned());
        }
        if let Some(default) = &column.default {
            parts.push(format!("default: {}", default_value(default)));
        }
        // A column's setting has no place for a name; the table's block has.
        for check in column.checks.iter().filter(|check| !has_name(check)) {
            parts.push(format!("check: {}", dbml_expression(&check.expression)));
        }
        parts.extend(note_setting(&column.comment));
        let line = format!(
            "  {} {}{}",
            dbml_name(&column.name),
            self.column_type(table, column),
            settings(&parts)
        );
        self.push(line);
    }

    fn write_index(&mut self, table: &Table, index: &Index) {
        let mut options = Vec::new();
        match index.kind {
            IndexKind::Primary => options.push("pk".to_owned()),
            IndexKind::Unique => options.push("unique".to_owned()),
            IndexKind::Index => {}
        }
        if let Some(name) = present(index.name.as_ref()) {
            options.push(format!("name: {}", dbml_string(name)));
        }
        if let Some(method) = present(index.method.as_ref()) {
            let method = if is_plain_name(method) {
                method.to_owned()
            } else {
                dbml_string(method)
            };
            options.push(format!("type: {method}"));
        }
        options.extend(note_setting(&index.comment));
        let parts: Vec<String> = index
            .parts
            .iter()
            .map(|part| index_part(table, part))
            .collect();
        // The order of a part is read only between parentheses.
        let has_order = index.parts.iter().any(|part| match part {
            IndexPart::Column { order, .. } | IndexPart::Expression { order, .. } => {
                *order == SortOrder::Desc
            }
        });
        let columns = if has_order {
            format!("({})", parts.join(", "))
        } else {
            column_list(&parts)
        };
        self.push(format!("    {columns}{}", settings(&options)));
    }

    /// The checks of columns that have a name, then the table's own.
    fn write_checks(&mut self, table: &Table) {
        let checks: Vec<&Check> = table
            .columns
            .iter()
            .flat_map(|column| &column.checks)
            .filter(|check| has_name(check))
            .chain(&table.checks)
            .collect();
        if checks.is_empty() {
            return;
        }
        self.push("");
        self.push("  Checks {");
        for check in checks {
            let options: Vec<String> = present(check.name.as_ref())
                .map(|name| format!("name: {}", dbml_string(name)))
                .into_iter()
                .collect();
            let expression = dbml_expression(&check.expression);
            self.push(format!("    {expression}{}", settings(&options)));
        }
        self.push("  }");
    }

    fn write_records(&mut self, table: &Table, records: &Records) {
        let columns = column_names(table, &records.columns);
        self.push("");
        self.push(format!("  Records ({}) {{", columns.join(", ")));
        for row in &records.rows {
            let values: Vec<String> = (0..columns.len())
                .map(|position| record_value(row.get(position).unwrap_or(&RecordValue::Null)))
                .collect();
            self.push(format!("    {}", values.join(", ")));
        }
        self.push("  }");
    }

    fn write_table(&mut self, table: &Table) {
        let alias = present(table.alias.as_ref())
            .map(|alias| format!(" as {}", dbml_name(alias)))
            .unwrap_or_default();
        let options = present(table.color.as_ref())
            .map(|color| settings(&[format!("headercolor: {color}")]))
            .unwrap_or_default();
        let name = self.qualified(table.schema_id.as_ref(), &table.name);
        self.push(format!("Table {name}{alias}{options} {{"));
        for column in &table.columns {
            self.write_column(table, column);
        }
        if !table.indexes.is_empty() {
            self.push("");
            self.push("  Indexes {");
            for index in &table.indexes {
                self.write_index(table, index);
            }
            self.push("  }");
        }
        self.write_checks(table);
        if !table.comment.is_empty() {
            self.push("");
            self.push(format!("  Note: {}", dbml_string(&table.comment)));
        }
        if let Some(records) = &table.records
            && !records.columns.is_empty()
        {
            self.write_records(table, records);
        }
        self.push("}");
        self.push("");
    }

    /// `table.column` or `table.(a, b)`; `None` when the table is missing.
    fn endpoint(&self, end: &RelationshipEnd) -> Option<String> {
        let table = self.tables.get(end.table_id.as_str())?;
        Some(format!(
            "{}.{}",
            self.qualified(table.schema_id.as_ref(), &table.name),
            column_list(&column_names(table, &end.column_ids))
        ))
    }

    fn write_relationship(&mut self, relationship: &Relationship) {
        let (Some(from), Some(to)) = (
            self.endpoint(&relationship.from),
            self.endpoint(&relationship.to),
        ) else {
            return;
        };
        let mut options = Vec::new();
        if let Some(action) = relationship.on_delete {
            options.push(format!("delete: {}", referential_action_text(action)));
        }
        if let Some(action) = relationship.on_update {
            options.push(format!("update: {}", referential_action_text(action)));
        }
        if let Some(color) = present(relationship.color.as_ref()) {
            options.push(format!("color: {color}"));
        }
        options.extend(note_setting(&relationship.comment));
        let name = present(relationship.name.as_ref())
            .map(|name| format!(" {}", dbml_name(name)))
            .unwrap_or_default();
        let mark = |is_optional: bool| if is_optional { "?" } else { "" };
        let operator = format!(
            "{}{}{}",
            mark(relationship.from_optional),
            relationship_sign(relationship.kind),
            mark(relationship.to_optional)
        );
        self.push(format!(
            "Ref{name}: {from} {operator} {to}{}",
            settings(&options)
        ));
    }

    fn write(mut self) -> String {
        let schema = self.schema;
        for named_enum in &schema.enums {
            let name = self.qualified(named_enum.schema_id.as_ref(), &named_enum.name);
            let options: Vec<String> = note_setting(&named_enum.comment).into_iter().collect();
            self.push(format!("Enum {name}{} {{", settings(&options)));
            for value in &named_enum.values {
                let options: Vec<String> = note_setting(&value.comment).into_iter().collect();
                self.push(format!(
                    "  {}{}",
                    dbml_name(&value.name),
                    settings(&options)
                ));
            }
            self.push("}");
            self.push("");
        }
        for table in &schema.tables {
            self.write_table(table);
        }
        if !schema.relationships.is_empty() {
            for relationship in &schema.relationships {
                self.write_relationship(relationship);
            }
            self.push("");
        }
        for group in &schema.groups {
            let options: Vec<String> = present(group.color.as_ref())
                .map(|color| format!("color: {color}"))
                .into_iter()
                .chain(note_setting(&group.comment))
                .collect();
            let name = dbml_name(&group.name);
            self.push(format!("TableGroup {name}{} {{", settings(&options)));
            for table in schema
                .tables
                .iter()
                .filter(|table| table.group_id.as_ref() == Some(&group.id))
            {
                let name = self.qualified(table.schema_id.as_ref(), &table.name);
                self.push(format!("  {name}"));
            }
            self.push("}");
            self.push("");
        }
        for (position, note) in schema.notes.iter().enumerate() {
            let name = present(note.name.as_ref())
                .map_or_else(|| format!("note_{}", position + 1), str::to_owned);
            self.push(format!("Note {} {{", dbml_name(&name)));
            self.push(format!("  {}", dbml_string(&note.content)));
            self.push("}");
            self.push("");
        }
        while self.lines.last().is_some_and(String::is_empty) {
            self.lines.pop();
        }
        if self.lines.is_empty() {
            return String::new();
        }
        format!("{}\n", self.lines.join("\n"))
    }
}

/// The schema as DBML text (`writeDbml`): it ends with one newline, or is empty for an empty
/// schema.
pub fn write_dbml(schema: &SchemaSection) -> String {
    DbmlWriter::new(schema).write()
}
