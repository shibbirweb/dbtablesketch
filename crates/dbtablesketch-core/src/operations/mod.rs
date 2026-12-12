//! The operation registry (`09-core-interface.md`, Operations; `operations/index.ts` in the
//! TypeScript core): one type per supported operation, listed once in `OPERATIONS`, which both
//! `apply` and the capabilities in `hello` read. A new operation is a new type in its group's
//! file and one line in the list, never a branch in a growing `match` (AGENTS.md, Architecture).

mod column_operations;
mod delete_objects;
mod diagram_operations;
mod group_operations;
mod index_operations;
mod note_operations;
mod operation_context;
mod primary_key;
mod relationship_operations;
mod schema_operations;
mod table_operations;

use serde_json::{Map, Value};

use crate::protocol::CoreFailure;

pub use operation_context::{ChangeTracker, OperationContext};

/// One operation of `apply`'s `ops`.
pub trait Operation: Sync {
    /// The operation's name in `op`, such as `table.add`.
    fn name(&self) -> &'static str;

    /// Reads the operation's fields (with the TypeScript core's messages for invalid ones) and
    /// applies it to the document through the context's recorder.
    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure>;
}

/// Every operation this core supports, by area in the order of `operationTypes`.
pub static OPERATIONS: &[&dyn Operation] = &[
    &diagram_operations::DiagramUpdate,
    &diagram_operations::SettingsUpdate,
    &diagram_operations::DialectChange,
    &schema_operations::SchemaAdd,
    &schema_operations::SchemaUpdate,
    &schema_operations::SchemaDelete,
    &schema_operations::EnumAdd,
    &schema_operations::EnumUpdate,
    &schema_operations::EnumDelete,
    &table_operations::TableAdd,
    &table_operations::TableUpdate,
    &table_operations::TableDelete,
    &table_operations::TableDuplicate,
    &column_operations::ColumnAdd,
    &column_operations::ColumnUpdate,
    &column_operations::ColumnDelete,
    &column_operations::ColumnMove,
    &index_operations::IndexAdd,
    &index_operations::IndexUpdate,
    &index_operations::IndexDelete,
    &index_operations::IndexMove,
    &index_operations::CheckAdd,
    &index_operations::CheckUpdate,
    &index_operations::CheckDelete,
    &relationship_operations::RelationshipAdd,
    &relationship_operations::RelationshipUpdate,
    &relationship_operations::RelationshipSwap,
    &relationship_operations::RelationshipDelete,
    &group_operations::GroupAdd,
    &group_operations::GroupUpdate,
    &group_operations::GroupDelete,
    &group_operations::GroupSetMembers,
    &group_operations::GroupMove,
    &note_operations::NoteAdd,
    &note_operations::NoteUpdate,
    &note_operations::NoteDelete,
];

/// The registered operation with this name, if this core supports it.
pub fn find_operation(name: &str) -> Option<&'static dyn Operation> {
    OPERATIONS
        .iter()
        .copied()
        .find(|operation| operation.name() == name)
}

/// Every operation name of the protocol (`operationTypes` in `packages/core-protocol`); a name
/// outside it is an unknown operation, a name in it without a registered type is unsupported.
pub const OPERATION_TYPES: [&str; 48] = [
    "diagram.update",
    "settings.update",
    "dialect.change",
    "schema.add",
    "schema.update",
    "schema.delete",
    "enum.add",
    "enum.update",
    "enum.delete",
    "table.add",
    "table.update",
    "table.delete",
    "table.duplicate",
    "column.add",
    "column.update",
    "column.delete",
    "column.move",
    "index.add",
    "index.update",
    "index.delete",
    "index.move",
    "check.add",
    "check.update",
    "check.delete",
    "relationship.add",
    "relationship.update",
    "relationship.swap",
    "relationship.delete",
    "group.add",
    "group.update",
    "group.delete",
    "group.set_members",
    "group.move",
    "note.add",
    "note.update",
    "note.delete",
    "records.set",
    "records.update_cells",
    "layout.move",
    "layout.resize",
    "layout.collapse",
    "layout.bend",
    "layout.route",
    "layout.flow",
    "layout.lock",
    "objects.delete",
    "objects.recolor",
    "objects.paste",
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_registered_operation_is_a_protocol_operation_and_listed_once() {
        for (position, operation) in OPERATIONS.iter().enumerate() {
            assert!(
                OPERATION_TYPES.contains(&operation.name()),
                "{} is not a protocol operation",
                operation.name()
            );
            assert!(
                OPERATIONS[..position]
                    .iter()
                    .all(|earlier| earlier.name() != operation.name()),
                "{} is registered twice",
                operation.name()
            );
        }
    }
}
