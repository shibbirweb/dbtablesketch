//! The `sql.format` request (`09-core-interface.md`, Tools): checked first, the size before
//! anything is read (TL-01.5), then a job, so it runs beside an import and can be cancelled.

use serde_json::{Map, Value, json};

use super::SqlFormatOptions;
use crate::core::{CoreEnvironment, RequestHandler};
use crate::import::check_input_length;
#[cfg(not(feature = "import"))]
use crate::jobs::OutsideStep;
use crate::jobs::{JobStep, JobWork, WorkSlice};
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The formatter's request, for the core's request registry.
pub const SQL_FORMAT_REQUESTS: [(&str, RequestHandler); 1] = [("sql.format", sql_format_request)];

/// The label of the job's `progress` events and of its `cancelled` message.
const SQL_FORMAT_JOB_LABEL: &str = "Format";

/// A checked `sql.format` request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SqlToFormat {
    /// The SQL as written.
    pub text: String,
    /// The dialect it is read in.
    pub dialect: Dialect,
    /// How it is laid out.
    pub options: SqlFormatOptions,
}

impl SqlToFormat {
    /// Reads a request's payload, or the request a core gave its host.
    pub fn read(payload: &Map<String, Value>) -> Result<Self, CoreFailure> {
        let refused = |message: String| CoreFailure::new(ErrorCode::InvalidRequest, message);
        let text = payload
            .get("text")
            .and_then(Value::as_str)
            .ok_or_else(|| refused("sql.format needs the SQL as text".to_string()))?;
        check_input_length(text.len())?;
        let dialect = payload.get("dialect");
        let dialect = dialect
            .and_then(|value| serde_json::from_value::<Dialect>(value.clone()).ok())
            .ok_or_else(|| refused(format!("Unknown dialect {}", javascript_text(dialect))))?;
        Ok(Self {
            text: text.to_string(),
            dialect,
            options: SqlFormatOptions::read(payload.get("options"))?,
        })
    }
}

fn sql_format_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let work = SqlFormatJob {
        request: Some(SqlToFormat::read(payload)?),
        #[cfg(not(feature = "import"))]
        delivered: None,
        formatted: None,
    };
    state.start_job(SQL_FORMAT_JOB_LABEL, Box::new(work), environment);
    Ok(Value::Null)
}

/// The formatting as a job: in one slice here, or by the host's `import.wasm`.
#[derive(Debug)]
struct SqlFormatJob {
    /// Taken once, by the formatter or the host.
    request: Option<SqlToFormat>,
    #[cfg(not(feature = "import"))]
    delivered: Option<OutsideStep>,
    formatted: Option<String>,
}

impl JobWork for SqlFormatJob {
    #[cfg(feature = "import")]
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        if let Some(request) = self.request.take() {
            self.formatted = Some(super::format_sql(&request)?);
        }
        Ok(JobStep::Done)
    }

    #[cfg(not(feature = "import"))]
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        match self.delivered.take() {
            Some(OutsideStep::FinishedText(formatted)) => {
                self.formatted = Some(formatted);
                Ok(JobStep::Done)
            }
            Some(OutsideStep::Failed(failure)) => Err(failure),
            _ => Err(not_formatted()),
        }
    }

    #[cfg(not(feature = "import"))]
    fn take_outside_sql_format(&mut self) -> Option<Value> {
        let request = self.request.take()?;
        Some(json!({
            "text": request.text,
            "dialect": request.dialect,
            "options": request.options,
        }))
    }

    #[cfg(not(feature = "import"))]
    fn is_waiting_outside(&self) -> bool {
        self.delivered.is_none()
    }

    #[cfg(not(feature = "import"))]
    fn receive_outside_step(&mut self, step: OutsideStep) -> bool {
        let ends_the_job = matches!(step, OutsideStep::FinishedText(_) | OutsideStep::Failed(_));
        if ends_the_job {
            self.delivered = Some(step);
        }
        ends_the_job
    }

    fn finish(
        &mut self,
        _state: &mut CoreState,
        _environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        let formatted = self.formatted.take().ok_or_else(not_formatted)?;
        Ok(json!({ "text": formatted }))
    }
}

fn not_formatted() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::Internal,
        "The formatting ended before the SQL was formatted",
    )
}
