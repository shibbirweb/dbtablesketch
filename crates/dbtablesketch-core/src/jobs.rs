//! Long-running requests (`09-core-interface.md`, Events and Import; `core-job.ts` in the
//! TypeScript core). The TypeScript core is asynchronous and gives the worker a turn every 20 ms
//! of work; this core is synchronous, so a running job is state on the core instead, advanced in
//! slices of about 20 ms by [`crate::Core::run_pending_work`]. Between slices the caller hands the
//! core any message that came in, so a `cancel` (or `new`, `open`, `close`) can stop the job.
//!
//! A request that starts a job answers later: its handler calls [`CoreState::start_job`] and the
//! dispatcher holds the response back. The first `progress` event (with the job id) goes out with
//! the request, before any work; each slice that does not finish announces `progress`; the last
//! slice announces `done` equal to `total`, then the request's response. A cancelled job, or one
//! whose diagram was replaced meanwhile, fails with `cancelled` at the start of its next slice.
//!
//! Some work is done outside the core (D1 of the rust-core-wasm plan: `core.wasm` has no parsers,
//! so an import's parse runs in `import.wasm` in another worker, and every export but our own file
//! and DBML in `export.wasm` beside it, D11). Such a job hands the host a request once ([`JobWork::take_outside_request`] for a parse,
//! [`JobWork::take_outside_export`] for an export,
//! [`JobWork::take_outside_sql_format`] for `sql.format`, which `import.wasm` formats, and
//! [`JobWork::take_outside_code_reading`] for `dbml.format` and `dbml.locate`, which `dbml.wasm` does), has nothing to do while it waits, and turns
//! each [`OutsideStep`] the host hands back into the same `progress` events and answer as work
//! done in the core.

use std::fmt::Debug;

use serde_json::{Map, Value, json};

use crate::code_mode::OutsideCodeReading;
use crate::core::CoreEnvironment;
use crate::model::Id;
use crate::protocol::{CoreFailure, ErrorCode, ProgressEvent};
use crate::session::CoreState;

/// How long a job works before it reports progress and lets other messages in.
pub const WORK_MILLISECONDS_PER_SLICE: u64 = 20;

/// The time one slice of a job may take, read from the caller's clock.
pub struct WorkSlice<'environment> {
    environment: &'environment mut dyn CoreEnvironment,
    ends_at: u64,
}

impl<'environment> WorkSlice<'environment> {
    /// A slice of [`WORK_MILLISECONDS_PER_SLICE`] from now.
    pub fn new(environment: &'environment mut dyn CoreEnvironment) -> Self {
        let ends_at = environment
            .now_milliseconds()
            .saturating_add(WORK_MILLISECONDS_PER_SLICE);
        Self {
            environment,
            ends_at,
        }
    }

    /// Whether the slice's time is up, so the work should stop at its next clean point.
    pub fn is_used_up(&mut self) -> bool {
        self.environment.now_milliseconds() >= self.ends_at
    }
}

/// Where a job's work is after a slice.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobStep {
    /// More to do: `done` of `total` units (statements, for an SQL import).
    Working {
        /// Units finished.
        done: u64,
        /// Units in all.
        total: u64,
    },
    /// The work is done; [`JobWork::finish`] gives the request's result.
    Done,
}

/// A step of a job's work done outside the core, handed in by the host.
#[derive(Debug, Clone, PartialEq)]
pub enum OutsideStep {
    /// More to do: `done` of `total` units.
    Working {
        /// Units finished.
        done: u64,
        /// Units in all.
        total: u64,
    },
    /// The work is done, with its result as JSON.
    Finished(Value),
    /// The work is done, with its result as JSON text, read straight into its type (a large
    /// import's result is megabytes: no JSON value is built in between).
    FinishedText(String),
    /// The work failed; the request fails with this.
    Failed(CoreFailure),
}

/// An export the host must have written outside the core: the request, and the open document as
/// its file's JSON, compact.
#[derive(Debug, Clone, PartialEq)]
pub struct OutsideExportRequest {
    /// `{ format, scope, options, exported_at }`, to which the core adds `job_id` and `request_id`.
    pub request: Value,
    /// The whole document, before the scope is cut.
    pub document_bytes: Vec<u8>,
}

/// The work of one job, done in slices.
pub trait JobWork: Debug {
    /// Works until the slice is used up or the work is done. Work done outside the core turns
    /// its oldest step into this slice's step.
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure>;

    /// The parse the host must run outside the core for this job, given out once; `None` for work
    /// done in the core.
    fn take_outside_request(&mut self) -> Option<Value> {
        None
    }

    /// The export the host must have written outside the core for this job, given out once.
    fn take_outside_export(&mut self) -> Option<OutsideExportRequest> {
        None
    }

    /// The SQL the host must have formatted outside the core for this job (`sql.format`), given out
    /// once.
    fn take_outside_sql_format(&mut self) -> Option<Value> {
        None
    }

    /// The DBML text the host must have laid out (`dbml.format`) or searched (`dbml.locate`) outside the core for this job, given
    /// out once.
    fn take_outside_code_reading(&mut self) -> Option<OutsideCodeReading> {
        None
    }

    /// The `reading_id` of the reading of code mode the work waits for.
    fn awaited_code_reading(&self) -> Option<u64> {
        None
    }

    /// Whether the work waits for a step from outside, so a slice would have nothing to do.
    fn is_waiting_outside(&self) -> bool {
        false
    }

    /// Takes a step done outside the core, for a later slice; false when this work is done in the
    /// core and takes none.
    fn receive_outside_step(&mut self, _step: OutsideStep) -> bool {
        false
    }

    /// The request's result, once [`JobWork::advance`] reported [`JobStep::Done`]. Runs after the
    /// last `progress` event, so events it announces follow that one.
    fn finish(
        &mut self,
        state: &mut CoreState,
        environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure>;
}

/// A job that has started and not yet answered its request.
#[derive(Debug)]
pub struct RunningJob {
    /// The job id `progress` events and `cancel` name.
    pub id: Id,
    /// The id of the request the job answers, set by the dispatcher once the handler returns.
    pub request_id: Value,
    label: String,
    session_number: u64,
    is_cancelled: bool,
    last_total: u64,
    work: Box<dyn JobWork>,
}

/// What a slice of a job ended with.
#[derive(Debug)]
pub enum SliceOutcome {
    /// The job goes on in a later slice.
    Working,
    /// The job answered its request.
    Answered(Result<Value, CoreFailure>),
}

impl RunningJob {
    /// Stops the job: its request fails with `cancelled` at the start of its next slice.
    pub fn cancel(&mut self) {
        self.is_cancelled = true;
    }

    /// Whether a slice of the job has something to do: its work is not waiting for a step from
    /// outside, or the job was stopped and must fail.
    pub fn is_runnable(&self, state: &CoreState) -> bool {
        !self.work.is_waiting_outside() || self.stop_reason(state).is_some()
    }

    /// The parse the host must run outside the core for this job, given out once.
    pub fn take_outside_request(&mut self) -> Option<Value> {
        self.work.take_outside_request()
    }

    /// The export the host must have written outside the core for this job, given out once.
    pub fn take_outside_export(&mut self) -> Option<OutsideExportRequest> {
        self.work.take_outside_export()
    }

    /// The SQL the host must have formatted outside the core for this job, given out once.
    pub fn take_outside_sql_format(&mut self) -> Option<Value> {
        self.work.take_outside_sql_format()
    }

    /// The DBML text the host must have laid out outside the core for this job, given out once.
    pub fn take_outside_code_reading(&mut self) -> Option<OutsideCodeReading> {
        self.work.take_outside_code_reading()
    }

    /// Whether the job waits for the reading of code mode `reading_id`.
    pub fn awaits_code_reading(&self, reading_id: u64) -> bool {
        self.work.awaited_code_reading() == Some(reading_id)
    }

    /// Hands the job a step done outside the core; false when the job takes none.
    pub fn receive_outside_step(&mut self, step: OutsideStep) -> bool {
        self.work.receive_outside_step(step)
    }

    fn announce_progress(&self, state: &mut CoreState, done: u64, total: u64) {
        state.emit(
            "progress",
            &ProgressEvent {
                job_id: &self.id,
                label: &self.label,
                done,
                total,
            },
        );
    }

    /// `cancelled` when a `cancel` came in or the diagram was replaced since the job started.
    fn stop_reason(&self, state: &CoreState) -> Option<CoreFailure> {
        let details = Map::from_iter([("job_id".to_string(), json!(self.id))]);
        if self.is_cancelled {
            return Some(CoreFailure::with_details(
                ErrorCode::Cancelled,
                format!("{} was cancelled", self.label),
                details,
            ));
        }
        if state.session_number != self.session_number {
            return Some(CoreFailure::with_details(
                ErrorCode::Cancelled,
                format!(
                    "{} stopped because another diagram was opened or the diagram was closed",
                    self.label
                ),
                details,
            ));
        }
        None
    }

    /// Runs one slice: fails when stopped, otherwise works for about 20 ms and announces where it
    /// is, or, when the work is done, announces `done` equal to `total` and answers.
    pub fn run_slice(
        &mut self,
        state: &mut CoreState,
        environment: &mut dyn CoreEnvironment,
    ) -> SliceOutcome {
        if let Some(failure) = self.stop_reason(state) {
            return SliceOutcome::Answered(Err(failure));
        }
        let step = self.work.advance(&mut WorkSlice::new(environment));
        match step {
            Err(failure) => SliceOutcome::Answered(Err(failure)),
            Ok(JobStep::Working { done, total }) => {
                self.last_total = total;
                self.announce_progress(state, done, total);
                SliceOutcome::Working
            }
            Ok(JobStep::Done) => {
                self.announce_progress(state, self.last_total, self.last_total);
                SliceOutcome::Answered(self.work.finish(state, environment))
            }
        }
    }
}

impl CoreState {
    /// Starts a job for the request being handled: announces its first `progress` event before
    /// any work and holds it until the dispatcher takes it with [`CoreState::take_started_job`].
    /// The handler then returns `Ok(Value::Null)`; the job answers the request when it ends.
    pub fn start_job(
        &mut self,
        label: &str,
        work: Box<dyn JobWork>,
        environment: &mut dyn CoreEnvironment,
    ) -> Id {
        let job = RunningJob {
            id: environment.new_id(),
            request_id: Value::Null,
            label: label.to_string(),
            session_number: self.session_number,
            is_cancelled: false,
            last_total: 1,
            work,
        };
        job.announce_progress(self, 0, 1);
        let job_id = job.id.clone();
        self.started_job = Some(job);
        job_id
    }

    /// The job the request being handled started, if it started one.
    pub fn take_started_job(&mut self) -> Option<RunningJob> {
        self.started_job.take()
    }

    /// The running job with this id, for `cancel`.
    pub fn running_job_mut(&mut self, job_id: &str) -> Option<&mut RunningJob> {
        self.jobs.iter_mut().find(|job| job.id == job_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::tests::FixedEnvironment;

    /// Work of `total` units, one unit per slice.
    #[derive(Debug)]
    struct CountingWork {
        done: u64,
        total: u64,
    }

    impl JobWork for CountingWork {
        fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
            self.done += 1;
            if self.done == self.total {
                return Ok(JobStep::Done);
            }
            Ok(JobStep::Working {
                done: self.done,
                total: self.total,
            })
        }

        fn finish(
            &mut self,
            _state: &mut CoreState,
            _environment: &mut dyn CoreEnvironment,
        ) -> Result<Value, CoreFailure> {
            Ok(json!({ "counted": self.done }))
        }
    }

    fn progress_of(state: &mut CoreState) -> Vec<(u64, u64)> {
        state
            .take_events()
            .iter()
            .map(|event| {
                let payload = &event["payload"];
                (
                    payload["done"].as_u64().unwrap_or_default(),
                    payload["total"].as_u64().unwrap_or_default(),
                )
            })
            .collect()
    }

    #[test]
    fn a_job_announces_progress_before_work_per_slice_and_when_done() {
        let mut state = CoreState::new("0.0.0");
        let environment = &mut FixedEnvironment::new();
        state.start_job(
            "Count",
            Box::new(CountingWork { done: 0, total: 3 }),
            environment,
        );
        let mut job = state.take_started_job().expect("a started job");
        assert_eq!(progress_of(&mut state), [(0, 1)]);
        assert!(matches!(
            job.run_slice(&mut state, environment),
            SliceOutcome::Working
        ));
        assert!(matches!(
            job.run_slice(&mut state, environment),
            SliceOutcome::Working
        ));
        let SliceOutcome::Answered(Ok(result)) = job.run_slice(&mut state, environment) else {
            panic!("the job did not answer");
        };
        assert_eq!(result, json!({ "counted": 3 }));
        assert_eq!(progress_of(&mut state), [(1, 3), (2, 3), (3, 3)]);
    }

    #[test]
    fn a_cancelled_job_or_one_whose_diagram_was_replaced_fails_with_cancelled() {
        let mut state = CoreState::new("0.0.0");
        let environment = &mut FixedEnvironment::new();
        state.start_job(
            "Count",
            Box::new(CountingWork { done: 0, total: 3 }),
            environment,
        );
        let mut job = state.take_started_job().expect("a started job");
        job.cancel();
        let SliceOutcome::Answered(Err(failure)) = job.run_slice(&mut state, environment) else {
            panic!("the cancelled job did not fail");
        };
        assert_eq!(failure.code, ErrorCode::Cancelled);
        assert_eq!(failure.message, "Count was cancelled");

        state.start_job(
            "Count",
            Box::new(CountingWork { done: 0, total: 3 }),
            environment,
        );
        let mut job = state.take_started_job().expect("a started job");
        state.replace_document(None);
        let SliceOutcome::Answered(Err(failure)) = job.run_slice(&mut state, environment) else {
            panic!("the job outlived its diagram");
        };
        assert_eq!(
            failure.message,
            "Count stopped because another diagram was opened or the diagram was closed"
        );
    }
}
