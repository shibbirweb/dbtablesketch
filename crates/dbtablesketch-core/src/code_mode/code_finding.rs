//! `dbml.locate` (CM-07): where a table stands in the DBML text, and which object stands at a place
//! of it. The parser is in `dbml.wasm`, so this is a job as `dbml.format` is. The reader knows
//! nothing of the diagram: it is told the name to look for, or tells the names it found.

use serde_json::{Map, Value};

use super::code_requests::{
    answer_as_json, current_text, require_text_revision, write_text_if_needed,
};
use super::{CodeFinding, CodeReadingAnswer, CodeReadingRequest, FoundCode, OutsideCodeReading};
use crate::core::CoreEnvironment;
use crate::dbml::{WrittenObject, id_of_written, table_name_parts};
#[cfg(not(feature = "dbml-import"))]
use crate::jobs::OutsideStep;
use crate::jobs::{JobStep, JobWork, WorkSlice};
use crate::protocol::request_types::{
    DbmlBlock, DbmlBlockKind, DbmlBlockObject, DbmlLocatePayload, DbmlLocateResult,
};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The label of the job's `progress` events and of its `cancelled` message.
const LOCATE_JOB_LABEL: &str = "Find in the code";

pub(super) fn dbml_locate_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    let payload: DbmlLocatePayload = serde_json::from_value(Value::Object(payload.clone()))
        .map_err(|error| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("dbml.locate cannot be read: {error}"),
            )
        })?;
    write_text_if_needed(state);
    if let DbmlLocatePayload::Position {
        editor_revision, ..
    } = &payload
    {
        require_text_revision(state, *editor_revision)?;
    }
    // Names lead from one to the other only while the text says what the diagram has.
    if state.code.wait_for_text() {
        return Ok(Value::Null);
    }
    let diagram = &state.require_document()?.diagram;
    let dialect = diagram.dialect;
    let finding = match payload {
        DbmlLocatePayload::Position { at, .. } => CodeFinding::At(at),
        DbmlLocatePayload::Table(table_id) => {
            let name_parts = table_name_parts(&diagram.schema, &table_id).ok_or_else(|| {
                CoreFailure::new(
                    ErrorCode::NotFound,
                    format!("The diagram has no table {table_id}"),
                )
            })?;
            CodeFinding::Table(name_parts)
        }
    };
    let text = current_text(state).to_owned();
    let reading_id = state.code.next_reading_id();
    let work = CodeFindingJob {
        text_revision: state.code.text_revision,
        reading: Some(OutsideCodeReading {
            request: CodeReadingRequest::to_find(reading_id, dialect, finding),
            text,
            schema_json: None,
        }),
        #[cfg(not(feature = "dbml-import"))]
        reading_id,
        #[cfg(not(feature = "dbml-import"))]
        delivered: None,
        found: None,
    };
    state.start_job(LOCATE_JOB_LABEL, Box::new(work), environment);
    Ok(Value::Null)
}

#[derive(Debug)]
struct CodeFindingJob {
    text_revision: u64,
    /// Taken once, by the reader or the host.
    reading: Option<OutsideCodeReading>,
    #[cfg(not(feature = "dbml-import"))]
    reading_id: u64,
    #[cfg(not(feature = "dbml-import"))]
    delivered: Option<OutsideStep>,
    found: Option<FoundCode>,
}

impl CodeFindingJob {
    #[cfg(feature = "dbml-import")]
    fn answer(&mut self) -> Result<CodeReadingAnswer, CoreFailure> {
        let reading = self.reading.take().ok_or_else(not_found)?;
        let finding = reading.request.finding.ok_or_else(not_found)?;
        Ok(super::code_reader::find_code(&reading.text, &finding))
    }

    #[cfg(not(feature = "dbml-import"))]
    fn answer(&mut self) -> Result<CodeReadingAnswer, CoreFailure> {
        match self.delivered.take() {
            Some(OutsideStep::FinishedText(answer_text)) => {
                serde_json::from_str(&answer_text).map_err(|_| not_found())
            }
            Some(OutsideStep::Failed(failure)) => Err(failure),
            _ => Err(not_found()),
        }
    }
}

impl JobWork for CodeFindingJob {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        let CodeReadingAnswer::Found(found) = self.answer()? else {
            return Err(not_found());
        };
        self.found = found;
        Ok(JobStep::Done)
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
        state: &mut CoreState,
        _environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        let schema = &state.require_document()?.diagram.schema;
        let block = self.found.take().map(|found| DbmlBlock {
            from: found.from,
            to: found.to,
            name_from: found.name_from,
            object: found.object.and_then(|written| {
                let kind = match &written {
                    WrittenObject::Table(_) => DbmlBlockKind::Table,
                    WrittenObject::Relationship(..) => DbmlBlockKind::Relationship,
                };
                id_of_written(schema, &written).map(|id| DbmlBlockObject { kind, id })
            }),
        });
        answer_as_json(&DbmlLocateResult {
            block,
            text_revision: self.text_revision,
        })
    }
}

fn not_found() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::Internal,
        "The search ended before the code was searched",
    )
}
