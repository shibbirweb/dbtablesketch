//! Writes a schema as DBML text (`write-dbml.ts`): enums, tables with their columns, indexes and
//! notes, relationships as `Ref`, groups as `TableGroup` and sticky notes, byte for byte as the
//! TypeScript core writes them.

use std::collections::HashMap;

use crate::file_format::javascript_number_text;
use crate::model::{
    Column, ColumnDefault, Id, Index, IndexKind, IndexPart, ReferentialAction, Relationship,
    RelationshipEnd, RelationshipKind, SchemaSection, Table,
};
use crate::rendering::format_column_type;

/// A name DBML reads without quotes.
fn is_plain_name(name: &str) -> bool {
    let mut characters = name.chars();
    characters
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == '_')
        && characters.all(|character| character.is_ascii_alphanumeric() || character == '_')
}

/// A type DBML reads without quotes: a plain name with at most one parenthesized part that has no
/// parentheses inside (`^[A-Za-z_][A-Za-z0-9_]*(\([^()]*\))?$`).
fn is_plain_type(type_text: &str) -> bool {
    let (name, parameters) = match type_text.find('(') {
        Some(position) => type_text.split_at(position),
        None => (type_text, ""),
    };
    if !is_plain_name(name) {
        return false;
    }
    if parameters.is_empty() {
        return true;
    }
    parameters
        .strip_prefix('(')
        .and_then(|rest| rest.strip_suffix(')'))
        .is_some_and(|inside| !inside.contains(['(', ')']))
}

/// A name as DBML writes it: bare when it is plain, otherwise in double quotes with `\` and `"`
/// escaped (`dbmlName`).
pub fn dbml_name(name: &str) -> String {
    if is_plain_name(name) {
        return name.to_owned();
    }
    format!("\"{}\"", name.replace('\\', "\\\\").replace('"', "\\\""))
}

/// A string as DBML writes it: in `'''` when it has a newline (escaping `\` and `'''`), otherwise
/// in `'` (escaping `\` and `'`) (`dbmlString`).
pub fn dbml_string(text: &str) -> String {
    let escaped = text.replace('\\', "\\\\");
    if text.contains('\n') {
        return format!("'''{}'''", escaped.replace("'''", "\\'''"));
    }
    format!("'{}'", escaped.replace('\'', "\\'"))
}

/// A column default as DBML writes it.
fn default_value(default: &ColumnDefault) -> String {
    match default {
        ColumnDefault::String { value } => dbml_string(value),
        ColumnDefault::Number { value } => javascript_number_text(*value),
        ColumnDefault::Boolean { value } => value.to_string(),
        ColumnDefault::Null => "null".to_owned(),
        ColumnDefault::Expression { value } => format!("`{}`", value.replace('`', "\\`")),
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

/// The `Ref` symbol of a relationship kind.
fn relationship_symbol(kind: RelationshipKind) -> &'static str {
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
fn column_name<'table>(table: &'table Table, column_id: &'table str) -> &'table str {
    table
        .columns
        .iter()
        .find(|column| column.id == column_id)
        .map_or(column_id, |column| column.name.as_str())
}

/// The writer's state: the lines so far and the schema's lookups (`DbmlWriter`).
struct DbmlWriter<'schema> {
    lines: Vec<String>,
    schema: &'schema SchemaSection,
    schema_names: HashMap<&'schema str, &'schema str>,
    tables: HashMap<&'schema str, &'schema Table>,
    enum_names: HashMap<&'schema str, &'schema str>,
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
            enum_names: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum.name.as_str()))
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

    fn column_type(&self, column: &Column) -> String {
        let type_text = format_column_type(&column.column_type, &self.enum_names);
        if is_plain_type(&type_text) {
            return type_text;
        }
        format!("\"{}\"", type_text.replace('"', "\\\""))
    }

    fn write_column(&mut self, column: &Column) {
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
        if !column.comment.is_empty() {
            parts.push(format!("note: {}", dbml_string(&column.comment)));
        }
        let line = format!(
            "  {} {}{}",
            dbml_name(&column.name),
            self.column_type(column),
            settings(&parts)
        );
        self.push(line);
    }

    fn write_index(&mut self, table: &Table, index: &Index) {
        let parts: Vec<String> = index
            .parts
            .iter()
            .map(|part| match part {
                IndexPart::Column { column_id, .. } => dbml_name(column_name(table, column_id)),
                IndexPart::Expression { expression, .. } => format!("`{expression}`"),
            })
            .collect();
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
            options.push(format!("type: {method}"));
        }
        if !index.comment.is_empty() {
            options.push(format!("note: {}", dbml_string(&index.comment)));
        }
        self.push(format!("    {}{}", column_list(&parts), settings(&options)));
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
            self.write_column(column);
        }
        if !table.indexes.is_empty() {
            self.push("");
            self.push("  Indexes {");
            for index in &table.indexes {
                self.write_index(table, index);
            }
            self.push("  }");
        }
        if !table.comment.is_empty() {
            self.push("");
            self.push(format!("  Note: {}", dbml_string(&table.comment)));
        }
        self.push("}");
        self.push("");
    }

    /// `table.column` or `table.(a, b)`; `None` when the table is missing.
    fn endpoint(&self, end: &RelationshipEnd) -> Option<String> {
        let table = self.tables.get(end.table_id.as_str())?;
        let names: Vec<String> = end
            .column_ids
            .iter()
            .map(|column_id| dbml_name(column_name(table, column_id)))
            .collect();
        Some(format!(
            "{}.{}",
            self.qualified(table.schema_id.as_ref(), &table.name),
            column_list(&names)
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
        let name = present(relationship.name.as_ref())
            .map(|name| format!(" {}", dbml_name(name)))
            .unwrap_or_default();
        let symbol = relationship_symbol(relationship.kind);
        self.push(format!(
            "Ref{name}: {from} {symbol} {to}{}",
            settings(&options)
        ));
    }

    fn write(mut self) -> String {
        let schema = self.schema;
        for named_enum in &schema.enums {
            let name = self.qualified(named_enum.schema_id.as_ref(), &named_enum.name);
            self.push(format!("Enum {name} {{"));
            for value in &named_enum.values {
                let note = if value.comment.is_empty() {
                    String::new()
                } else {
                    settings(&[format!("note: {}", dbml_string(&value.comment))])
                };
                self.push(format!("  {}{note}", dbml_name(&value.name)));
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
            self.push(format!("TableGroup {} {{", dbml_name(&group.name)));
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
            let name = note
                .name
                .clone()
                .unwrap_or_else(|| format!("note_{}", position + 1));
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
