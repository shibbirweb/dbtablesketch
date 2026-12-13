//! The router's API errors, security headers and request lines (SV-01.2, SV-01.10 to SV-01.12),
//! run on the real router with a test state.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use axum::response::Response;
use axum::routing::get;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::error::{AppError, INTERNAL_ERROR_MESSAGE};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, with_common_layers};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

/// The cause of the test handler's failure, which must reach the log and never the body.
const FAILURE_CAUSE: &str = "the test port lost its connection";

/// Log output the test owns: every write lands in one shared buffer.
#[derive(Clone, Default)]
struct CapturedLogs {
    bytes: Arc<Mutex<Vec<u8>>>,
}

impl CapturedLogs {
    fn text(&self) -> String {
        let bytes = self.bytes.lock().expect("the log buffer is not poisoned");
        String::from_utf8(bytes.clone()).expect("the log is Unicode")
    }

    fn request_lines(&self) -> Vec<String> {
        self.text()
            .lines()
            .filter(|line| line.contains(REQUEST_LOG_TARGET))
            .map(str::to_owned)
            .collect()
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.bytes
            .lock()
            .expect("the log buffer is not poisoned")
            .extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl<'writer> MakeWriter<'writer> for CapturedLogs {
    type Writer = CapturedLogs;

    fn make_writer(&'writer self) -> Self::Writer {
        self.clone()
    }
}

fn test_state() -> AppState {
    common::fixture_state()
}

/// A router with one route that answers 200 and one whose port fails, under the common layers.
fn router_with_test_routes() -> Router {
    let test_routes = Router::new()
        .route("/api/test/ok", get(|| async { "ok" }))
        .route("/api/test/failing", get(failing_handler));
    with_common_layers(test_routes)
}

async fn failing_handler() -> Result<String, AppError> {
    Err(AppError::internal(io::Error::other(FAILURE_CAUSE)))
}

async fn send_get(router: Router, path: &str) -> Response {
    let request = Request::get(path)
        .body(Body::empty())
        .expect("the request is valid");
    router.oneshot(request).await.expect("the router answers")
}

async fn json_body(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is read")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

fn assert_security_headers(response: &Response) {
    let headers = response.headers();
    assert_eq!(
        headers
            .get(header::X_CONTENT_TYPE_OPTIONS)
            .map(|value| value.as_bytes()),
        Some(&b"nosniff"[..]),
        "X-Content-Type-Options on a {} answer",
        response.status()
    );
    assert_eq!(
        headers
            .get(header::REFERRER_POLICY)
            .map(|value| value.as_bytes()),
        Some(&b"strict-origin-when-cross-origin"[..]),
        "Referrer-Policy on a {} answer",
        response.status()
    );
}

// AC: SV-01.2
#[tokio::test]
async fn unknown_api_paths_answer_404_not_found_as_json() {
    for path in ["/api/nothing", "/api/diagrams/x/y", "/api"] {
        let response = send_get(build_router(test_state()), path).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
        assert_eq!(
            response
                .headers()
                .get(header::CONTENT_TYPE)
                .map(|value| value.as_bytes()),
            Some(&b"application/json"[..]),
            "{path}"
        );
        let body = json_body(response).await;
        assert_eq!(body["error"]["code"], "not_found", "{path}: {body}");
    }
}

// AC: SV-01.11
#[tokio::test]
async fn api_errors_answer_the_error_shape_with_a_stable_code() {
    let response = send_get(build_router(test_state()), "/api/nothing").await;
    let body = json_body(response).await;
    let object = body.as_object().expect("the body is an object");
    assert_eq!(object.len(), 1, "only `error`: {body}");
    let error = body["error"].as_object().expect("`error` is an object");
    assert_eq!(error.len(), 2, "only `code` and `message`: {body}");
    assert_eq!(error["code"], "not_found");
    assert_eq!(error["message"], "No API endpoint at /api/nothing");
}

// AC: SV-01.11
#[tokio::test]
async fn an_unexpected_failure_answers_500_internal_and_logs_its_cause() {
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    let response = send_get(router_with_test_routes(), "/api/test/failing").await;
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let body = json_body(response).await;
    assert_eq!(body["error"]["code"], "internal");
    assert_eq!(body["error"]["message"], INTERNAL_ERROR_MESSAGE);
    assert!(
        !body.to_string().contains(FAILURE_CAUSE),
        "the cause stays out of the body: {body}"
    );
    let logs = captured_logs.text();
    assert!(
        logs.lines()
            .any(|line| line.contains("ERROR") && line.contains(FAILURE_CAUSE)),
        "the log holds the cause: {logs}"
    );
}

// AC: SV-01.12
#[tokio::test]
async fn every_response_carries_the_security_headers() {
    let ok_response = send_get(router_with_test_routes(), "/api/test/ok").await;
    assert_eq!(ok_response.status(), StatusCode::OK);
    assert_security_headers(&ok_response);

    let failing_response = send_get(router_with_test_routes(), "/api/test/failing").await;
    assert_eq!(failing_response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert_security_headers(&failing_response);

    for path in ["/api/nothing", "/_app/immutable/missing.js"] {
        let not_found_response = send_get(build_router(test_state()), path).await;
        assert_eq!(not_found_response.status(), StatusCode::NOT_FOUND, "{path}");
        assert_security_headers(&not_found_response);
    }

    let redirect_response = send_get(build_router(test_state()), "/d/some-id").await;
    assert_eq!(redirect_response.status(), StatusCode::SEE_OTHER);
    assert_security_headers(&redirect_response);

    let page_request = Request::get("/d/some-id")
        .header(header::COOKIE, common::fixture_session_cookie())
        .body(Body::empty())
        .expect("the request is valid");
    let page_response = build_router(test_state())
        .oneshot(page_request)
        .await
        .expect("the router answers");
    assert_eq!(page_response.status(), StatusCode::OK);
    assert_security_headers(&page_response);
}

// AC: SV-01.10
#[tokio::test]
async fn each_request_logs_one_text_line_without_the_query_string() {
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(build_router(test_state()), "/api/nothing?token=secret").await;

    let request_lines = captured_logs.request_lines();
    assert_eq!(request_lines.len(), 1, "{}", captured_logs.text());
    let line = &request_lines[0];
    for expected in [
        "INFO",
        "method=GET",
        "path=/api/nothing",
        "status=404",
        "duration_ms=",
    ] {
        assert!(line.contains(expected), "`{expected}` in {line}");
    }
    assert!(!line.contains("secret"), "no query string in {line}");
    assert!(
        !captured_logs.text().contains("secret"),
        "no query string anywhere in the log"
    );
}

// AC: SV-01.10
#[tokio::test]
async fn the_json_format_logs_one_object_per_line() {
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Json, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(build_router(test_state()), "/api/nothing?token=secret").await;

    let log_text = captured_logs.text();
    let events: Vec<Value> = log_text
        .lines()
        .map(|line| serde_json::from_str(line).expect("every line is one JSON object"))
        .collect();
    let request_events: Vec<&Value> = events
        .iter()
        .filter(|event| event["target"] == REQUEST_LOG_TARGET)
        .collect();
    assert_eq!(request_events.len(), 1, "{log_text}");
    let request_event = request_events[0];
    assert_eq!(request_event["level"], "INFO");
    assert_eq!(request_event["method"], "GET");
    assert_eq!(request_event["path"], "/api/nothing");
    assert_eq!(request_event["status"], 404);
    assert!(
        request_event["duration_ms"].is_number(),
        "duration_ms is a number: {request_event}"
    );
    assert!(!log_text.contains("secret"), "no query string: {log_text}");
}

// AC: SV-01.10
#[tokio::test]
async fn the_warn_level_logs_no_request_line() {
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Warn, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(build_router(test_state()), "/api/nothing").await;

    assert!(
        captured_logs.request_lines().is_empty(),
        "{}",
        captured_logs.text()
    );
}
