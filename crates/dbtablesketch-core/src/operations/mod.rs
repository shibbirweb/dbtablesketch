//! The operation registry (`09-core-interface.md`, Operations; `operations/index.ts` in the
//! TypeScript core): one type per supported operation, listed once in `OPERATIONS`, which both
//! `apply` and the capabilities in `hello` read. A new operation is a new type in its group's
//! file and one line in the list, never a branch in a growing `match` (AGENTS.md, Architecture).

mod bulk_operations;
pub(crate) mod check_expressions;
#[cfg(test)]
mod check_expressions_tests;
mod column_operations;
mod delete_objects;
mod diagram_operations;
mod document_operations;
mod enum_casts;
#[cfg(test)]
mod enum_casts_tests;
mod group_operations;
mod index_operations;
mod layout_operations;
mod note_operations;
mod operation_context;
mod operation_types;
mod paste_operations;
mod primary_key;
mod records_operations;
mod relationship_operations;
mod schema_operations;
mod table_operations;

use serde_json::{Map, Value};

use crate::protocol::CoreFailure;

pub(crate) use enum_casts::{DefaultWithoutEnum, EnumTypeName, default_without_enum};
pub use note_operations::DEFAULT_NOTE_COLOR;
pub use operation_context::{ChangeTracker, OperationContext};
pub use operation_types::*;
pub use table_operations::{TakenNames, require_position};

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
    &document_operations::DocumentReplace,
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
    &records_operations::RecordsSet,
    &records_operations::RecordsUpdateCells,
    &layout_operations::LayoutMove,
    &layout_operations::LayoutResize,
    &layout_operations::LayoutCollapse,
    &layout_operations::LayoutBend,
    &layout_operations::LayoutRoute,
    &layout_operations::LayoutFlow,
    &layout_operations::LayoutLock,
    &bulk_operations::ObjectsDelete,
    &bulk_operations::ObjectsRecolor,
    &paste_operations::ObjectsPaste,
];

/// The operation with this name in `registry` (`OPERATIONS` for this core), if it has one.
pub fn find_operation_in<'registry>(
    registry: &[&'registry dyn Operation],
    name: &str,
) -> Option<&'registry dyn Operation> {
    registry
        .iter()
        .copied()
        .find(|operation| operation.name() == name)
}

/// Every operation name of the protocol (`operationTypes` in `packages/core-protocol`); a name
/// outside it is an unknown operation, a name in it without a registered type is unsupported.
pub const OPERATION_TYPES: [&str; 49] = [
    "diagram.update",
    "settings.update",
    "dialect.change",
    "document.replace",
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

    /// The protocol's `operationTypes`, read from its TypeScript source.
    fn protocol_operation_types() -> Vec<&'static str> {
        let source = include_str!("../../../../packages/core-protocol/src/operations.ts");
        let list_start = source
            .find("export const operationTypes = [")
            .expect("operations.ts has operationTypes");
        let list = &source[list_start..];
        let list = &list[list.find('[').expect("a list") + 1..list.find(']').expect("its end")];
        list.split(',')
            .map(|entry| entry.trim().trim_matches('"'))
            .filter(|entry| !entry.is_empty())
            .collect()
    }

    #[test]
    fn the_operation_names_match_the_protocol_list_in_order() {
        assert_eq!(OPERATION_TYPES.to_vec(), protocol_operation_types());
    }

    #[test]
    fn every_protocol_operation_has_a_registered_type_and_is_in_hello() {
        let capabilities = crate::protocol::core_capabilities();
        for name in protocol_operation_types() {
            assert!(
                find_operation_in(OPERATIONS, name).is_some(),
                "{name} has no registered type"
            );
            assert!(
                capabilities.contains(&format!("op:{name}")),
                "hello does not list op:{name}"
            );
        }
        assert_eq!(OPERATIONS.len(), OPERATION_TYPES.len());
    }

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
