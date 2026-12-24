//! Writes a schema as DBML text (`write-dbml.ts`): enums, tables with their columns, indexes,
//! checks, notes and records, relationships as `Ref`, groups as `TableGroup` and sticky notes, byte
//! for byte as the TypeScript core writes them. Reading the text again gives the same schema, except
//! for what DBML has no words for (CM-03.3; `as_dbml_can_say` in the tests lists that).

use std::collections::{HashMap, HashSet};

use super::dbml_text::{dbml_expression, dbml_name, dbml_string, in_double_quotes, is_plain_name};
use crate::file_format::javascript_number_text;
use crate::model::{
    Check, CodeRelationships, Column, ColumnDefault, ColumnType, Enum, EnumValue, Group, Id, Index,
    IndexKind, IndexPart, Note, RecordValue, Records, ReferentialAction, Relationship,
    RelationshipEnd, RelationshipKind, SchemaSection, SortOrder, Table,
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
pub(super) fn default_value(default: &ColumnDefault) -> String {
    match default {
        ColumnDefault::String { value } => dbml_string(value),
        ColumnDefault::Number { value } => javascript_number_text(*value),
        ColumnDefault::Boolean { value } => value.to_string(),
        ColumnDefault::Null => "null".to_owned(),
        ColumnDefault::Expression { value } => dbml_expression(value),
    }
}

/// A value of a record's row.
pub(super) fn record_value(value: &RecordValue) -> String {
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
pub(super) fn referential_action_text(action: ReferentialAction) -> &'static str {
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

/// The signs between the sides of a relationship. `is_turned` writes the side with the foreign key
/// last, which only many to one can.
pub(super) fn relationship_operator(relationship: &Relationship, is_turned: bool) -> String {
    let mark = |is_optional: bool| if is_optional { "?" } else { "" };
    let from = mark(relationship.from_optional);
    let to = mark(relationship.to_optional);
    if is_turned {
        format!("{to}<{from}")
    } else {
        format!("{from}{}{to}", relationship_sign(relationship.kind))
    }
}

/// The text of an optional field the TypeScript core tests for truth: `None` and `""` are absent.
pub(super) fn present(text: Option<&String>) -> Option<&str> {
    text.map(String::as_str).filter(|text| !text.is_empty())
}

/// Whether a column's `ref` setting can say all of the relationship (CM-13.3). It has no words for a
/// name, a color, a note, an action or more than one column.
pub(super) fn fits_in_column(relationship: &Relationship) -> bool {
    relationship.from.column_ids.len() == 1
        && relationship.to.column_ids.len() == 1
        && present(relationship.name.as_ref()).is_none()
        && present(relationship.color.as_ref()).is_none()
        && relationship.comment.is_empty()
        && relationship.on_delete.is_none()
        && relationship.on_update.is_none()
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

pub(super) fn has_name(check: &Check) -> bool {
    present(check.name.as_ref()).is_some()
}

/// Writes the objects of one schema, each alone or all of them (`DbmlWriter`). Code mode's edits
/// (`edits/`) write new lines with it, so they look as in a text written whole.
pub(super) struct DbmlWriter<'schema> {
    schema: &'schema SchemaSection,
    schema_names: HashMap<&'schema str, &'schema str>,
    tables: HashMap<&'schema str, &'schema Table>,
    enums: HashMap<&'schema str, &'schema Enum>,
    /// The schema id and name of every enum in a schema.
    enum_names_by_schema: HashSet<(&'schema str, &'schema str)>,
    /// The relationships that stand in the settings of a column, by its table.
    in_columns: HashMap<&'schema str, Vec<&'schema Relationship>>,
}

impl<'schema> DbmlWriter<'schema> {
    pub(super) fn new(schema: &'schema SchemaSection) -> Self {
        Self {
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
            in_columns: HashMap::new(),
        }
    }

    /// Writes those of the relationships that fit there in the settings of their column on the
    /// many side, which is always `from`.
    pub(super) fn write_in_columns(
        &mut self,
        relationships: impl Iterator<Item = &'schema Relationship>,
    ) {
        for relationship in relationships.filter(|one| fits_in_column(one)) {
            let table_id = relationship.from.table_id.as_str();
            let column_id = &relationship.from.column_ids[0];
            let table = self.tables.get(table_id);
            let has_column =
                table.is_some_and(|table| table.columns.iter().any(|one| one.id == *column_id));
            if has_column && self.tables.contains_key(relationship.to.table_id.as_str()) {
                let in_table = self.in_columns.entry(table_id).or_default();
                in_table.push(relationship);
            }
        }
    }

    /// Whether the relationship stands in the settings of a column.
    pub(super) fn is_in_column(&self, relationship: &Relationship) -> bool {
        let in_table = self.in_columns.get(relationship.from.table_id.as_str());
        in_table.is_some_and(|found| found.iter().any(|one| one.id == relationship.id))
    }

    /// Whether a relationship stands in the settings of a column of this table.
    pub(super) fn has_ref_settings(&self, table_id: &str) -> bool {
        self.in_columns.contains_key(table_id)
    }

    /// The `ref` settings of a column: `ref: > users.id`.
    pub(super) fn ref_settings(&self, table_id: &str, column_id: &str) -> Vec<String> {
        let in_table = self.in_columns.get(table_id).into_iter().flatten();
        in_table
            .filter(|one| one.from.column_ids[0] == column_id)
            .filter_map(|one| {
                let operator = relationship_operator(one, false);
                Some(format!("ref: {operator} {}", self.endpoint(&one.to)?))
            })
            .collect()
    }

    /// `schema.name` when the object is in a known schema, otherwise the name alone.
    pub(super) fn qualified(&self, schema_id: Option<&Id>, name: &str) -> String {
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

    pub(super) fn column_type(&self, table: &Table, column: &Column) -> String {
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

    /// A column's line without its indentation.
    pub(super) fn column_line(&self, table: &Table, column: &Column) -> String {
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
        parts.extend(self.ref_settings(&table.id, &column.id));
        format!(
            "{} {}{}",
            dbml_name(&column.name),
            self.column_type(table, column),
            settings(&parts)
        )
    }

    pub(super) fn table_lines(&self, table: &Table) -> Vec<String> {
        let alias = present(table.alias.as_ref())
            .map(|alias| format!(" as {}", dbml_name(alias)))
            .unwrap_or_default();
        let options = present(table.color.as_ref())
            .map(|color| settings(&[format!("headercolor: {color}")]))
            .unwrap_or_default();
        let name = self.qualified(table.schema_id.as_ref(), &table.name);
        let mut lines = vec![format!("Table {name}{alias}{options} {{")];
        let columns = table.columns.iter();
        lines.extend(columns.map(|column| format!("  {}", self.column_line(table, column))));
        let index_lines: Vec<String> = table
            .indexes
            .iter()
            .map(|index| index_line(table, index))
            .collect();
        let check_lines: Vec<String> = checks_in_block(table).map(check_line).collect();
        for (keyword, block_lines) in [("Indexes", index_lines), ("Checks", check_lines)] {
            if !block_lines.is_empty() {
                lines.push(String::new());
                lines.extend(block_in_table(keyword, block_lines));
            }
        }
        if !table.comment.is_empty() {
            lines.push(String::new());
            lines.push(format!("  Note: {}", dbml_string(&table.comment)));
        }
        if let Some(records) = &table.records
            && !records.columns.is_empty()
        {
            lines.push(String::new());
            lines.extend(records_lines(table, records));
        }
        // Without a column nothing stands above the first of these (CM-08.1).
        if lines.get(1).is_some_and(String::is_empty) {
            lines.remove(1);
        }
        lines.push("}".to_owned());
        lines
    }

    /// `table.column` or `table.(a, b)`; `None` when the table is missing.
    pub(super) fn endpoint(&self, end: &RelationshipEnd) -> Option<String> {
        let table = self.tables.get(end.table_id.as_str())?;
        let columns = self.endpoint_columns(end)?;
        Some(format!("{}{columns}", self.member_name(table)))
    }

    /// What stands behind the table in an endpoint: `.column` or `.(a, b)`.
    pub(super) fn endpoint_columns(&self, end: &RelationshipEnd) -> Option<String> {
        let table = self.tables.get(end.table_id.as_str())?;
        let columns = column_list(&column_names(table, &end.column_ids));
        Some(format!(".{columns}"))
    }

    /// `Ref: a.b > c.d`; `None` when one of its tables is missing.
    pub(super) fn relationship_line(&self, relationship: &Relationship) -> Option<String> {
        let from = self.endpoint(&relationship.from)?;
        let to = self.endpoint(&relationship.to)?;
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
        let operator = relationship_operator(relationship, false);
        Some(format!(
            "Ref{name}: {from} {operator} {to}{}",
            settings(&options)
        ))
    }

    pub(super) fn enum_lines(&self, named_enum: &Enum) -> Vec<String> {
        let name = self.qualified(named_enum.schema_id.as_ref(), &named_enum.name);
        let options: Vec<String> = note_setting(&named_enum.comment).into_iter().collect();
        let mut lines = vec![format!("Enum {name}{} {{", settings(&options))];
        let values = named_enum.values.iter();
        lines.extend(values.map(|value| format!("  {}", enum_value_line(value))));
        lines.push("}".to_owned());
        lines
    }

    /// A table's name as a line of a group has it.
    pub(super) fn member_name(&self, table: &Table) -> String {
        self.qualified(table.schema_id.as_ref(), &table.name)
    }

    pub(super) fn group_lines(&self, group: &Group) -> Vec<String> {
        let options: Vec<String> = present(group.color.as_ref())
            .map(|color| format!("color: {color}"))
            .into_iter()
            .chain(note_setting(&group.comment))
            .collect();
        let name = dbml_name(&group.name);
        let mut lines = vec![format!("TableGroup {name}{} {{", settings(&options))];
        let tables = self.schema.tables.iter();
        lines.extend(
            tables
                .filter(|table| table.group_id.as_ref() == Some(&group.id))
                .map(|table| format!("  {}", self.member_name(table))),
        );
        lines.push("}".to_owned());
        lines
    }

    /// The lines of every block, in the writer's order; the relationships stand together as one.
    fn blocks(&self) -> Vec<Vec<String>> {
        let schema = self.schema;
        let enums = schema.enums.iter().map(|found| self.enum_lines(found));
        let tables = schema.tables.iter().map(|table| self.table_lines(table));
        let relationship_lines: Vec<String> = schema
            .relationships
            .iter()
            .filter(|relationship| !self.is_in_column(relationship))
            .filter_map(|relationship| self.relationship_line(relationship))
            .collect();
        let relationships = (!relationship_lines.is_empty()).then_some(relationship_lines);
        let groups = schema.groups.iter().map(|group| self.group_lines(group));
        let notes = schema.notes.iter().enumerate();
        enums
            .chain(tables)
            .chain(relationships)
            .chain(groups)
            .chain(notes.map(|(position, note)| note_lines(position, note)))
            .collect()
    }
}

/// An enum value's line without its indentation.
pub(super) fn enum_value_line(value: &EnumValue) -> String {
    let options: Vec<String> = note_setting(&value.comment).into_iter().collect();
    format!("{}{}", dbml_name(&value.name), settings(&options))
}

/// Makes the columns of a table's keys not null, as every text reads them, so a table can be
/// compared with what its text says.
pub fn settle_key_columns(table: &mut Table) {
    let keys = table.indexes.iter();
    let key_ids: HashSet<&Id> = keys
        .filter(|index| index.kind == IndexKind::Primary)
        .flat_map(|index| &index.parts)
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => Some(column_id),
            IndexPart::Expression { .. } => None,
        })
        .collect();
    for column in &mut table.columns {
        column.nullable &= !column.primary_key && !key_ids.contains(&column.id);
    }
}

/// An index's columns as the start of its line has them.
pub(super) fn index_columns(table: &Table, index: &Index) -> String {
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
    if has_order {
        format!("({})", parts.join(", "))
    } else {
        column_list(&parts)
    }
}

/// An index's method as its `type` setting has it.
pub(super) fn index_method(index: &Index) -> Option<String> {
    let method = present(index.method.as_ref())?;
    Some(if is_plain_name(method) {
        method.to_owned()
    } else {
        dbml_string(method)
    })
}

/// An index's line without its indentation.
pub(super) fn index_line(table: &Table, index: &Index) -> String {
    let mut options = Vec::new();
    match index.kind {
        IndexKind::Primary => options.push("pk".to_owned()),
        IndexKind::Unique => options.push("unique".to_owned()),
        IndexKind::Index => {}
    }
    if let Some(name) = present(index.name.as_ref()) {
        options.push(format!("name: {}", dbml_string(name)));
    }
    options.extend(index_method(index).map(|method| format!("type: {method}")));
    options.extend(note_setting(&index.comment));
    format!("{}{}", index_columns(table, index), settings(&options))
}

/// The checks that stand in a table's `Checks` block: those of its columns that have a name, then
/// its own.
pub(super) fn checks_in_block(table: &Table) -> impl Iterator<Item = &Check> {
    let of_columns = table.columns.iter().flat_map(|column| &column.checks);
    of_columns
        .filter(|check| has_name(check))
        .chain(&table.checks)
}

/// A check's line in a `Checks` block, without its indentation.
pub(super) fn check_line(check: &Check) -> String {
    let options: Vec<String> = present(check.name.as_ref())
        .map(|name| format!("name: {}", dbml_string(name)))
        .into_iter()
        .collect();
    format!(
        "{}{}",
        dbml_expression(&check.expression),
        settings(&options)
    )
}

/// A block in a table's body: `lines` without their indentation, between its braces.
pub(super) fn block_in_table(keyword: &str, lines: Vec<String>) -> Vec<String> {
    let mut block_lines = vec![format!("  {keyword} {{")];
    block_lines.extend(lines.into_iter().map(|line| format!("    {line}")));
    block_lines.push("  }".to_owned());
    block_lines
}

/// The columns that records have values for, as the block's header has them.
pub(super) fn records_columns(table: &Table, column_ids: &[Id]) -> String {
    format!("({})", column_names(table, column_ids).join(", "))
}

/// A row's line without its indentation.
pub(super) fn record_row(records: &Records, row: &[RecordValue]) -> String {
    let values: Vec<String> = (0..records.columns.len())
        .map(|position| record_value(row.get(position).unwrap_or(&RecordValue::Null)))
        .collect();
    values.join(", ")
}

pub(super) fn records_lines(table: &Table, records: &Records) -> Vec<String> {
    let rows = records.rows.iter().map(|row| record_row(records, row));
    let keyword = format!("Records {}", records_columns(table, &records.columns));
    block_in_table(&keyword, rows.collect())
}

/// The name a sticky note is written with; one without a name gets one by its place.
pub(super) fn note_name(position: usize, note: &Note) -> String {
    present(note.name.as_ref()).map_or_else(|| format!("note_{}", position + 1), str::to_owned)
}

/// A sticky note's block.
pub(super) fn note_lines(position: usize, note: &Note) -> Vec<String> {
    vec![
        format!("Note {} {{", dbml_name(&note_name(position, note))),
        format!("  {}", dbml_string(&note.content)),
        "}".to_owned(),
    ]
}

/// The schema as DBML text (`writeDbml`), each relationship as a `Ref`: it ends with one newline,
/// or is empty for an empty schema.
pub fn write_dbml(schema: &SchemaSection) -> String {
    write_dbml_as(schema, CodeRelationships::Separate)
}

/// The schema as DBML text, with its relationships where the diagram's setting says (CM-13.2).
pub fn write_dbml_as(schema: &SchemaSection, code_relationships: CodeRelationships) -> String {
    let mut writer = DbmlWriter::new(schema);
    if code_relationships == CodeRelationships::InColumn {
        writer.write_in_columns(schema.relationships.iter());
    }
    let mut text = String::new();
    for block in writer.blocks() {
        if !text.is_empty() {
            text.push('\n');
        }
        for line in block {
            text.push_str(&line);
            text.push('\n');
        }
    }
    text
}
