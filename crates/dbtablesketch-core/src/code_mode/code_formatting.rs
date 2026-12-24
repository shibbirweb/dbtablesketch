//! `dbml.format` (CM-08): the changes that lay the DBML text out as the writer does. It changes
//! neither the text nor the diagram: the editor makes the changes itself, as one step of its own,
//! and sends them as any other edit.
//!
//! The parser is in `dbml.wasm`, so a core without it hands the text out as a reading
//! (`Core::take_code_reading`). It is a job, so it can be cancelled and ends with its diagram.

use serde_json::{Map, Value, json};

use super::code_requests::{current_text, require_text_revision, write_text_if_needed};
use super::{CodeReadingAnswer, CodeReadingRequest, OutsideCodeReading};
use crate::core::CoreEnvironment;
#[cfg(not(feature = "dbml-import"))]
use crate::jobs::OutsideStep;
use crate::jobs::{JobStep, JobWork, WorkSlice};
use crate::protocol::request_types::DbmlFormatPayload;
use crate::protocol::{CoreFailure, ErrorCode, TextChange};
use crate::session::CoreState;

/// The label of the job's `progress` events and of its `cancelled` message.
const FORMAT_JOB_LABEL: &str = "Format code";

/// Why a text with a mistake is not laid out (CM-08.2).
const HAS_ERRORS_MESSAGE: &str = "Fix the errors to format the code.";

pub(super) fn dbml_format_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("dbml.format")?;
    let payload: DbmlFormatPayload = serde_json::from_value(Value::Object(payload.clone()))
        .map_err(|error| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("dbml.format cannot be read: {error}"),
            )
        })?;
    write_text_if_needed(state);
    require_text_revision(state, payload.editor_revision)?;
    let text = current_text(state).to_owned();
    let reading_id = state.code.next_reading_id();
    let dialect = state.require_document()?.diagram.dialect;
    let work = CodeFormatJob {
        text_revision: payload.editor_revision,
        reading: Some(OutsideCodeReading {
            request: CodeReadingRequest::to_format(reading_id, dialect),
            text,
            schema_json: None,
        }),
        #[cfg(not(feature = "dbml-import"))]
        reading_id,
        #[cfg(not(feature = "dbml-import"))]
        delivered: None,
        changes: Vec::new(),
    };
    state.start_job(FORMAT_JOB_LABEL, Box::new(work), environment);
    Ok(Value::Null)
}

#[derive(Debug)]
struct CodeFormatJob {
    text_revision: u64,
    /// Taken once, by the formatter or the host.
    reading: Option<OutsideCodeReading>,
    #[cfg(not(feature = "dbml-import"))]
    reading_id: u64,
    #[cfg(not(feature = "dbml-import"))]
    delivered: Option<OutsideStep>,
    changes: Vec<TextChange>,
}

impl CodeFormatJob {
    #[cfg(feature = "dbml-import")]
    fn answer(&mut self) -> Result<CodeReadingAnswer, CoreFailure> {
        let reading = self.reading.take().ok_or_else(not_formatted)?;
        Ok(super::code_reader::format_code(
            &reading.text,
            reading.request.dialect,
        ))
    }

    #[cfg(not(feature = "dbml-import"))]
    fn answer(&mut self) -> Result<CodeReadingAnswer, CoreFailure> {
        match self.delivered.take() {
            Some(OutsideStep::FinishedText(answer_text)) => {
                serde_json::from_str(&answer_text).map_err(|_| not_formatted())
            }
            Some(OutsideStep::Failed(failure)) => Err(failure),
            _ => Err(not_formatted()),
        }
    }
}

impl JobWork for CodeFormatJob {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        match self.answer()? {
            CodeReadingAnswer::Formatted(changes) => {
                self.changes = changes;
                Ok(JobStep::Done)
            }
            CodeReadingAnswer::HasErrors => {
                Err(CoreFailure::new(ErrorCode::ParseError, HAS_ERRORS_MESSAGE))
            }
            _ => Err(not_formatted()),
        }
    }

    #[cfg(not(feature = "dbml-import"))]
    fn take_outside_code_reading(&mut self) -> Option<OutsideCodeReading> {
        self.reading.take()
    }

    #[cfg(not(feature = "dbml-import"))]
    fn awaited_code_reading(&self) -> Option<u64> {
        self.delivered.is_none().then_some(self.reading_id)
    }

    #[cfg(not(feature = "dbml-import"))]
    fn is_waiting_outside(&self) -> bool {
        self.delivered.is_none()
    }

    #[cfg(not(feature = "dbml-import"))]
    fn receive_outside_step(&mut self, step: OutsideStep) -> bool {
        self.delivered = Some(step);
        true
    }

    fn finish(
        &mut self,
        _state: &mut CoreState,
        _environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        Ok(json!({
            "changes": std::mem::take(&mut self.changes),
            "text_revision": self.text_revision,
        }))
    }
}

fn not_formatted() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::Internal,
        "The formatting ended before the code was formatted",
    )
}
