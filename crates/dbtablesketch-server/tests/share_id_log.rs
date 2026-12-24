//! Share ids stay out of the log (decision D21): whoever has one can read the diagram. The one test
//! has a binary to itself, since a test beside it that logs without a subscriber can turn the
//! request line off for the whole process.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::log_subscriber;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

use common::{
    FixedClock, SignedInSessionRepository, fixture_assets, fixture_session_cookie, test_database,
};

/// Log output the test owns: every write lands in one shared buffer.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    fn text(&self) -> String {
        let bytes = self.0.lock().expect("the log buffer is not poisoned");
        String::from_utf8(bytes.clone()).expect("the log is Unicode")
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0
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

/// Sends a request as the signed-in fixture user.
async fn send(state: &AppState, method: Method, path: &str, body: &'static str) -> Response {
    let request = Request::builder()
        .method(method)
        .uri(path)
        .header(COOKIE, fixture_session_cookie())
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(body))
        .expect("the request is valid");
    build_router(state.clone())
        .oneshot(request)
        .await
        .expect("the router always answers")
}

/// The share id a visibility or share link request answered.
async fn share_id_of(response: Response) -> String {
    assert_eq!(response.status(), StatusCode::OK);
    let body = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    let answer: Value = serde_json::from_slice(&body).expect("the body is JSON");
    answer["share_id"]
        .as_str()
        .expect("a public diagram has a share id")
        .to_owned()
}

// AC: SH-01.2
#[tokio::test]
async fn no_log_line_holds_a_share_id() {
    let database = test_database("share-id-log").await;
    database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('fixture-user', 'Fixture Admin', 'admin@example.com', 'not-a-hash', 'admin', \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES ('diagram', 'fixture-user', 1, '{}', 'Shop', '', 'postgresql', 0, \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[],
        )
        .await;
    let state = AppState {
        assets: fixture_assets(),
        clock: Arc::new(FixedClock::default()),
        sessions: Arc::new(SignedInSessionRepository),
        ..database.state()
    };
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Trace, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    let made_public = send(
        &state,
        Method::PUT,
        "/api/diagrams/diagram/visibility",
        r#"{"visibility":"public"}"#,
    )
    .await;
    let first_share_id = share_id_of(made_public).await;
    let new_link = send(&state, Method::POST, "/api/diagrams/diagram/share-link", "").await;
    let new_share_id = share_id_of(new_link).await;
    let shared = send(
        &state,
        Method::GET,
        &format!("/api/shared/{new_share_id}"),
        "",
    )
    .await;
    assert_eq!(shared.status(), StatusCode::OK);
    for path in [
        format!("/api/shared/{first_share_id}"),
        format!("/api/shared/{new_share_id}/unknown"),
        format!("/s/{new_share_id}"),
        format!("/s/{new_share_id}/docs"),
        format!("/embed/{new_share_id}"),
    ] {
        send(&state, Method::GET, &path, "").await;
    }

    let log_text = captured_logs.text();
    for share_id in [&first_share_id, &new_share_id] {
        assert!(!log_text.contains(share_id), "a log line has a share id");
    }
    for logged_path in [
        "path=/api/diagrams/diagram/visibility ",
        "path=/api/shared/*** ",
        "path=/api/shared/***/unknown ",
        "path=/s/*** ",
        "path=/s/***/docs ",
        "path=/embed/*** ",
    ] {
        assert!(log_text.contains(logged_path), "`{logged_path}` is logged");
    }
}
