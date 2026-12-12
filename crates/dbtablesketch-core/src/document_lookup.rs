//! Finding objects in the document by id (`document-lookup.ts` in the TypeScript core).
//! References use ids, never names (`06-data-model.md`), so every operation starts here; a
//! missing id fails with `not_found`, a taken one with `conflict`.
//!
//! Ids an operation names come as JSON values: a missing or non-text id finds nothing, and the
//! message names it as JavaScript's `String(value)` does.

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use crate::model::{Check, Column, Diagram, Id, Table};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// The kind of object an id names.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ObjectKind {
    /// The diagram itself.
    Diagram,
    /// A database schema.
    Schema,
    /// A named enum.
    Enum,
    /// A table.
    Table,
    /// A column.
    Column,
    /// An index.
    Index,
    /// A check constraint.
    Check,
    /// A relationship.
    Relationship,
    /// A group.
    Group,
    /// A note.
    Note,
}

impl ObjectKind {
    /// The kind's name in messages, as the TypeScript core writes it (`ObjectKindInDocument`).
    pub fn name(self) -> &'static str {
        match self {
            Self::Diagram => "diagram",
            Self::Schema => "schema",
            Self::Enum => "enum",
            Self::Table => "table",
            Self::Column => "column",
            Self::Index => "index",
            Self::Check => "check",
            Self::Relationship => "relationship",
            Self::Group => "group",
            Self::Note => "note",
        }
    }
}

/// Every id in the document with the kind of object it names.
pub fn collect_object_ids(document: &Diagram) -> HashMap<&str, ObjectKind> {
    let mut ids = HashMap::from([(document.id.as_str(), ObjectKind::Diagram)]);
    let schema = &document.schema;
    for namespace in &schema.schemas {
        ids.insert(namespace.id.as_str(), ObjectKind::Schema);
    }
    for named_enum in &schema.enums {
        ids.insert(named_enum.id.as_str(), ObjectKind::Enum);
    }
    for table in &schema.tables {
        ids.insert(table.id.as_str(), ObjectKind::Table);
        for column in &table.columns {
            ids.insert(column.id.as_str(), ObjectKind::Column);
            for check in &column.checks {
                ids.insert(check.id.as_str(), ObjectKind::Check);
            }
        }
        for index in &table.indexes {
            ids.insert(index.id.as_str(), ObjectKind::Index);
        }
        for check in &table.checks {
            ids.insert(check.id.as_str(), ObjectKind::Check);
        }
    }
    for relationship in &schema.relationships {
        ids.insert(relationship.id.as_str(), ObjectKind::Relationship);
    }
    for group in &schema.groups {
        ids.insert(group.id.as_str(), ObjectKind::Group);
    }
    for note in &schema.notes {
        ids.insert(note.id.as_str(), ObjectKind::Note);
    }
    ids
}

/// Fails with `conflict` when an object with one of these ids already exists, or when the list
/// names an id twice (09: the core rejects duplicates).
pub fn require_unused_ids<'id>(
    document: &Diagram,
    ids: impl IntoIterator<Item = &'id str>,
) -> Result<(), CoreFailure> {
    let taken = collect_object_ids(document);
    let mut seen = HashSet::new();
    for id in ids {
        if taken.contains_key(id) || !seen.insert(id) {
            return Err(CoreFailure::with_details(
                ErrorCode::Conflict,
                format!("An object with id {id} already exists"),
                Map::from_iter([("id".to_string(), json!(id))]),
            ));
        }
    }
    Ok(())
}

/// `not_found` for an object of `kind` (`Table`, `Column`, ...) with the given id.
pub fn not_found(kind: &str, id: Option<&Value>) -> CoreFailure {
    let mut details = Map::new();
    if let Some(id) = id {
        details.insert("id".to_string(), id.clone());
    }
    CoreFailure::with_details(
        ErrorCode::NotFound,
        format!("{kind} {} does not exist", javascript_text(id)),
        details,
    )
}

/// The id a field names, when it is text.
fn id_text(id: Option<&Value>) -> Option<&str> {
    id.and_then(Value::as_str)
}

/// The position of the table with this id.
pub fn find_table_position(document: &Diagram, table_id: &str) -> Option<usize> {
    document
        .schema
        .tables
        .iter()
        .position(|table| table.id == table_id)
}

/// The position of the table an operation names; `not_found` when there is none.
pub fn require_table(document: &Diagram, table_id: Option<&Value>) -> Result<usize, CoreFailure> {
    id_text(table_id)
        .and_then(|table_id| find_table_position(document, table_id))
        .ok_or_else(|| not_found("Table", table_id))
}

/// Where a column is: its table's position and its own position in the table.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ColumnPlace {
    /// The table's position in `schema.tables`.
    pub table_position: usize,
    /// The column's position in the table's `columns`.
    pub column_position: usize,
}

impl ColumnPlace {
    /// The table the column is in.
    pub fn table<'document>(&self, document: &'document Diagram) -> &'document Table {
        &document.schema.tables[self.table_position]
    }

    /// The column itself.
    pub fn column<'document>(&self, document: &'document Diagram) -> &'document Column {
        &self.table(document).columns[self.column_position]
    }
}

/// Where the column with this id is.
pub fn find_column(document: &Diagram, column_id: &str) -> Option<ColumnPlace> {
    document
        .schema
        .tables
        .iter()
        .enumerate()
        .find_map(|(table_position, table)| {
            let column_position = table
                .columns
                .iter()
                .position(|column| column.id == column_id)?;
            Some(ColumnPlace {
                table_position,
                column_position,
            })
        })
}

/// Where the column an operation names is; `not_found` when there is none.
pub fn require_column(
    document: &Diagram,
    column_id: Option<&Value>,
) -> Result<ColumnPlace, CoreFailure> {
    id_text(column_id)
        .and_then(|column_id| find_column(document, column_id))
        .ok_or_else(|| not_found("Column", column_id))
}

/// Fails with `not_found` when a schema id is given and no schema has it.
pub fn require_schema_reference(
    document: &Diagram,
    schema_id: Option<&str>,
) -> Result<(), CoreFailure> {
    match schema_id {
        Some(schema_id)
            if !schema_id.is_empty()
                && !document
                    .schema
                    .schemas
                    .iter()
                    .any(|namespace| namespace.id == schema_id) =>
        {
            Err(not_found("Schema", Some(&json!(schema_id))))
        }
        _ => Ok(()),
    }
}

/// Fails with `not_found` when a group id is given and no group has it.
pub fn require_group_reference(
    document: &Diagram,
    group_id: Option<&str>,
) -> Result<(), CoreFailure> {
    match group_id {
        Some(group_id)
            if !group_id.is_empty()
                && !document
                    .schema
                    .groups
                    .iter()
                    .any(|group| group.id == group_id) =>
        {
            Err(not_found("Group", Some(&json!(group_id))))
        }
        _ => Ok(()),
    }
}

/// Fails with `not_found` when the column uses a named enum the diagram does not have.
pub fn require_enum_reference(document: &Diagram, column: &Column) -> Result<(), CoreFailure> {
    if let crate::model::ColumnType::NamedEnum { enum_id, .. } = &column.column_type
        && !document
            .schema
            .enums
            .iter()
            .any(|named_enum| &named_enum.id == enum_id)
    {
        return Err(not_found("Enum", Some(&json!(enum_id))));
    }
    Ok(())
}

/// Every id a table holds: itself, its columns (with their checks), indexes and checks.
pub fn ids_in_table(table: &Table) -> Vec<&str> {
    let mut ids = vec![table.id.as_str()];
    for column in &table.columns {
        ids.push(column.id.as_str());
        ids.extend(column.checks.iter().map(|check| check.id.as_str()));
    }
    ids.extend(table.indexes.iter().map(|index| index.id.as_str()));
    ids.extend(table.checks.iter().map(|check| check.id.as_str()));
    ids
}

/// The id as an owned `Id`, for a touched list that outlives the document borrow.
pub fn owned_ids(ids: Vec<&str>) -> Vec<Id> {
    ids.into_iter().map(str::to_string).collect()
}

/// Where an index is: its table's position and its own position in the table's `indexes`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct IndexPlace {
    /// The table's position in `schema.tables`.
    pub table_position: usize,
    /// The index's position in the table's `indexes`.
    pub index_position: usize,
}

/// Where the index an operation names is (`findIndex` in `index-operations.ts`); `not_found`
/// when there is none.
pub fn require_index(
    document: &Diagram,
    index_id: Option<&Value>,
) -> Result<IndexPlace, CoreFailure> {
    id_text(index_id)
        .and_then(|index_id| {
            document
                .schema
                .tables
                .iter()
                .enumerate()
                .find_map(|(table_position, table)| {
                    let index_position = table
                        .indexes
                        .iter()
                        .position(|index| index.id == index_id)?;
                    Some(IndexPlace {
                        table_position,
                        index_position,
                    })
                })
        })
        .ok_or_else(|| not_found("Index", index_id))
}

/// What holds a check: the table itself or one of its columns.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CheckOwner {
    /// A table check.
    Table,
    /// A check of the column at this position in the table's `columns`.
    Column(usize),
}

/// Where a check is: its table, its owner in the table and its position in the owner's `checks`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CheckPlace {
    /// The table's position in `schema.tables`.
    pub table_position: usize,
    /// The table or column that holds the check.
    pub owner: CheckOwner,
    /// The check's position in the owner's `checks`.
    pub check_position: usize,
}

impl CheckPlace {
    /// The id of the table or column that holds the check.
    pub fn owner_id<'document>(&self, document: &'document Diagram) -> &'document str {
        let table = &document.schema.tables[self.table_position];
        match self.owner {
            CheckOwner::Table => &table.id,
            CheckOwner::Column(column_position) => &table.columns[column_position].id,
        }
    }

    /// The checks list of the owner, for the recorder.
    pub fn owner_checks(self) -> impl Fn(&mut Diagram) -> &mut Vec<Check> {
        move |document| {
            let table = &mut document.schema.tables[self.table_position];
            match self.owner {
                CheckOwner::Table => &mut table.checks,
                CheckOwner::Column(column_position) => &mut table.columns[column_position].checks,
            }
        }
    }
}

/// Where the check an operation names is (`findCheck`): a table's own checks come before its
/// columns'. `not_found` when there is none.
pub fn require_check(
    document: &Diagram,
    check_id: Option<&Value>,
) -> Result<CheckPlace, CoreFailure> {
    id_text(check_id)
        .and_then(|check_id| {
            document
                .schema
                .tables
                .iter()
                .enumerate()
                .find_map(|(table_position, table)| {
                    let owners = std::iter::once((CheckOwner::Table, &table.checks)).chain(
                        table.columns.iter().enumerate().map(|(position, column)| {
                            (CheckOwner::Column(position), &column.checks)
                        }),
                    );
                    owners.into_iter().find_map(|(owner, checks)| {
                        let check_position =
                            checks.iter().position(|check| check.id == check_id)?;
                        Some(CheckPlace {
                            table_position,
                            owner,
                            check_position,
                        })
                    })
                })
        })
        .ok_or_else(|| not_found("Check", check_id))
}

/// The position of the schema an operation names; `not_found` when there is none.
pub fn require_schema(document: &Diagram, schema_id: Option<&Value>) -> Result<usize, CoreFailure> {
    id_text(schema_id)
        .and_then(|schema_id| {
            document
                .schema
                .schemas
                .iter()
                .position(|namespace| namespace.id == schema_id)
        })
        .ok_or_else(|| not_found("Schema", schema_id))
}

/// The position of the enum an operation names; `not_found` when there is none.
pub fn require_enum(document: &Diagram, enum_id: Option<&Value>) -> Result<usize, CoreFailure> {
    id_text(enum_id)
        .and_then(|enum_id| {
            document
                .schema
                .enums
                .iter()
                .position(|named_enum| named_enum.id == enum_id)
        })
        .ok_or_else(|| not_found("Enum", enum_id))
}

/// The position of the relationship an operation names; `not_found` when there is none
/// (`requireRelationship`).
pub fn require_relationship(
    document: &Diagram,
    relationship_id: Option<&Value>,
) -> Result<usize, CoreFailure> {
    id_text(relationship_id)
        .and_then(|relationship_id| {
            document
                .schema
                .relationships
                .iter()
                .position(|relationship| relationship.id == relationship_id)
        })
        .ok_or_else(|| not_found("Relationship", relationship_id))
}

/// The position of the group an operation names; `not_found` when there is none
/// (`requireGroup` in `group-operations.ts`).
pub fn require_group(document: &Diagram, group_id: Option<&Value>) -> Result<usize, CoreFailure> {
    id_text(group_id)
        .and_then(|group_id| {
            document
                .schema
                .groups
                .iter()
                .position(|group| group.id == group_id)
        })
        .ok_or_else(|| not_found("Group", group_id))
}

/// The position of the note an operation names; `not_found` when there is none.
pub fn require_note(document: &Diagram, note_id: Option<&Value>) -> Result<usize, CoreFailure> {
    id_text(note_id)
        .and_then(|note_id| {
            document
                .schema
                .notes
                .iter()
                .position(|note| note.id == note_id)
        })
        .ok_or_else(|| not_found("Note", note_id))
}
