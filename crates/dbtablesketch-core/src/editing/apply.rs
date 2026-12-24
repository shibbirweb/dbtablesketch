//! Editing and history requests: `apply`, `undo` and `redo` (`09-core-interface.md`, Editing and
//! History; `editing-requests.ts` and `run-operations.ts` in the TypeScript core). A batch runs
//! all or nothing: when one operation fails, everything the batch changed so far is rolled back.

use serde_json::{Map, Value, json};

use super::change_recorder::{ChangeRecorder, UndoStep, undo_all};
use super::history::HistoryEntry;
use super::link_patch::patch_apply_request;
use crate::clipboard::ClipboardPayload;
use crate::code_mode::{ChangeSource, StepDirection};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::dialect_conversion::DialectChangeReport;
use crate::model::{Diagram, Id};
use crate::operations::{
    ChangeTracker, OPERATION_TYPES, OPERATIONS, Operation, OperationContext, find_operation_in,
};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The editing requests by name, for the core's request registry.
pub const EDITING_REQUESTS: [(&str, RequestHandler); 4] = [
    ("apply", apply_request),
    ("patch.apply", patch_apply_request),
    ("undo", undo_request),
    ("redo", redo_request),
];

/// What a batch did: how to take it back, what it touched and the ids it made.
#[derive(Debug)]
pub struct BatchResult {
    /// How to take the batch back, oldest first.
    pub undo_steps: Vec<UndoStep>,
    /// The touched ids and whether the schema changed.
    pub change: ChangeTracker,
    /// Ids the core made while running the batch, in order.
    pub created_ids: Vec<Id>,
}

/// Runs the batch on the document. `make_id` makes ids for objects the core creates;
/// `replay_ids` (from a redo) hands back the ids the first run made, in order, before `make_id`
/// is asked for more. A failure rolls the batch back and carries `details.op_index`.
pub fn run_operations(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    replay_ids: &[Id],
) -> Result<BatchResult, CoreFailure> {
    run_operations_with(OPERATIONS, document, operations, make_id, replay_ids, None)
}

/// `run_operations` whose `objects.paste` uses `prepared_paste` (see
/// `OperationContext::prepared_paste`), for a batch no history replays.
pub fn run_operations_with_paste(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    prepared_paste: &ClipboardPayload,
) -> Result<BatchResult, CoreFailure> {
    run_operations_with(
        OPERATIONS,
        document,
        operations,
        make_id,
        &[],
        Some(prepared_paste),
    )
}

/// `run_operations` with the operation types of `registry`, so a test can reach an operation
/// of the protocol that has no registered type (every one has one in `OPERATIONS`).
pub(super) fn run_operations_with(
    registry: &[&dyn Operation],
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    replay_ids: &[Id],
    prepared_paste: Option<&ClipboardPayload>,
) -> Result<BatchResult, CoreFailure> {
    let mut recorder = ChangeRecorder::new();
    let mut change = ChangeTracker::new();
    let mut created_ids: Vec<Id> = Vec::new();
    let mut new_id = || {
        let id = replay_ids
            .get(created_ids.len())
            .cloned()
            .unwrap_or_else(&mut *make_id);
        created_ids.push(id.clone());
        id
    };
    let mut outcome = Ok(());
    for (position, operation) in operations.iter().enumerate() {
        let mut context = OperationContext {
            document: &mut *document,
            recorder: &mut recorder,
            change: &mut change,
            new_id: &mut new_id,
            prepared_paste,
        };
        if let Err(failure) = run_operation(registry, operation, &mut context) {
            outcome = Err(with_operation_position(failure, position));
            break;
        }
    }
    if let Err(failure) = outcome {
        recorder.roll_back(document);
        return Err(failure);
    }
    Ok(BatchResult {
        undo_steps: recorder.into_steps(),
        change,
        created_ids,
    })
}

/// Runs one operation through its registered type; an operation without one is `unsupported`.
fn run_operation(
    registry: &[&dyn Operation],
    operation: &Value,
    context: &mut OperationContext<'_>,
) -> Result<(), CoreFailure> {
    let no_fields = Map::new();
    let fields = operation.as_object().unwrap_or(&no_fields);
    let name = fields.get("op").and_then(Value::as_str).unwrap_or_default();
    let Some(handler) = find_operation_in(registry, name) else {
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!("This core does not support the {name} operation yet"),
            Map::from_iter([("op".to_string(), json!(name))]),
        ));
    };
    handler.apply(fields, context)
}

/// The failure with `op_index` added to its details.
pub(super) fn with_operation_position(mut failure: CoreFailure, position: usize) -> CoreFailure {
    failure
        .details
        .get_or_insert_with(Map::new)
        .insert("op_index".to_string(), json!(position));
    failure
}

/// Checks the `ops` of `request_type`: a list of at least one operation, each with a known name.
pub(super) fn require_operations<'payload>(
    value: Option<&'payload Value>,
    request_type: &str,
) -> Result<&'payload Vec<Value>, CoreFailure> {
    let Some(operations) = value
        .and_then(Value::as_array)
        .filter(|ops| !ops.is_empty())
    else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("{request_type} needs a list of at least one operation in ops"),
        ));
    };
    for (position, operation) in operations.iter().enumerate() {
        let Some(name) = operation.get("op").and_then(Value::as_str) else {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidRequest,
                format!("Operation {position} has no op name"),
                Map::from_iter([("op_index".to_string(), json!(position))]),
            ));
        };
        if !OPERATION_TYPES.contains(&name) {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("Unknown operation {name}"),
                Map::from_iter([
                    ("op".to_string(), json!(name)),
                    ("op_index".to_string(), json!(position)),
                ]),
            ));
        }
    }
    Ok(operations)
}

/// The step `apply_as_one_step` added: whether the issues changed, what a `dialect.change` in it
/// did and the ids it made.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppliedStep {
    /// Ids the core made for new objects, in order (the `import.apply` result's `created_ids`).
    pub created_ids: Vec<Id>,
    /// `issues_changed` of the `apply` result.
    pub issues_changed: bool,
    /// `dialect_change` of the `apply` result, left out when the batch changed no dialect.
    pub dialect_change: Option<DialectChangeReport>,
}

/// Runs the operations as one undo step and announces the change. `apply`, `import.apply` and,
/// later, the other requests that edit through operations (`layout.auto`) share it.
pub fn apply_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    label: &str,
    merge_key: Option<String>,
    operations: &[Value],
) -> Result<AppliedStep, CoreFailure> {
    let batch = Batch {
        label,
        merge_key,
        operations,
        prepared_paste: None,
        dbml_text: None,
    };
    apply_batch_as_one_step(state, environment, batch)
}

/// `apply_as_one_step` for an import, whose `objects.paste` uses `prepared_paste` (see
/// `OperationContext::prepared_paste`); the history keeps `operations` for redo. `dbml_text` is the
/// imported text when an empty diagram takes it as its code.
pub fn apply_import_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
    prepared_paste: &ClipboardPayload,
    dbml_text: Option<String>,
) -> Result<AppliedStep, CoreFailure> {
    let batch = Batch {
        label: "Import",
        merge_key: None,
        operations,
        prepared_paste: Some(prepared_paste),
        dbml_text,
    };
    apply_batch_as_one_step(state, environment, batch)
}

/// Operations that become one undo step.
struct Batch<'request> {
    label: &'request str,
    merge_key: Option<String>,
    operations: &'request [Value],
    prepared_paste: Option<&'request ClipboardPayload>,
    dbml_text: Option<String>,
}

/// Changes the document without its DBML text, which code mode alone changes. Gives the text that a
/// document brought along when it took the place of this one.
fn apart_from_text<Outcome>(
    document: &mut Diagram,
    change: impl FnOnce(&mut Diagram) -> Outcome,
) -> (Outcome, Option<String>) {
    let text = document.dbml_text.take();
    let outcome = change(document);
    (outcome, std::mem::replace(&mut document.dbml_text, text))
}

/// Refuses to choose the other place for relationships while the code has errors: nobody can say then
/// what stands where in it (CM-13.4). Every other setting can change.
fn refuse_unwritable_choice(state: &CoreState, operations: &[Value]) -> Result<(), CoreFailure> {
    if !state.code.has_errors() {
        return Ok(());
    }
    let settings = &state.require_document()?.diagram.settings;
    let known = json!(settings.code_relationships);
    let is_other_choice = |operation: &Value| {
        let choice = operation["set"].get("code_relationships");
        operation["op"] == "settings.update" && choice.is_some_and(|choice| *choice != known)
    };
    if operations.iter().any(is_other_choice) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            "Fix the errors in the code to change where relationships are written.",
        ));
    }
    Ok(())
}

fn apply_batch_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    batch: Batch<'_>,
) -> Result<AppliedStep, CoreFailure> {
    let Batch {
        label,
        merge_key,
        operations,
        prepared_paste,
        dbml_text,
    } = batch;
    refuse_unwritable_choice(state, operations)?;
    state.prepare_text_for_change();
    let document = state.require_editable_document_mut("apply")?;
    let (batch, new_text) = apart_from_text(document, |document| {
        run_operations_with(
            OPERATIONS,
            document,
            operations,
            &mut || environment.new_id(),
            &[],
            prepared_paste,
        )
    });
    let batch = batch?;
    let touched = batch.change.touched().to_vec();
    let schema_changed = batch.change.is_schema_changed();
    let dialect_change = batch.change.dialect_change().cloned();
    let created_ids = batch.created_ids.clone();
    state.history.record(HistoryEntry {
        label: label.to_string(),
        merge_key,
        operations: operations.to_vec(),
        undo_steps: batch.undo_steps,
        created_ids: batch.created_ids,
        touched: touched.clone(),
        schema_changed,
        code_change: None,
        texts: Vec::new(),
    });
    let source = match dbml_text {
        Some(text) => ChangeSource::ImportedText(text),
        None => ChangeSource::NewStep(new_text),
    };
    let issues_changed = state.commit_change(&touched, schema_changed, source, environment);
    Ok(AppliedStep {
        created_ids,
        issues_changed,
        dialect_change,
    })
}

fn apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("apply")?;
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "apply needs a label for the undo history",
        ));
    };
    let merge_key = match payload.get("merge_key") {
        Some(Value::Null) => None,
        Some(Value::String(merge_key)) => Some(merge_key.clone()),
        _ => {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "merge_key must be a string or null",
            ));
        }
    };
    let operations = require_operations(payload.get("ops"), "apply")?;
    let applied = apply_as_one_step(state, environment, label, merge_key, operations)?;
    Ok(apply_answer(state, applied))
}

/// The answer to `apply` and `patch.apply`.
pub(super) fn apply_answer(state: &CoreState, applied: AppliedStep) -> Value {
    let mut result = json!({
        "revision": state.revision,
        "issues_changed": applied.issues_changed,
    });
    if let Some(report) = applied.dialect_change {
        result["dialect_change"] = json!(report);
    }
    result
}

fn undo_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("undo")?;
    let Some(mut entry) = state.history.take_next_undo() else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "Nothing to undo",
        ));
    };
    state.prepare_text_for_change();
    let touched = entry.touched.clone();
    let schema_changed = entry.schema_changed;
    let source = ChangeSource::History(entry.texts.clone(), StepDirection::Undo);
    let document = state.require_editable_document_mut("undo")?;
    if let Some(change) = entry.code_change.take() {
        entry.code_change = Some(change.apply(document));
        state.history.undone(entry);
        state.commit_code_turn(&touched, schema_changed, source, environment);
    } else {
        let undo_steps = std::mem::take(&mut entry.undo_steps);
        apart_from_text(document, |document| undo_all(undo_steps, document));
        state.history.undone(entry);
        state.commit_change(&touched, schema_changed, source, environment);
    }
    Ok(json!({ "revision": state.revision }))
}

fn redo_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("redo")?;
    state.prepare_text_for_change();
    if let Some(mut entry) = state.history.take_next_code_redo() {
        let touched = entry.touched.clone();
        let schema_changed = entry.schema_changed;
        let source = ChangeSource::History(entry.texts.clone(), StepDirection::Redo);
        let document = state.require_editable_document_mut("redo")?;
        entry.code_change = entry.code_change.map(|change| change.apply(document));
        state.history.redone_code_change(entry);
        state.commit_code_turn(&touched, schema_changed, source, environment);
        return Ok(json!({ "revision": state.revision }));
    }
    let Some(entry) = state.history.next_redo() else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "Nothing to redo",
        ));
    };
    let operations = entry.operations.clone();
    let created_ids = entry.created_ids.clone();
    let touched = entry.touched.clone();
    let schema_changed = entry.schema_changed;
    let source = ChangeSource::History(entry.texts.clone(), StepDirection::Redo);
    let document = state.require_editable_document_mut("redo")?;
    let (batch, _) = apart_from_text(document, |document| {
        run_operations(
            document,
            &operations,
            &mut || environment.new_id(),
            &created_ids,
        )
    });
    let batch = batch?;
    state.history.redone(batch.undo_steps);
    state.commit_change(&touched, schema_changed, source, environment);
    Ok(json!({ "revision": state.revision }))
}
