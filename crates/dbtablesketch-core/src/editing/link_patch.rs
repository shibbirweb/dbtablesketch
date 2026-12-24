//! `patch.apply` (`09-core-interface.md`, Editing; PG-04.3): the operations of a link, with ids the
//! link chose, as one undo step on a new diagram. The core gives every object a new id and places
//! the tables and notes the link gives no position.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::apply::{
    apply_answer, apply_as_one_step, require_operations, run_operations, with_operation_position,
};
use super::link_ids::LinkIds;
use super::link_layout::move_unplaced;
use crate::core::CoreEnvironment;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::tools::require_snap_step;

const REQUEST: &str = "patch.apply";

/// The operations that carry a whole document with ids of its own, which no link needs.
const REFUSED_OPERATIONS: [&str; 2] = ["document.replace", "objects.paste"];

pub(super) fn patch_apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = state.require_editable_document(REQUEST)?;
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "patch.apply needs a label for the undo history",
        ));
    };
    let snap_step = require_snap_step(payload)?;
    let mut operations = require_operations(payload.get("ops"), REQUEST)?.clone();
    for (position, operation) in operations.iter().enumerate() {
        if let Some(name) = REFUSED_OPERATIONS
            .into_iter()
            .find(|name| operation["op"] == *name)
        {
            let failure = CoreFailure::with_details(
                ErrorCode::InvalidRequest,
                format!("patch.apply does not take {name}"),
                Map::from_iter([("op".to_string(), json!(name))]),
            );
            return Err(with_operation_position(failure, position));
        }
    }
    if has_objects(document) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "patch.apply needs a diagram without objects",
        ));
    }

    // Tried on a copy first: what has no position is laid out as the last operation leaves it.
    let mut trial = document.clone();
    let placed_ids = try_operations(&mut trial, &mut operations, environment)?;
    operations.extend(move_unplaced(&trial, &placed_ids, state.view, snap_step));
    let applied = apply_as_one_step(state, environment, label, None, &operations)?;
    Ok(apply_answer(state, applied))
}

fn has_objects(document: &Diagram) -> bool {
    let schema = &document.schema;
    !(schema.schemas.is_empty()
        && schema.enums.is_empty()
        && schema.tables.is_empty()
        && schema.relationships.is_empty()
        && schema.groups.is_empty()
        && schema.notes.is_empty())
}

/// Puts the new ids into the operations and runs them on `trial`, one by one. Returns the new ids
/// of the tables and notes the link gave a position.
fn try_operations(
    trial: &mut Diagram,
    operations: &mut [Value],
    environment: &mut dyn CoreEnvironment,
) -> Result<HashSet<Id>, CoreFailure> {
    let mut link_ids = LinkIds::default();
    let mut placed_ids = HashSet::new();
    for (position, operation) in operations.iter_mut().enumerate() {
        let id_problem = link_ids.rewrite(operation, trial, &mut || environment.new_id());
        let one_operation = std::slice::from_ref(operation);
        run_operations(trial, one_operation, &mut || environment.new_id(), &[])
            .map(|_| ())
            .and_then(|()| id_problem.map_or(Ok(()), Err))
            .map_err(|failure| {
                with_operation_position(link_ids.in_link_words(failure), position)
            })?;
        note_placed(operation, &mut placed_ids);
    }
    Ok(placed_ids)
}

/// Adds the ids of what the operation gives a position. A copy of a table goes beside its source,
/// so without a position of its own it has one when the source does.
fn note_placed(operation: &Value, placed_ids: &mut HashSet<Id>) {
    let has_position = operation.get("position").is_some();
    let is_placed_copy = operation["op"] == "table.duplicate"
        && operation["id"]
            .as_str()
            .is_some_and(|id| placed_ids.contains(id));
    if has_position || is_placed_copy {
        let made_ids = [
            &operation["table"]["id"],
            &operation["note"]["id"],
            &operation["new_id"],
        ];
        placed_ids.extend(
            made_ids
                .into_iter()
                .filter_map(Value::as_str)
                .map(str::to_string),
        );
    }
    if operation["op"] == "layout.move" {
        let moves = operation["moves"].as_array().into_iter().flatten();
        placed_ids.extend(
            moves
                .filter_map(|placed| placed["id"].as_str())
                .map(str::to_string),
        );
    }
}
