//! Sticky note operations (`note-operations.ts` in the TypeScript core; `06-data-model.md`,
//! Sticky note). A new note is yellow, medium text, at its position or 0, 0, with the default
//! size. Notes are not part of the schema, so note operations alone are not a schema change.

use serde_json::{Map, Value};

use super::delete_objects::delete_note;
use super::table_operations::require_position;
use super::{Operation, OperationContext};
use crate::document_lookup::{require_group_reference, require_note, require_unused_ids};
use crate::field_checks::{
    NOTE_FIELD_CHECKS, check_fields, is_non_empty_text, with_field_changes, with_fields,
};
use crate::geometry::DEFAULT_NOTE_SIZE;
use crate::model::{Diagram, FontSize, Note, NoteLayout};
use crate::protocol::{CoreFailure, ErrorCode};

/// A new note's color (`defaultNoteColor`).
pub const DEFAULT_NOTE_COLOR: &str = "yellow";

fn notes(document: &mut Diagram) -> &mut Vec<Note> {
    &mut document.schema.notes
}

/// `note.add { note, position? }`.
pub struct NoteAdd;

impl Operation for NoteAdd {
    fn name(&self) -> &'static str {
        "note.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let Some(given) = operation
            .get("note")
            .and_then(Value::as_object)
            .filter(|given| given.get("id").is_some_and(is_non_empty_text))
        else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "note.add: a new note needs an id",
            ));
        };
        let mut fields = given.clone();
        let id = fields.remove("id").unwrap_or_default();
        check_fields(
            &Value::Object(fields.clone()),
            &NOTE_FIELD_CHECKS,
            "note.add",
        )?;
        let id = id.as_str().unwrap_or_default().to_string();
        require_unused_ids(document, [id.as_str()])?;
        let base = Note {
            id: id.clone(),
            name: None,
            content: String::new(),
            color: DEFAULT_NOTE_COLOR.to_string(),
            font_size: FontSize::M,
            group_id: None,
        };
        let note = with_fields(&base, &fields, "note.add")?;
        require_group_reference(document, note.group_id.as_deref())?;
        let (x, y) = require_position(operation.get("position"), "note.add")?.unwrap_or((0.0, 0.0));
        let group_id = note.group_id.clone();
        let end = document.schema.notes.len();
        context
            .recorder
            .insert_at(context.document, notes, end, note);
        context.recorder.set_entry(
            context.document,
            |document| &mut document.layout.notes,
            id.clone(),
            NoteLayout {
                x,
                y,
                width: DEFAULT_NOTE_SIZE.0,
                height: DEFAULT_NOTE_SIZE.1,
            },
        );
        context.change.touch([id.as_str()]);
        context.change.touch(group_id.as_deref());
        Ok(())
    }
}

/// `note.update { id, set }`: name, text, color, size and group.
pub struct NoteUpdate;

impl Operation for NoteUpdate {
    fn name(&self) -> &'static str {
        "note.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let position = require_note(document, operation.get("id"))?;
        let note = &document.schema.notes[position];
        let previous_group_id = note.group_id.clone();
        let updated = with_field_changes(
            note,
            operation.get("set"),
            &NOTE_FIELD_CHECKS,
            "note.update",
        )?;
        require_group_reference(document, updated.group_id.as_deref())?;
        let touched = [
            Some(updated.id.clone()),
            previous_group_id,
            updated.group_id.clone(),
        ];
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.notes[position],
            updated,
        );
        context
            .change
            .touch(touched.iter().flatten().map(String::as_str));
        Ok(())
    }
}

/// `note.delete { id }`: the note and its layout entry.
pub struct NoteDelete;

impl Operation for NoteDelete {
    fn name(&self) -> &'static str {
        "note.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_note(context, operation.get("id"))
    }
}
