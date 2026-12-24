//! The core's entry point (`09-core-interface.md`): one JSON request in, the events it announced
//! and its response out, in the order they happen, as the TypeScript core posts them
//! (`ts-core/index.ts`). The core does no I/O: the caller reads and writes the messages (the
//! native harness over standard input and output, the WASM build in a Web Worker) and passes the
//! time and random bytes in through `CoreEnvironment`.

use serde_json::{Map, Value, json};

use crate::editing::EDITING_REQUESTS;
use crate::export::{EXPORT_REQUESTS, WrittenExport};
use crate::ids::new_uuid_v7;
use crate::import::IMPORT_REQUESTS;
use crate::jobs::{OutsideExportRequest, OutsideStep, SliceOutcome};
use crate::protocol::{
    CoreFailure, ErrorCode, LogEvent, LogLevel, PROTOCOL_VERSION, REQUEST_TYPES, core_capabilities,
    event_message, failure_message, javascript_text, success_message,
};
use crate::session::{CoreState, SESSION_REQUESTS};
use crate::sql_format::SQL_FORMAT_REQUESTS;
use crate::timestamps::iso_timestamp;
use crate::tools::TOOL_REQUESTS;
use crate::validation::VALIDATION_REQUESTS;
use crate::viewing::VIEWING_REQUESTS;

/// What the core needs from outside and cannot read itself: the time and random bytes.
pub trait CoreEnvironment {
    /// The current time in milliseconds since the Unix epoch.
    fn now_milliseconds(&mut self) -> u64;
    /// Fills `bytes` with random bytes, for new ids.
    fn fill_random_bytes(&mut self, bytes: &mut [u8]);

    /// The current time as `meta` stores it.
    fn now_text(&mut self) -> String {
        iso_timestamp(self.now_milliseconds())
    }

    /// A new UUIDv7 from the current time.
    fn new_id(&mut self) -> String {
        let mut random_bytes = [0; 16];
        self.fill_random_bytes(&mut random_bytes);
        new_uuid_v7(self.now_milliseconds(), random_bytes)
    }
}

/// A request's handler: it gets the request's payload, the core state and the environment, and
/// returns the result or a failure. Events go out through the state while it runs, before the
/// response.
pub type RequestHandler = fn(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure>;

/// The version of this core, reported in `hello`.
pub const CORE_VERSION: &str = crate::VERSION;

/// The request registry: one handler per supported request, grouped by area. A request in
/// `REQUEST_TYPES` without a handler here is `unsupported` by this core.
fn request_handlers() -> impl Iterator<Item = (&'static str, RequestHandler)> {
    let hello: (&'static str, RequestHandler) = ("hello", hello);
    let requests = std::iter::once(hello)
        .chain(SESSION_REQUESTS)
        .chain(EDITING_REQUESTS)
        .chain(VIEWING_REQUESTS)
        .chain(VALIDATION_REQUESTS)
        .chain(IMPORT_REQUESTS);
    requests
        .chain(EXPORT_REQUESTS)
        .chain(TOOL_REQUESTS)
        .chain(SQL_FORMAT_REQUESTS)
}

/// The names of the requests this core supports, in registry order.
pub fn supported_request_types() -> impl Iterator<Item = &'static str> {
    request_handlers().map(|(request_type, _)| request_type)
}

fn hello(
    _payload: &Map<String, Value>,
    _state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    Ok(json!({
        "core": "rust",
        "core_version": CORE_VERSION,
        "protocol_version": PROTOCOL_VERSION,
        "capabilities": core_capabilities(),
    }))
}

/// One core instance: its document, revisions and history.
#[derive(Debug)]
pub struct Core {
    state: CoreState,
}

impl Core {
    /// A core with no document open; `app_version` goes into `meta.app_version`.
    pub fn new(app_version: impl Into<String>) -> Self {
        Self {
            state: CoreState::new(app_version),
        }
    }

    /// Handles one request and returns the messages it caused: the events in the order they
    /// were announced, then the response. A message without a numeric `id` gets only a `log`
    /// event, since there is nothing to answer. A request that starts a job (`import.parse`)
    /// gets only its first `progress` event here; [`Core::run_pending_work`] answers it later.
    pub fn handle_message(
        &mut self,
        message: &Value,
        environment: &mut dyn CoreEnvironment,
    ) -> Vec<Value> {
        let Some(request_id) = message.get("id").filter(|id| id.is_number()) else {
            return vec![event_message(
                "log",
                self.state.revision,
                serde_json::to_value(LogEvent {
                    level: LogLevel::Error,
                    message: "Dropped a message without a request id".to_string(),
                })
                .unwrap_or(Value::Null),
            )];
        };
        let result = self.dispatch(message, environment);
        let started_job = self.state.take_started_job();
        let mut outgoing = self.state.take_events();
        if let (Ok(_), Some(mut job)) = (&result, started_job) {
            job.request_id = request_id.clone();
            self.state.jobs.push(job);
            return outgoing;
        }
        outgoing.push(match result {
            Ok(result) => success_message(request_id, self.state.revision, result),
            Err(failure) => failure_message(request_id, &failure),
        });
        outgoing
    }

    /// Whether a running job has work for a slice, so the caller should call
    /// [`Core::run_pending_work`] whenever no message is waiting. A job that waits for a step
    /// from outside (an import, or an export in `export.wasm`) has none until the step arrives.
    pub fn has_pending_work(&self) -> bool {
        self.state
            .jobs
            .iter()
            .any(|job| job.is_runnable(&self.state))
    }

    /// Advances the oldest running job with work by one slice of about 20 ms (the caller's clock
    /// through `environment`) and returns the messages it caused: a `progress` event, or, when
    /// the job ends, its last `progress` event and the response to the request that started it.
    /// Returns nothing when no job has work. The native harness calls it between messages; the
    /// WASM build calls it from the worker's event loop.
    pub fn run_pending_work(&mut self, environment: &mut dyn CoreEnvironment) -> Vec<Value> {
        let Some(position) = self
            .state
            .jobs
            .iter()
            .position(|job| job.is_runnable(&self.state))
        else {
            return Vec::new();
        };
        let mut job = self.state.jobs.remove(position);
        let outcome = job.run_slice(&mut self.state, environment);
        let mut outgoing = self.state.take_events();
        match outcome {
            SliceOutcome::Working => self.state.jobs.push(job),
            SliceOutcome::Answered(Ok(result)) => {
                outgoing.push(success_message(
                    &job.request_id,
                    self.state.revision,
                    result,
                ));
            }
            SliceOutcome::Answered(Err(failure)) => {
                outgoing.push(failure_message(&job.request_id, &failure));
            }
        }
        outgoing
    }

    /// The parses the host must run outside the core, each given out once: in a core without
    /// the import parsers (`core.wasm`), every `import.parse` and `open` of an imported format
    /// waits for one. Each is `{ job_id, request_id, format, dialect, diagram_dialect }`; the
    /// parse reads the bytes of the request `request_id` names. Always empty with them.
    pub fn take_import_parse_requests(&mut self) -> Vec<Value> {
        self.state
            .jobs
            .iter_mut()
            .filter_map(|job| {
                let mut request = job.take_outside_request()?;
                request["job_id"] = json!(job.id);
                request["request_id"] = job.request_id.clone();
                Some(request)
            })
            .collect()
    }

    /// Hands the import job `job_id` its parse's progress, announced by its next slice. Returns
    /// false, and drops the progress, when no running job with that id waits for a parse.
    pub fn deliver_import_progress(&mut self, job_id: &str, done: u64, total: u64) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Working { done, total })
    }

    /// Hands the import job `job_id` its parsed import (a `ParsedImport` as JSON); its next
    /// slice answers the request. Returns false, and drops the result, when no running job with
    /// that id waits for a parse (it was cancelled and has answered, for example).
    pub fn deliver_import_result(&mut self, job_id: &str, parsed: Value) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Finished(parsed))
    }

    /// `deliver_import_result` with the parsed import as JSON text, read straight into the parsed
    /// import (the WASM build's import worker sends text). Returns false, and drops it, when no
    /// running job with that id waits.
    pub fn deliver_import_result_text(&mut self, job_id: &str, parsed_text: String) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::FinishedText(parsed_text))
    }

    /// Hands the import job `job_id` the failure its parse ended with; its next slice fails the
    /// request with it. Returns false, and drops it, when no running job with that id waits.
    pub fn deliver_import_failure(&mut self, job_id: &str, failure: CoreFailure) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Failed(failure))
    }

    /// The next export the host must have written outside the core, each given out once: in a core
    /// without the `file-exports` feature (`core.wasm`), every `export` but one of our own file or DBML
    /// waits for one. Its request is `{ job_id, request_id, format, scope, options, exported_at }`.
    /// Always `None` with the feature.
    pub fn take_export_request(&mut self) -> Option<OutsideExportRequest> {
        self.state.jobs.iter_mut().find_map(|job| {
            let mut export = job.take_outside_export()?;
            export.request["job_id"] = json!(job.id);
            export.request["request_id"] = job.request_id.clone();
            Some(export)
        })
    }

    /// Hands the export job `job_id` its written export; its next slice answers the request.
    /// Returns false, and drops the export, when no running job with that id waits for one.
    pub fn deliver_export_result(&mut self, job_id: &str, written: WrittenExport) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Finished(written.into_json()))
    }

    /// Hands the export job `job_id` the failure it ended with; its next slice fails the request
    /// with it. Returns false, and drops it, when no running job with that id waits.
    pub fn deliver_export_failure(&mut self, job_id: &str, failure: CoreFailure) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Failed(failure))
    }

    /// The next SQL the host must have formatted outside the core, each given out once: in a core
    /// without the `import` feature (`core.wasm`), every `sql.format` waits for it. It is
    /// `{ job_id, request_id, text, dialect, options }`. Always `None` with the feature.
    pub fn take_sql_format_request(&mut self) -> Option<Value> {
        self.state.jobs.iter_mut().find_map(|job| {
            let mut request = job.take_outside_sql_format()?;
            request["job_id"] = json!(job.id);
            request["request_id"] = job.request_id.clone();
            Some(request)
        })
    }

    /// Hands the job `job_id` its formatted SQL; its next slice answers the request. Returns false,
    /// and drops the text, when no running job with that id waits for it.
    pub fn deliver_sql_format_result(&mut self, job_id: &str, formatted_text: String) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::FinishedText(formatted_text))
    }

    /// Hands the job `job_id` the failure its formatting ended with; its next slice fails the
    /// request with it. Returns false, and drops it, when no running job with that id waits.
    pub fn deliver_sql_format_failure(&mut self, job_id: &str, failure: CoreFailure) -> bool {
        self.deliver_outside_step(job_id, OutsideStep::Failed(failure))
    }

    fn deliver_outside_step(&mut self, job_id: &str, step: OutsideStep) -> bool {
        self.state
            .running_job_mut(job_id)
            .is_some_and(|job| job.receive_outside_step(step))
    }

    /// The state, for tests that set up a document directly.
    #[cfg(test)]
    pub(crate) fn state_for_tests(&mut self) -> &mut CoreState {
        &mut self.state
    }

    fn dispatch(
        &mut self,
        message: &Value,
        environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        let version = message.get("v");
        if version.and_then(Value::as_f64) != Some(f64::from(PROTOCOL_VERSION)) {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!(
                    "Protocol version {} is not supported; this core speaks {PROTOCOL_VERSION}",
                    javascript_text(version)
                ),
            ));
        }
        let request_type = message.get("type");
        let Some(request_type_name) = request_type
            .and_then(Value::as_str)
            .filter(|name| REQUEST_TYPES.contains(name))
        else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("Unknown request type {}", javascript_text(request_type)),
            ));
        };
        let Some((_, handler)) = request_handlers().find(|(name, _)| *name == request_type_name)
        else {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                format!("This core does not support {request_type_name} yet"),
            ));
        };
        let Some(payload) = message.get("payload").and_then(Value::as_object) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("{request_type_name} needs a payload object"),
            ));
        };
        handler(payload, &mut self.state, environment)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A fixed clock and counting random bytes, so results are the same every run.
    pub(crate) struct FixedEnvironment {
        pub(crate) now_milliseconds: u64,
        next_random_byte: u8,
    }

    impl FixedEnvironment {
        pub(crate) fn new() -> Self {
            Self {
                now_milliseconds: 1_797_067_805_007,
                next_random_byte: 0,
            }
        }
    }

    impl CoreEnvironment for FixedEnvironment {
        fn now_milliseconds(&mut self) -> u64 {
            self.now_milliseconds
        }

        fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
            for byte in bytes {
                *byte = self.next_random_byte;
                self.next_random_byte = self.next_random_byte.wrapping_add(1);
            }
        }
    }

    fn request(id: u64, request_type: &str, payload: Value) -> Value {
        json!({ "v": 1, "id": id, "type": request_type, "payload": payload })
    }

    fn response(messages: &[Value]) -> &Value {
        messages.last().expect("a response")
    }

    #[test]
    fn hello_reports_the_rust_core() {
        let mut core = Core::new("0.0.0");
        let messages = core.handle_message(
            &request(1, "hello", json!({ "client_version": "test" })),
            &mut FixedEnvironment::new(),
        );
        assert_eq!(messages.len(), 1);
        let reply = response(&messages);
        assert_eq!(reply["ok"], json!(true));
        assert_eq!(reply["revision"], json!(0));
        assert_eq!(reply["result"]["core"], json!("rust"));
        assert_eq!(reply["result"]["protocol_version"], json!(1));
    }

    #[test]
    fn refuses_unknown_requests_other_versions_and_unsupported_requests() {
        let mut core = Core::new("0.0.0");
        let environment = &mut FixedEnvironment::new();
        let unknown = core.handle_message(&request(2, "no.such.request", json!({})), environment);
        assert_eq!(
            response(&unknown)["error"]["code"],
            json!("invalid_request")
        );
        let mut other_version = request(3, "hello", json!({}));
        other_version["v"] = json!(2);
        let other_version = core.handle_message(&other_version, environment);
        assert_eq!(
            response(&other_version)["error"]["message"],
            json!("Protocol version 2 is not supported; this core speaks 1")
        );
        let unsupported = core.handle_message(&request(4, "dbml.get", json!({})), environment);
        assert_eq!(
            response(&unsupported)["error"]["code"],
            json!("unsupported")
        );
        let no_payload = core.handle_message(
            &json!({ "v": 1, "id": 5, "type": "hello", "payload": [] }),
            environment,
        );
        assert_eq!(
            response(&no_payload)["error"]["message"],
            json!("hello needs a payload object")
        );
    }

    #[test]
    fn a_message_without_an_id_is_logged() {
        let mut core = Core::new("0.0.0");
        let messages = core.handle_message(&json!("hello"), &mut FixedEnvironment::new());
        assert_eq!(messages[0]["event"], json!("log"));
    }

    #[test]
    fn new_announces_history_dirty_and_issues_before_its_response() {
        let mut core = Core::new("1.2.3");
        let environment = &mut FixedEnvironment::new();
        let messages = core.handle_message(
            &request(6, "new", json!({ "name": "Shop", "dialect": "sqlite" })),
            environment,
        );
        let events: Vec<&Value> = messages.iter().map(|message| &message["event"]).collect();
        assert_eq!(
            events,
            [
                &json!("history"),
                &json!("dirty"),
                &json!("issues"),
                &Value::Null
            ]
        );
        assert_eq!(
            messages[1]["payload"],
            json!({ "dirty": false, "since_revision": 0 })
        );
        let document_id = response(&messages)["result"]["document_id"].clone();
        let expected_id = new_uuid_v7(1_797_067_805_007, std::array::from_fn(|index| index as u8));
        assert_eq!(document_id, json!(expected_id));
    }
}
