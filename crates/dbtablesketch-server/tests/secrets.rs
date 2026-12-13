//! Secrets stay out of answers and logs (SV-04.6): setup, sign-in, a failed sign-in and the rest
//! of the session endpoints run over the real router, a real SQLite file and the argon2id hasher,
//! with every log line at `trace` captured from every thread. No response body and no log line
//! may hold the password, its hash, a session token or the setup token. No assertion message
//! prints a secret: a failure names which secret and where.

mod common;

use std::io::{self, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel, Settings};
use dbtablesketch_server::features::auth::cookie::SESSION_COOKIE_NAME;
use dbtablesketch_server::features::auth::setup_service::SetupToken;
use dbtablesketch_server::infrastructure::db::{SqliteDatabase, open_sqlite_database};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::json;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

use common::{fixture_assets, fresh_data_folder, test_password, test_setup_token, valid_password};

/// Every log line written while the test runs, from any thread.
#[derive(Clone, Default)]
struct CapturedLogs {
    bytes: Arc<Mutex<Vec<u8>>>,
}

impl CapturedLogs {
    fn text(&self) -> String {
        let bytes = self.bytes.lock().expect("the log buffer is not poisoned");
        String::from_utf8_lossy(&bytes).into_owned()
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

/// A server over a fresh SQLite file with the argon2id hasher and a setup token, which keeps
/// every answer's body.
struct TestServer {
    database: SqliteDatabase,
    state: AppState,
    bodies: Mutex<Vec<String>>,
}

impl TestServer {
    async fn start(setup_token: &str) -> Self {
        let settings = Settings {
            host: IpAddr::V4(Ipv4Addr::LOCALHOST),
            port: 8080,
            public_url: None,
            setup_token: None,
            trust_proxy: false,
            data_dir: fresh_data_folder("secrets"),
            database_url: None,
            database_connect_seconds: 30,
            log_format: LogFormat::Text,
            log_level: LogLevel::Trace,
        };
        let database = open_sqlite_database(&settings)
            .await
            .expect("the app database opens");
        let state = AppState::with_database(fixture_assets(), database.clone())
            .with_setup_token(Some(SetupToken::new(setup_token)));
        Self {
            database,
            state,
            bodies: Mutex::new(Vec::new()),
        }
    }

    /// Sends a request with a raw body and keeps the answer's body.
    async fn send(
        &self,
        method: &str,
        path: &str,
        body: Option<String>,
        session_token: Option<&str>,
    ) -> (StatusCode, Option<String>) {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("{SESSION_COOKIE_NAME}={session_token}"));
        }
        let mut request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body)),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        request.extensions_mut().insert(ConnectInfo(SocketAddr::new(
            IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10)),
            51_000,
        )));
        let response = build_router(self.state.clone())
            .oneshot(request)
            .await
            .expect("the router always answers");
        let status = response.status();
        let session_token = session_token_of(&response);
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("the body is readable")
            .to_bytes();
        self.bodies
            .lock()
            .expect("the bodies lock is not poisoned")
            .push(String::from_utf8_lossy(&bytes).into_owned());
        (status, session_token)
    }

    async fn stored_password_hash(&self) -> String {
        sqlx::query_scalar("SELECT password_hash FROM users")
            .fetch_one(self.database.writer())
            .await
            .expect("the admin is stored")
    }
}

/// The token of the answer's session cookie, when it sets one with a value.
fn session_token_of(response: &Response) -> Option<String> {
    let set_cookie = response.headers().get(SET_COOKIE)?.to_str().ok()?;
    let (_, token) = set_cookie.split(';').next()?.split_once('=')?;
    (!token.is_empty()).then(|| token.to_owned())
}

/// Fails, naming the secret and where it was found, without printing it.
fn assert_nowhere(what_is_checked: &str, secret: &str, bodies: &[String], logs: &str) {
    assert!(!secret.is_empty(), "{what_is_checked} is not empty");
    for (answer_number, body) in bodies.iter().enumerate() {
        assert!(
            !body.contains(secret),
            "answer {answer_number}'s body holds the {what_is_checked}"
        );
    }
    for (line_number, line) in logs.lines().enumerate() {
        assert!(
            !line.contains(secret),
            "log line {line_number} holds the {what_is_checked}"
        );
    }
}

// AC: SV-04.6
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn no_answer_or_log_line_holds_a_password_its_hash_or_a_token() {
    let captured_logs = CapturedLogs::default();
    // The only test in this binary, so it owns the process-wide subscriber, which also sees the
    // blocking threads that hash and the database's threads.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        captured_logs.clone(),
    ))
    .expect("the test's subscriber is the first");

    let setup_token = test_setup_token("setup-secret-");
    let server = TestServer::start(&setup_token).await;
    let password = valid_password();
    let wrong_password = test_password("wrong horse ", 2);
    let email = "ada@example.com";

    let wrong_token_setup = json!({
        "setup_token": test_setup_token("not-the-token-"),
        "name": "Ada Lovelace", "email": email, "password": password,
    });
    let (status, _) = server
        .send(
            "POST",
            "/api/setup",
            Some(wrong_token_setup.to_string()),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let broken_json = format!(r#"{{"email":"{email}","password":"{password}""#);
    let (status, _) = server
        .send("POST", "/api/setup", Some(broken_json.clone()), None)
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let setup = json!({
        "setup_token": setup_token,
        "name": "Ada Lovelace", "email": email, "password": password,
    });
    let (status, setup_session_token) = server
        .send("POST", "/api/setup", Some(setup.to_string()), None)
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let setup_session_token = setup_session_token.expect("setup signs the admin in");

    let sign_in = json!({ "email": email, "password": password });
    let (status, sign_in_session_token) = server
        .send("POST", "/api/auth/sign-in", Some(sign_in.to_string()), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    let sign_in_session_token = sign_in_session_token.expect("sign-in sets the cookie");

    let failed_sign_in = json!({ "email": email, "password": wrong_password });
    let (status, _) = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(failed_sign_in.to_string()),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let unknown_email = json!({ "email": "nobody@example.com", "password": wrong_password });
    let (status, _) = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(unknown_email.to_string()),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _) = server
        .send("POST", "/api/auth/sign-in", Some(broken_json), None)
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = server
        .send(
            "GET",
            "/api/auth/session",
            None,
            Some(&sign_in_session_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = server
        .send(
            "POST",
            "/api/auth/sign-out",
            None,
            Some(&sign_in_session_token),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = server
        .send(
            "POST",
            "/api/auth/sign-out-everywhere",
            None,
            Some(&setup_session_token),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let password_hash = server.stored_password_hash().await;
    assert!(
        password_hash.starts_with("$argon2id$"),
        "the stored value is an argon2id PHC string"
    );
    let hash_digest = password_hash
        .rsplit('$')
        .next()
        .expect("the PHC string ends with the digest");
    let logs = captured_logs.text();
    let bodies = server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .clone();

    assert_eq!(bodies.len(), 10, "every answer's body is kept");
    assert!(
        logs.lines()
            .filter(|line| line.contains(REQUEST_LOG_TARGET))
            .count()
            >= 10,
        "the capture sees the request lines"
    );
    assert!(
        logs.contains("TRACE") || logs.contains("DEBUG"),
        "the capture runs below info"
    );
    assert_nowhere("password", &password, &bodies, &logs);
    assert_nowhere("wrong password", &wrong_password, &bodies, &logs);
    assert_nowhere("password hash", &password_hash, &bodies, &logs);
    assert_nowhere("password hash digest", hash_digest, &bodies, &logs);
    assert_nowhere("setup session token", &setup_session_token, &bodies, &logs);
    assert_nowhere(
        "sign-in session token",
        &sign_in_session_token,
        &bodies,
        &logs,
    );
    assert_nowhere("setup token", &setup_token, &bodies, &logs);
}
