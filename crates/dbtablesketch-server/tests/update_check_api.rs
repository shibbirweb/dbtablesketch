//! The update check's API (SV-08.2, SV-08.3, SV-08.5, SV-08.7, SV-08.8) over the real router and
//! a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a
//! fixed clock and the recording release source, so no test reaches GitHub and none sleeps.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::extract::FromRef;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::update_check::build::{BuildChannel, RunningBuild};
use dbtablesketch_server::features::update_check::service::{UpdateCheckService, UpdateCheckState};
use dbtablesketch_server::features::update_check::source::ReleaseSourceProblem;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, RecordingReleaseSource, TestDatabase, fixed_now,
    published_release, stable_build, test_database, valid_password,
};

/// The update check path.
const UPDATE_CHECK_PATH: &str = "/api/instance/update-check";

/// The instance settings path, where the admin picks the mode.
const SETTINGS_PATH: &str = "/api/instance/settings";

/// The member the tests add beside the admin.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The member's user id.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// [`fixed_now`] as the API writes it.
const FIXED_NOW_TEXT: &str = "2026-12-13T09:30:00Z";

/// A server over a fresh app database with a signed-in admin and a signed-in member, the
/// recording release source and the update check's state kept across requests.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    release_source: Arc<RecordingReleaseSource>,
    running_build: RunningBuild,
    update_check: Arc<UpdateCheckState>,
    admin_token: String,
    member_token: String,
}

impl TestServer {
    async fn start(
        test_name: &str,
        release_source: RecordingReleaseSource,
        running_build: RunningBuild,
    ) -> Self {
        let mut server = Self {
            database: test_database(&format!("update-check-api-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            release_source: Arc::new(release_source),
            running_build,
            update_check: Arc::new(UpdateCheckState::default()),
            admin_token: String::new(),
            member_token: String::new(),
        };
        server.admin_token = server.set_up_admin().await;
        server.member_token = server.add_signed_in_member().await;
        server
    }

    /// A stable `0.2.0` server whose release source lists `v0.2.1`.
    async fn start_stable(test_name: &str) -> Self {
        Self::start(
            test_name,
            RecordingReleaseSource::answering(Ok(vec![published_release("v0.2.1")])),
            stable_build("0.2.0"),
        )
        .await
    }

    /// A new state over the database as it is open now, sharing the update check's state.
    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            release_source: self.release_source.clone(),
            running_build: self.running_build.clone(),
            update_check: self.update_check.clone(),
            ..self.database.state()
        }
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
        session_token: Option<&str>,
    ) -> Response {
        build_router(self.state())
            .oneshot(api_request(method, path, body, session_token))
            .await
            .expect("the router always answers")
    }

    /// Sets the instance up and answers the admin's session token.
    async fn set_up_admin(&self) -> String {
        let body = json!({
            "name": "Ada Lovelace",
            "email": "ada@example.com",
            "password": valid_password(),
        });
        let response = self
            .send(
                Method::POST,
                "/api/setup",
                Some(body.to_string().into_bytes()),
                None,
            )
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
        session_token(&response)
    }

    /// Stores a member straight in the table, signs them in and answers their session token.
    async fn add_signed_in_member(&self) -> String {
        let password_hash = self
            .password_hasher
            .hash(&valid_password())
            .expect("the fake hasher hashes");
        self.database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Grace Hopper', ?, ?, 'member', ?, ?)",
                &[
                    MEMBER_USER_ID,
                    MEMBER_EMAIL,
                    &password_hash,
                    FIXED_NOW_TEXT,
                    FIXED_NOW_TEXT,
                ],
            )
            .await;
        let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() });
        let response = self
            .send(
                Method::POST,
                "/api/auth/sign-in",
                Some(body.to_string().into_bytes()),
                None,
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        session_token(&response)
    }

    /// The admin picks the update check mode.
    async fn set_mode(&self, mode: &str) {
        let body = json!({ "update_check": mode });
        let response = self
            .send(
                Method::PUT,
                SETTINGS_PATH,
                Some(body.to_string().into_bytes()),
                Some(&self.admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
    }

    /// `GET /api/instance/update-check` with the session given.
    async fn read_update_check(&self, session_token: Option<&str>) -> Response {
        self.send(Method::GET, UPDATE_CHECK_PATH, None, session_token)
            .await
    }

    /// `POST /api/instance/update-check` (Check for updates) with the session given.
    async fn check_for_updates(&self, session_token: Option<&str>) -> Response {
        self.send(Method::POST, UPDATE_CHECK_PATH, None, session_token)
            .await
    }

    /// The admin's `GET`, checked to answer 200.
    async fn admin_reads(&self) -> Value {
        let response = self.read_update_check(Some(&self.admin_token)).await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await
    }

    /// The admin's Check for updates, checked to answer 200.
    async fn admin_checks(&self) -> Value {
        let response = self.check_for_updates(Some(&self.admin_token)).await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await
    }

    /// The daily check, as part 4's task runs it.
    async fn daily_check(&self) {
        UpdateCheckService::from_ref(&self.state())
            .check_if_due()
            .await
            .expect("the daily check reads the settings");
    }

    /// Moves the clock to this long after [`fixed_now`].
    fn move_clock_to(&self, after_fixed_now: Duration) {
        self.clock.set(fixed_now() + after_fixed_now);
    }

    fn request_count(&self) -> usize {
        self.release_source.request_count()
    }
}

/// An API request, signed in when a session token is given.
fn api_request(
    method: Method,
    path: &str,
    body: Option<Vec<u8>>,
    session_token: Option<&str>,
) -> Request<Body> {
    let mut request = Request::builder().method(method).uri(path);
    if let Some(session_token) = session_token {
        request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
    }
    match body {
        Some(body) => request
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(body)),
        None => request.body(Body::empty()),
    }
    .expect("the request is valid")
}

/// The session token in the answer's `Set-Cookie`.
fn session_token(response: &Response) -> String {
    response
        .headers()
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .find_map(|value| value.strip_prefix("dbtablesketch_session="))
        .and_then(|rest| rest.split(';').next())
        .expect("the answer sets the session cookie")
        .to_owned()
}

async fn body_json(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

/// Checks an answer is the error with this status and code.
async fn assert_error(response: Response, status: StatusCode, code: &str, case: &str) {
    assert_eq!(response.status(), status, "{case}");
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], code, "{case}");
}

/// The answer a stable `0.2.0` server gives when `v0.2.1` was offered at `checked_at`.
fn newer_release_answer(mode: &str, checked_at: &str) -> Value {
    json!({
        "mode": mode,
        "running_version": "0.2.0",
        "channel": "stable",
        "install_method": "binary",
        "result": {
            "kind": "newer_release",
            "checked_at": checked_at,
            "version": "0.2.1",
            "published_at": FIXED_NOW_TEXT,
            "notes": "Notes for v0.2.1.",
            "url": "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.2.1",
        },
    })
}

// AC: SV-08.2
#[tokio::test]
async fn sv_08_2_the_off_mode_never_asks() {
    let server = TestServer::start_stable("off").await;

    server.move_clock_to(Duration::days(3));
    let read_answer = server.admin_reads().await;
    let check_answer = server.admin_checks().await;
    server.daily_check().await;

    let off_answer = json!({
        "mode": "off",
        "running_version": "0.2.0",
        "channel": "stable",
        "install_method": "binary",
        "result": null,
    });
    assert_eq!(read_answer, off_answer);
    assert_eq!(check_answer, off_answer);
    assert_eq!(server.request_count(), 0);
}

// AC: SV-08.3
#[tokio::test]
async fn sv_08_3_a_check_is_answered_from_the_cache_for_24_hours() {
    let server = TestServer::start_stable("cache").await;
    server.set_mode("manual").await;
    assert_eq!(
        server.admin_reads().await["result"],
        Value::Null,
        "no result before the first check"
    );

    let first_answer = server.admin_checks().await;
    assert_eq!(first_answer, newer_release_answer("manual", FIXED_NOW_TEXT));
    assert_eq!(server.request_count(), 1);

    server.move_clock_to(Duration::hours(23));
    assert_eq!(server.admin_checks().await, first_answer);
    assert_eq!(server.admin_reads().await, first_answer);
    assert_eq!(server.request_count(), 1, "no request within 24 hours");

    server.move_clock_to(Duration::hours(25));
    let later_answer = server.admin_checks().await;
    assert_eq!(server.request_count(), 2, "a new request after 24 hours");
    assert_eq!(
        later_answer,
        newer_release_answer("manual", "2026-12-14T10:30:00Z")
    );
}

// AC: SV-08.7
#[tokio::test]
async fn sv_08_7_a_failure_is_answered_and_only_a_click_asks_again() {
    for (case_index, problem) in [
        ReleaseSourceProblem::Status(403),
        ReleaseSourceProblem::Status(429),
        ReleaseSourceProblem::Unreachable,
        ReleaseSourceProblem::InvalidAnswer,
    ]
    .into_iter()
    .enumerate()
    {
        let release_source = RecordingReleaseSource::answering_in_order(vec![
            Err(problem),
            Ok(vec![published_release("v0.2.1")]),
        ]);
        let server = TestServer::start(
            &format!("failure-{case_index}"),
            release_source,
            stable_build("0.2.0"),
        )
        .await;
        server.set_mode("daily").await;
        let failed_answer = json!({
            "mode": "daily",
            "running_version": "0.2.0",
            "channel": "stable",
            "install_method": "binary",
            "result": { "kind": "failed", "checked_at": FIXED_NOW_TEXT },
        });

        assert_eq!(server.admin_checks().await, failed_answer, "{problem}");
        assert_eq!(server.admin_reads().await, failed_answer, "{problem}");
        server.move_clock_to(Duration::hours(23));
        server.daily_check().await;
        assert_eq!(server.admin_reads().await, failed_answer, "{problem}");
        assert_eq!(
            server.request_count(),
            1,
            "one request in the 23 hours after a failure: {problem}"
        );

        let click_answer = server.admin_checks().await;
        assert_eq!(server.request_count(), 2, "a click asks again: {problem}");
        assert_eq!(
            click_answer,
            newer_release_answer("daily", "2026-12-14T08:30:00Z"),
            "{problem}"
        );
    }
}

// AC: SV-08.8
#[tokio::test]
async fn sv_08_8_only_the_admin_sees_the_update_check() {
    let server = TestServer::start_stable("admin-only").await;
    server.set_mode("manual").await;

    assert_error(
        server.read_update_check(Some(&server.member_token)).await,
        StatusCode::FORBIDDEN,
        "forbidden",
        "a member's read",
    )
    .await;
    assert_error(
        server.check_for_updates(Some(&server.member_token)).await,
        StatusCode::FORBIDDEN,
        "forbidden",
        "a member's check",
    )
    .await;
    assert_error(
        server.read_update_check(None).await,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "a signed-out read",
    )
    .await;
    assert_error(
        server.check_for_updates(None).await,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "a signed-out check",
    )
    .await;
    assert_eq!(server.request_count(), 0, "nobody but the admin asks");

    server.admin_checks().await;
    assert_eq!(server.request_count(), 1, "the admin's check asks");
}

// AC: SV-08.5
#[tokio::test]
async fn sv_08_5_a_development_build_never_asks() {
    let development_build = RunningBuild {
        version: Some("0.2.0".parse().expect("a release version")),
        channel: BuildChannel::Dev,
        commit: None,
        release_tag: None,
    };
    let server = TestServer::start(
        "development-build",
        RecordingReleaseSource::answering(Ok(vec![published_release("v0.2.1")])),
        development_build,
    )
    .await;
    server.set_mode("daily").await;

    let check_answer = server.admin_checks().await;
    server.daily_check().await;
    let read_answer = server.admin_reads().await;

    let development_answer = json!({
        "mode": "daily",
        "running_version": "0.2.0",
        "channel": "dev",
        "install_method": "binary",
        "result": { "kind": "development_build" },
    });
    assert_eq!(check_answer, development_answer);
    assert_eq!(read_answer, development_answer);
    assert_eq!(server.request_count(), 0);
}
