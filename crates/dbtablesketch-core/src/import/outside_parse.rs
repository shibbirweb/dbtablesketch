//! The parse of a core without the `import` feature (`core.wasm`, D1 of the rust-core-wasm plan):
//! the parsers live in `import.wasm`, which runs in its own import worker so a parse that never
//! returns can be stopped by ending that worker. The import job therefore reads nothing itself.
//! It gives the host one parse request (the format, the chosen dialect and the diagram's), then
//! waits; the host parses its own copy of the request's bytes in `import.wasm` and hands back
//! each step (`Core::deliver_import_progress`, `deliver_import_result`, `deliver_import_failure`),
//! which the job's slices turn into the same `progress` events and answer as a parse in process.

use std::collections::VecDeque;

use serde_json::{Value, json};

use super::{ImportStep, ParsedImport};
use crate::jobs::OutsideStep;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

/// A parse done outside the core: the request not yet given to the host, and the steps it handed
/// back, oldest first, one per slice.
#[derive(Debug)]
pub struct OutsideParse {
    request: Option<Value>,
    steps: VecDeque<OutsideStep>,
}

impl OutsideParse {
    /// A parse of `format`, read with the chosen dialect (`None` to detect it) and the open
    /// diagram's dialect (`None` for `open`).
    pub fn new(format: &str, dialect: Option<Dialect>, diagram_dialect: Option<Dialect>) -> Self {
        Self {
            request: Some(json!({
                "format": format,
                "dialect": dialect,
                "diagram_dialect": diagram_dialect,
            })),
            steps: VecDeque::new(),
        }
    }

    /// The parse request for the host, given out once.
    pub fn take_request(&mut self) -> Option<Value> {
        self.request.take()
    }

    /// Whether no step has come back since the last slice.
    pub fn is_waiting(&self) -> bool {
        self.steps.is_empty()
    }

    /// Keeps a step for the next slice.
    pub fn receive(&mut self, step: OutsideStep) {
        self.steps.push_back(step);
    }

    /// The oldest step as the parse's step: progress, the parsed import read back from JSON, or
    /// the failure the parse ended with.
    pub fn advance(&mut self) -> Result<ImportStep, CoreFailure> {
        match self.steps.pop_front() {
            None => Err(CoreFailure::new(
                ErrorCode::Internal,
                "The import went on before its parse sent anything",
            )),
            Some(OutsideStep::Working { done, total }) => Ok(ImportStep::Working { done, total }),
            Some(OutsideStep::Finished(parsed)) => serde_json::from_value::<ParsedImport>(parsed)
                .map(|parsed| ImportStep::Finished(Box::new(parsed)))
                .map_err(|error| {
                    CoreFailure::new(
                        ErrorCode::Internal,
                        format!("The parsed import could not be read: {error}"),
                    )
                }),
            Some(OutsideStep::FinishedText(parsed_text)) => {
                serde_json::from_str::<ParsedImport>(&parsed_text)
                    .map(|parsed| ImportStep::Finished(Box::new(parsed)))
                    .map_err(|error| {
                        CoreFailure::new(
                            ErrorCode::Internal,
                            format!("The parsed import could not be read: {error}"),
                        )
                    })
            }
            Some(OutsideStep::Failed(failure)) => Err(failure),
        }
    }
}
