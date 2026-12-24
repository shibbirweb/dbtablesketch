//! The instance settings (SV-05.2 to SV-05.5) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and the counting
//! hasher: only the admin reads and changes them, a refused change saves nothing, a saved value
//! survives a restart and sign-up is off on a new instance. No assertion message prints a token
//! or a user id.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{CountingPasswordHasher, FixedClock, TestDatabase, test_database, valid_password};

/// The settings a new instance answers with (SV-05.5, SV-08.1).
fn new_instance_settings() -> Value {
    json!({
        "sign_up_open": false,
        "playground_open": true,
        "playground_table_cap": null,
        "snapshot_expiry": false,
        "update_check": "off",
    })
}

/// The member the tests add beside the admin.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The member's user id.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// The settings path.
const SETTINGS_PATH: &str = "/api/instance/settings";

/// A server over a fresh app database with a signed-in admin and a signed-in member.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    admin_token: String,
    member_token: String,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("instance-settings-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            admin_token: String::new(),
            member_token: String::new(),
        };
        server.admin_token = server.set_up_admin().await;
        server.member_token = server.add_signed_in_member().await;
        server
    }

    /// A new state over the database as it is open now, as a start of the server builds.
    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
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

    /// Stores a member straight in the table, since no endpoint creates one until sign-up, signs
    /// them in and answers their session token.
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
                    "2026-12-16T09:30:00Z",
                    "2026-12-16T09:30:00Z",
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

    /// `GET /api/instance/settings` with the session given.
    async fn read_settings(&self, session_token: Option<&str>) -> Response {
        self.send(Method::GET, SETTINGS_PATH, None, session_token)
            .await
    }

    /// `PUT /api/instance/settings` with the body and session given.
    async fn save_settings(&self, body: Value, session_token: Option<&str>) -> Response {
        self.send(
            Method::PUT,
            SETTINGS_PATH,
            Some(body.to_string().into_bytes()),
            session_token,
        )
        .await
    }

    /// The admin's settings, checked to answer 200.
    async fn admin_settings(&self) -> Value {
        let response = self.read_settings(Some(&self.admin_token)).await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await
    }

    /// How many instance settings rows are stored.
    async fn stored_setting_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM instance_settings", &[])
            .await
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
async fn assert_error(response: Response, status: StatusCode, code: &str, case: &str) -> Value {
    assert_eq!(response.status(), status, "{case}");
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], code, "{case}");
    body
}

// AC: SV-05.2
#[tokio::test]
async fn sv_05_2_a_member_is_forbidden_and_a_signed_out_request_is_unauthenticated() {
    let server = TestServer::start("forbidden").await;

    let member_read = server.read_settings(Some(&server.member_token)).await;
    let member_read_body = assert_error(
        member_read,
        StatusCode::FORBIDDEN,
        "forbidden",
        "a member's read",
    )
    .await;
    assert_eq!(
        member_read_body["error"]["message"],
        "Only the instance admin can do this."
    );

    for (body, case) in [
        (json!({ "sign_up_open": true }), "a member's valid save"),
        (json!({ "colour": "blue" }), "a member's invalid save"),
    ] {
        let response = server.save_settings(body, Some(&server.member_token)).await;
        assert_error(response, StatusCode::FORBIDDEN, "forbidden", case).await;
    }
    assert_eq!(server.stored_setting_count().await, 0);
    assert_eq!(server.admin_settings().await, new_instance_settings());

    let signed_out_read = server.read_settings(None).await;
    assert_error(
        signed_out_read,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "a signed-out read",
    )
    .await;
    let signed_out_save = server
        .save_settings(json!({ "sign_up_open": true }), None)
        .await;
    assert_error(
        signed_out_save,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "a signed-out save",
    )
    .await;
    assert_eq!(server.stored_setting_count().await, 0);
}

// AC: SV-05.3
#[tokio::test]
async fn sv_05_3_an_unknown_key_or_a_bad_value_answers_422_and_saves_nothing() {
    let server = TestServer::start("refused").await;

    let cases = [
        (
            json!({ "colour": "blue" }),
            "colour",
            "unknown_setting",
            "an unknown key",
        ),
        (
            json!({ "sign_up_open": "yes" }),
            "sign_up_open",
            "setting_boolean_required",
            "a text sign_up_open",
        ),
        (
            json!({ "playground_open": 1 }),
            "playground_open",
            "setting_boolean_required",
            "a number playground_open",
        ),
        (
            json!({ "snapshot_expiry": "on" }),
            "snapshot_expiry",
            "setting_boolean_required",
            "a text snapshot_expiry",
        ),
        (
            json!({ "update_check": "hourly" }),
            "update_check",
            "update_check_invalid",
            "an hourly update_check",
        ),
        (
            json!({ "update_check": 1 }),
            "update_check",
            "update_check_invalid",
            "a number update_check",
        ),
    ];
    for (body, field, field_code, case) in cases {
        let response = server.save_settings(body, Some(&server.admin_token)).await;
        let answer = assert_error(
            response,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
            case,
        )
        .await;
        let fields = answer["error"]["fields"]
            .as_object()
            .expect("the answer lists the fields");
        assert_eq!(fields.len(), 1, "{case}");
        assert_eq!(fields[field]["code"], field_code, "{case}");
    }

    let mixed = server
        .save_settings(
            json!({ "sign_up_open": true, "update_check": "hourly", "colour": "blue" }),
            Some(&server.admin_token),
        )
        .await;
    let mixed_answer = assert_error(
        mixed,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "a good value with bad ones",
    )
    .await;
    let mut refused_keys: Vec<&String> = mixed_answer["error"]["fields"]
        .as_object()
        .expect("the answer lists the fields")
        .keys()
        .collect();
    refused_keys.sort_unstable();
    assert_eq!(refused_keys, ["colour", "update_check"]);

    let not_an_object = server
        .save_settings(json!(["sign_up_open"]), Some(&server.admin_token))
        .await;
    assert_error(
        not_an_object,
        StatusCode::BAD_REQUEST,
        "invalid_json",
        "a body that is not an object",
    )
    .await;

    assert_eq!(server.stored_setting_count().await, 0);
    assert_eq!(server.admin_settings().await, new_instance_settings());
}

// AC: SV-05.4
#[tokio::test]
async fn sv_05_4_a_saved_setting_survives_a_restart() {
    let mut server = TestServer::start("restart").await;
    let response = server
        .save_settings(
            json!({ "sign_up_open": true, "update_check": "daily" }),
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    let saved = json!({
        "sign_up_open": true,
        "playground_open": true,
        "playground_table_cap": null,
        "snapshot_expiry": false,
        "update_check": "daily",
    });
    assert_eq!(body_json(response).await, saved);

    server.database.reopen().await;

    assert_eq!(server.admin_settings().await, saved);
    assert_eq!(server.stored_setting_count().await, 2);
}

// AC: SV-05.5
#[tokio::test]
async fn sv_05_5_sign_up_is_off_on_a_new_instance_and_the_admin_turns_it_on() {
    let server = TestServer::start("sign-up-open").await;
    assert_eq!(server.admin_settings().await, new_instance_settings());

    let response = server
        .save_settings(json!({ "sign_up_open": true }), Some(&server.admin_token))
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    let expected = json!({
        "sign_up_open": true,
        "playground_open": true,
        "playground_table_cap": null,
        "snapshot_expiry": false,
        "update_check": "off",
    });
    assert_eq!(body_json(response).await, expected);
    assert_eq!(server.admin_settings().await, expected);

    let empty_change = server
        .save_settings(json!({}), Some(&server.admin_token))
        .await;
    assert_eq!(empty_change.status(), StatusCode::OK);
    assert_eq!(body_json(empty_change).await, expected);
}
