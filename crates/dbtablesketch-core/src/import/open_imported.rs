//! `open` of a format other than our own (`openImported` and `detectOpenFormat` in
//! `session-requests.ts`): the input is parsed as an import job, with `progress` and `cancel`
//! like `import.parse`, and then becomes a new diagram in the parsed dialect with the import
//! pasted near the top left. The import log comes back as the `open` result's warnings.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::import_placement::laid_out;
use super::links_to_diagram::links_to_diagram;
use super::parse_import::sort_warnings;
use super::{
    FIRST_IMPORT_POSITION, ParsedImport, check_import_size, detect_importer, prepared_paste,
    start_import_parse, text_of,
};
use crate::core::CoreEnvironment;
use crate::editing::run_operations_with_paste;
use crate::protocol::CoreFailure;
use crate::session::{CoreState, OpenDocument, new_session_diagram};

/// The formats `open` reads through the importer registry, beside our own.
pub const IMPORTED_OPEN_FORMATS: [&str; 3] = ["sql", "rails", "dbml"];

/// The name of a diagram opened from another format when the request gives none.
const IMPORTED_DIAGRAM_NAME: &str = "Imported diagram";

/// The format of an `open` without one: our own files (and anything that looks like JSON) open as
/// diagrams; other text is detected by the importers, and text none of them recognizes is read
/// as our format too (and fails as not JSON).
pub fn detect_open_format(bytes: &[u8]) -> &'static str {
    let text = text_of(bytes);
    if text.trim_start().starts_with('{') {
        return "dbtablesketch";
    }
    detect_importer(&text).map_or("dbtablesketch", |importer| importer.format())
}

/// Starts `open` of an imported format: checks the size, then parses the bytes as a job with no
/// diagram dialect. Returns `Ok(Value::Null)`, since the job answers the request once the new
/// diagram is open.
pub fn start_open_imported(
    state: &mut CoreState,
    bytes: Vec<u8>,
    format: &str,
    name: Option<&str>,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    check_import_size(&bytes)?;
    let name = name.unwrap_or(IMPORTED_DIAGRAM_NAME).to_string();
    let parse_payload = Map::from_iter([("format".to_string(), json!(format))]);
    start_import_parse(
        state,
        &parse_payload,
        bytes,
        None,
        Box::new(move |parsed, state, environment| {
            open_parsed_import(parsed, name, state, environment)
        }),
        environment,
    )?;
    Ok(Value::Null)
}

/// Makes the new diagram from the parsed input, opens it and answers `open`.
fn open_parsed_import(
    mut parsed: ParsedImport,
    name: String,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let mut diagram = new_session_diagram(state, environment, name, parsed.dialect, &Map::new())?;
    // The new diagram has no other tables, so every foreign key to one is a warning (IM-13.2).
    let outside = links_to_diagram(&diagram, &parsed, &HashSet::new());
    parsed.warnings.extend(outside.warnings);
    sort_warnings(&mut parsed.warnings);
    // No history replays this paste, so it needs no clipboard text: the parsed objects go in
    // as they are, typed.
    let layout = laid_out(&parsed, state.view, None);
    let (x, y) = FIRST_IMPORT_POSITION;
    run_operations_with_paste(
        &mut diagram,
        &[json!({ "op": "objects.paste", "position": { "x": x, "y": y } })],
        &mut || environment.new_id(),
        &prepared_paste(&parsed, &layout)?,
    )?;
    diagram.dbml_text = parsed.dbml_text.take();
    let document_id = diagram.id.clone();
    state.replace_document(Some(OpenDocument {
        diagram,
        is_read_only: false,
    }));
    Ok(json!({
        "document_id": document_id,
        "warnings": open_warnings(&parsed),
        "read_only": false,
    }))
}

/// The import log as `open` warnings: the warnings as `Line <n>: <message>`, then the skipped
/// statements as `Line <n>: skipped <statement>`, without the `Line` prefix when no line applies.
fn open_warnings(parsed: &ParsedImport) -> Vec<String> {
    let line_text = |line: Option<u64>| line.map_or(String::new(), |line| format!("Line {line}: "));
    let warnings = parsed
        .warnings
        .iter()
        .map(|warning| format!("{}{}", line_text(warning.line), warning.message));
    let skipped = parsed
        .skipped
        .iter()
        .map(|skipped| format!("{}skipped {}", line_text(skipped.line), skipped.statement));
    warnings.chain(skipped).collect()
}
