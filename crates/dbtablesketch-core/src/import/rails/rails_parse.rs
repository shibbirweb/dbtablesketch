//! A Rails import under way: the first slice reads the Ruby and picks the dialect, every slice
//! reads calls until its time is up.

use super::rails_dialect::rails_dialect_of;
use super::rails_tables::{RailsSchemaReading, read_schema_calls};
use super::ruby_calls::RubyCall;
use crate::import::{ImportInput, ImportParse, ImportStep};
use crate::jobs::WorkSlice;
use crate::protocol::CoreFailure;

/// The calls left to read and what the ones before made.
#[derive(Debug)]
struct ReadingCalls {
    calls: std::vec::IntoIter<RubyCall>,
    total: u64,
    reading: RailsSchemaReading,
}

/// The parse; `under_way` is what the slices so far left, nothing before the first.
#[derive(Debug)]
struct RailsParse {
    input: ImportInput,
    under_way: Option<ReadingCalls>,
}

impl ReadingCalls {
    fn start(input: &ImportInput) -> Result<Self, CoreFailure> {
        let calls = read_schema_calls(&input.text)?;
        let dialect = rails_dialect_of(&calls, input.dialect, input.diagram_dialect);
        Ok(Self {
            total: calls.len() as u64,
            calls: calls.into_iter(),
            reading: RailsSchemaReading::new(dialect),
        })
    }
}

/// Starts the parse of the input; nothing is read until it is advanced.
pub fn start_rails_parse(input: ImportInput) -> Box<dyn ImportParse> {
    Box::new(RailsParse {
        input,
        under_way: None,
    })
}

impl ImportParse for RailsParse {
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure> {
        let mut state = match self.under_way.take() {
            Some(state) => state,
            None => ReadingCalls::start(&self.input)?,
        };
        while let Some(call) = state.calls.next() {
            state.reading.read(&call);
            let left = state.calls.len() as u64;
            if left > 0 && slice.is_used_up() {
                let done = state.total - left;
                let total = state.total;
                self.under_way = Some(state);
                return Ok(ImportStep::Working { done, total });
            }
        }
        Ok(ImportStep::Finished(Box::new(state.reading.finish())))
    }
}
