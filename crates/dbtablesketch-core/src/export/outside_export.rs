//! An export in a core without the `file-exports` feature (`core.wasm`, D11): but for our own file
//! and DBML, the exporters live in `export.wasm`, in the import worker. The request is checked in the core, then
//! a job gives the host the request and the open document once, waits, and answers with what the
//! host hands back (`Core::deliver_export_result`, `deliver_export_failure`).

use serde_json::Value;

use crate::core::CoreEnvironment;
use crate::jobs::{JobStep, JobWork, OutsideExportRequest, OutsideStep, WorkSlice};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The label of an export's `progress` events and of its `cancelled` message.
const EXPORT_JOB_LABEL: &str = "Export";

/// Starts the job that waits for the export `request` describes, of the document in
/// `document_bytes`; it answers the request being handled.
pub fn start_outside_export(
    state: &mut CoreState,
    request: Value,
    document_bytes: Vec<u8>,
    environment: &mut dyn CoreEnvironment,
) {
    let work = OutsideExport {
        request: Some(OutsideExportRequest {
            request,
            document_bytes,
        }),
        delivered: None,
        result: None,
    };
    state.start_job(EXPORT_JOB_LABEL, Box::new(work), environment);
}

/// An export written outside the core: the request not yet given to the host, then what the host
/// handed back.
#[derive(Debug)]
struct OutsideExport {
    request: Option<OutsideExportRequest>,
    delivered: Option<OutsideStep>,
    result: Option<Value>,
}

impl JobWork for OutsideExport {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        match self.delivered.take() {
            Some(OutsideStep::Finished(result)) => {
                self.result = Some(result);
                Ok(JobStep::Done)
            }
            Some(OutsideStep::Failed(failure)) => Err(failure),
            _ => Err(CoreFailure::new(
                ErrorCode::Internal,
                "The export went on before it was written",
            )),
        }
    }

    fn take_outside_export(&mut self) -> Option<OutsideExportRequest> {
        self.request.take()
    }

    fn is_waiting_outside(&self) -> bool {
        self.delivered.is_none()
    }

    /// Takes the written export or its failure; an export has no other steps.
    fn receive_outside_step(&mut self, step: OutsideStep) -> bool {
        let ends_the_export = matches!(step, OutsideStep::Finished(_) | OutsideStep::Failed(_));
        if ends_the_export {
            self.delivered = Some(step);
        }
        ends_the_export
    }

    fn finish(
        &mut self,
        _state: &mut CoreState,
        _environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        self.result.take().ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::Internal,
                "The export finished before it was written",
            )
        })
    }
}
