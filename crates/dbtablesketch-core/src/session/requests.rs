//! Session requests: `new`, `open`, `close`, `serialize`, `stats`, `diagram.summary` and `cancel`
//! (`09-core-interface.md`, Session requests), ported from `requests/session-requests.ts` with
//! the same checks, error codes and messages. Files are read and written by `file_format`, so the
//! core and the file format agree; `open` of SQL makes a new diagram through the importer
//! registry (`import::start_open_imported`).

use serde_json::{Map, Value, json};

use super::{CoreState, OpenDocument};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::defaults::{NewDiagram, new_diagram};
use crate::field_checks::{SETTINGS_FIELD_CHECKS, check_fields};
use crate::file_format::{FileProblemCode, read_document, write_document};
#[cfg(feature = "import")]
use crate::import::detect_open_format;
use crate::model::{Diagram, Dialect};
#[cfg(feature = "import")]
use crate::protocol::open_formats;
use crate::protocol::{Bytes, CoreFailure, ErrorCode, javascript_text};

/// The session requests by name, for the core's request registry.
pub const SESSION_REQUESTS: [(&str, RequestHandler); 7] = [
    ("new", new_request),
    ("open", open_request),
    ("close", close_request),
    ("serialize", serialize_request),
    ("stats", stats_request),
    ("diagram.summary", diagram_summary_request),
    ("cancel", cancel_request),
];

/// Without importers every input is read as our own format (and text that is not JSON fails as
/// not JSON).
#[cfg(not(feature = "import"))]
fn detect_open_format(_bytes: &[u8]) -> &'static str {
    "dbtablesketch"
}

/// The error code for each reason a file could not be read (`fileProblemErrors`).
fn file_problem_error(code: FileProblemCode) -> ErrorCode {
    match code {
        FileProblemCode::NotJson
        | FileProblemCode::InvalidVersion
        | FileProblemCode::InvalidDocument => ErrorCode::ParseError,
        FileProblemCode::NotADiagram
        | FileProblemCode::MissingUpgrade
        | FileProblemCode::UnreadableNewerVersion => ErrorCode::Unsupported,
    }
}

/// A new empty diagram for `new` and for `open` of an imported format: a UUID v7 id from the
/// environment's clock, created now, stamped with the core's app version.
pub(crate) fn new_session_diagram(
    state: &CoreState,
    environment: &mut dyn CoreEnvironment,
    name: String,
    dialect: Dialect,
    settings: &Map<String, Value>,
) -> Result<Diagram, CoreFailure> {
    new_diagram(NewDiagram {
        id: environment.new_id(),
        name,
        dialect,
        settings,
        now: environment.now_text(),
        app_version: state.app_version.clone(),
    })
    .map_err(|reason| CoreFailure::new(ErrorCode::Internal, reason))
}

fn new_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let Some(name) = payload.get("name").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "new needs a diagram name",
        ));
    };
    let dialect_value = payload.get("dialect");
    let Some(dialect) = dialect_value
        .filter(|value| value.is_string())
        .and_then(|value| serde_json::from_value::<Dialect>(value.clone()).ok())
    else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("Unknown dialect {}", javascript_text(dialect_value)),
        ));
    };
    let no_settings = Map::new();
    let settings = match payload.get("settings") {
        None => &no_settings,
        Some(settings) => check_fields(settings, &SETTINGS_FIELD_CHECKS, "new")?,
    };
    let diagram = new_session_diagram(state, environment, name.to_string(), dialect, settings)?;
    let document_id = diagram.id.clone();
    state.replace_document(Some(OpenDocument {
        diagram,
        is_read_only: false,
    }));
    Ok(json!({ "document_id": document_id }))
}

fn open_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    // Only an imported format's job needs the environment.
    #[cfg_attr(not(feature = "import"), allow(unused_variables))]
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let Some(Bytes(bytes)) = payload.get("bytes").and_then(Bytes::from_json) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "open needs the file's bytes as an ArrayBuffer",
        ));
    };
    if payload.get("name").is_some_and(|name| !name.is_string()) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "open: name must be text",
        ));
    }
    let format = payload
        .get("format")
        .cloned()
        .unwrap_or_else(|| json!(detect_open_format(&bytes)));
    if format.as_str() != Some("dbtablesketch") {
        #[cfg(feature = "import")]
        if let Some(open_format) = format.as_str().filter(|name| open_formats().contains(name)) {
            let name = payload.get("name").and_then(Value::as_str);
            return crate::import::start_open_imported(
                state,
                bytes,
                open_format,
                name,
                environment,
            );
        }
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!(
                "This core cannot open {} files yet",
                javascript_text(Some(&format))
            ),
            Map::from_iter([("format".to_string(), format)]),
        ));
    }
    let read = read_document(&bytes).map_err(|problem| {
        CoreFailure::with_details(
            file_problem_error(problem.code),
            problem.message,
            Map::from_iter([
                ("problem".to_string(), json!(problem.code)),
                ("problems".to_string(), json!(problem.details)),
            ]),
        )
    })?;
    let result = json!({
        "document_id": read.diagram.id,
        "warnings": read.warnings,
        "read_only": read.is_read_only,
    });
    state.replace_document(Some(OpenDocument {
        diagram: read.diagram,
        is_read_only: read.is_read_only,
    }));
    Ok(result)
}

fn close_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.replace_document(None);
    Ok(json!({}))
}

fn serialize_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let format = payload.get("format");
    if format.and_then(Value::as_str) != Some("dbtablesketch") {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            format!("serialize cannot write {}", javascript_text(format)),
        ));
    }
    let mark_saved = payload.get("mark_saved");
    if mark_saved.is_some_and(|value| !value.is_boolean()) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "mark_saved must be true or false",
        ));
    }
    let text = write_document(state.require_editable_document("serialize")?);
    if mark_saved != Some(&Value::Bool(false)) {
        state.mark_saved();
    }
    Ok(json!({ "bytes": Bytes(text.into_bytes()).into_json() }))
}

fn column_count(diagram: &Diagram) -> usize {
    diagram
        .schema
        .tables
        .iter()
        .map(|table| table.columns.len())
        .sum()
}

fn stats_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let diagram = &state.require_document()?.diagram;
    Ok(json!({
        // Natively there is no WASM memory; the WASM build reports its linear memory (CR-04.11).
        "wasm_memory_bytes": 0,
        "tables": diagram.schema.tables.len(),
        "columns": column_count(diagram),
        "relationships": diagram.schema.relationships.len(),
        "revision": state.revision,
    }))
}

fn diagram_summary_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let open = state.require_document()?;
    let diagram = &open.diagram;
    let schema = &diagram.schema;
    Ok(json!({
        "document_id": diagram.id,
        "name": diagram.name,
        "dialect": diagram.dialect,
        "relationship_style": diagram.settings.relationship_style,
        "read_only": open.is_read_only,
        "tables": schema.tables.len(),
        "columns": column_count(diagram),
        "relationships": schema.relationships.len(),
        "groups": schema.groups.len(),
        "notes": schema.notes.len(),
    }))
}

/// Stops a running job (an import): its request fails with `cancelled`. A finished or unknown
/// job id fails with `not_found`.
fn cancel_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let job_id = payload.get("job_id");
    if let Some(job) = job_id
        .and_then(Value::as_str)
        .and_then(|job_id| state.running_job_mut(job_id))
    {
        job.cancel();
        return Ok(json!({}));
    }
    let mut details = Map::new();
    if let Some(job_id) = job_id {
        details.insert("job_id".to_string(), job_id.clone());
    }
    Err(CoreFailure::with_details(
        ErrorCode::NotFound,
        format!("No running job {}", javascript_text(job_id)),
        details,
    ))
}
