//! The core's entry point (`09-core-interface.md`): one JSON request in, the events it announced
//! and its response out, in the order they happen, as the TypeScript core posts them
//! (`ts-core/index.ts`). The core does no I/O: the caller reads and writes the messages (the
//! native harness over standard input and output, the WASM build in a Web Worker) and passes the
//! time and random bytes in through `CoreEnvironment`.

use serde_json::{Map, Value, json};

use crate::editing::EDITING_REQUESTS;
use crate::export::EXPORT_REQUESTS;
use crate::ids::new_uuid_v7;
#[cfg(feature = "import")]
use crate::import::IMPORT_REQUESTS;
use crate::jobs::SliceOutcome;
use crate::protocol::{
    CoreFailure, ErrorCode, LogEvent, LogLevel, PROTOCOL_VERSION, REQUEST_TYPES, core_capabilities,
    event_message, failure_message, javascript_text, success_message,
};
use crate::session::{CoreState, SESSION_REQUESTS};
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
        .chain(VALIDATION_REQUESTS);
    #[cfg(feature = "import")]
    let requests = requests.chain(IMPORT_REQUESTS);
    requests.chain(EXPORT_REQUESTS).chain(TOOL_REQUESTS)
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

    /// Whether a job is running, so the caller should call [`Core::run_pending_work`] whenever
    /// no message is waiting.
    pub fn has_pending_work(&self) -> bool {
        !self.state.jobs.is_empty()
    }

    /// Advances the oldest running job by one slice of about 20 ms (the caller's clock through
    /// `environment`) and returns the messages it caused: a `progress` event, or, when the job
    /// ends, its last `progress` event and the response to the request that started it. Returns
    /// nothing when no job is running. The native harness calls it between messages; the WASM
    /// build will call it from the worker's event loop.
    pub fn run_pending_work(&mut self, environment: &mut dyn CoreEnvironment) -> Vec<Value> {
        if self.state.jobs.is_empty() {
            return Vec::new();
        }
        let mut job = self.state.jobs.remove(0);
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

    #[cfg(not(feature = "import"))]
    #[test]
    fn import_requests_are_unsupported_without_the_import_feature() {
        let mut core = Core::new("0.0.0");
        let messages = core.handle_message(
            &request(7, "import.parse", json!({ "bytes": { "$bytes": [] } })),
            &mut FixedEnvironment::new(),
        );
        assert_eq!(response(&messages)["error"]["code"], json!("unsupported"));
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
