//! `DELETE /api/account` (AC-02.2, AC-02.4, AC-02.5) over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and
//! the counting hasher: a member with the right password and their email typed out deletes their
//! account, diagrams and sessions and loses the cookie; a wrong password (counted as a failed
//! sign-in) or confirmation deletes nothing; the instance admin is refused. No assertion message
//! prints a token, a password or an email.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::sign_in_limit::{
    FAILED_SIGN_INS_PER_EMAIL, SignInLimiter,
};
use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramListFields, NewDiagram,
};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, TestDatabase, fixed_now, test_database, test_password,
    valid_password,
};

/// The account path.
const ACCOUNT_PATH: &str = "/api/account";

/// The admin's email.
const ADMIN_EMAIL: &str = "ada@example.com";

/// The member's email, the account the tests delete.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The member's id.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

/// The member's diagrams.
const MEMBER_DIAGRAM_IDS: [&str; 2] = [
    "0193b8a0-0000-7000-8000-0000000000a1",
    "0193b8a0-0000-7000-8000-0000000000a2",
];

/// The admin's diagram.
const ADMIN_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000b1";

/// The rows of the member and the admin, compared before and after a request.
#[derive(Debug, PartialEq, Eq)]
struct RowCounts {
    member: i64,
    member_sessions: i64,
    member_diagrams: i64,
    admin: i64,
    admin_sessions: i64,
    admin_diagrams: i64,
}

/// A server over a fresh app database with a signed-in admin, a member signed in from two
/// browsers, two diagrams of the member and one of the admin.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    /// One limiter for every request, as one running server has.
    sign_in_limiter: Arc<SignInLimiter>,
    admin_token: String,
    admin_user_id: String,
    /// The member's sessions in two browsers.
    member_tokens: [String; 2],
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("account-deletion-api-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            admin_token: String::new(),
            admin_user_id: String::new(),
            member_tokens: [String::new(), String::new()],
        };
        let body = json!({
            "name": "Ada Lovelace",
            "email": ADMIN_EMAIL,
            "password": valid_password(),
        });
        let response = server
            .send(Method::POST, "/api/setup", Some(body), None)
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
        server.admin_token = session_token(&response);
        server.admin_user_id = body_json(response).await["user"]["id"]
            .as_str()
            .expect("the user has an id")
            .to_owned();

        server.store_member().await;
        for browser in 0..server.member_tokens.len() {
            let response = server.sign_in(MEMBER_EMAIL, &valid_password()).await;
            assert_eq!(response.status(), StatusCode::OK, "the member signs in");
            server.member_tokens[browser] = session_token(&response);
        }
        for diagram_id in MEMBER_DIAGRAM_IDS {
            server.store_diagram(MEMBER_USER_ID, diagram_id).await;
        }
        let admin_user_id = server.admin_user_id.clone();
        server.store_diagram(&admin_user_id, ADMIN_DIAGRAM_ID).await;
        server
    }

    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            sign_in_limiter: self.sign_in_limiter.clone(),
            ..self.database.state()
        }
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Value>,
        session_token: Option<&str>,
    ) -> Response {
        build_router(self.state())
            .oneshot(api_request(method, path, body, session_token))
            .await
            .expect("the router always answers")
    }

    /// `DELETE /api/account` with this password and confirmation, in this session.
    async fn delete_account(
        &self,
        password: &str,
        confirmation: &str,
        session_token: &str,
    ) -> Response {
        let body = json!({ "password": password, "confirmation": confirmation });
        self.send(
            Method::DELETE,
            ACCOUNT_PATH,
            Some(body),
            Some(session_token),
        )
        .await
    }

    /// `POST /api/auth/sign-in` with this email and password.
    async fn sign_in(&self, email: &str, password: &str) -> Response {
        let body = json!({ "email": email, "password": password });
        self.send(Method::POST, "/api/auth/sign-in", Some(body), None)
            .await
    }

    /// Stores the member straight in the table.
    async fn store_member(&self) {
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
    }

    /// Stores a diagram of `owner_user_id` through the diagrams repository.
    async fn store_diagram(&self, owner_user_id: &str, diagram_id: &str) {
        let outcome = self
            .database
            .database
            .diagrams
            .create(NewDiagram {
                id: diagram_id.to_owned(),
                owner_user_id: owner_user_id.to_owned(),
                document: format!(
                    "{{\"format_version\":1,\"id\":\"{diagram_id}\",\"name\":\"Online shop\",\"tables\":[]}}"
                ),
                list_fields: DiagramListFields {
                    name: "Online shop".to_owned(),
                    description: String::new(),
                    dialect: "postgresql".to_owned(),
                    table_count: 0,
                },
                created_at: fixed_now(),
            })
            .await
            .expect("the diagram is stored");
        assert!(matches!(outcome, CreateOutcome::Created { .. }));
    }

    /// The member's and the admin's rows as stored now.
    async fn row_counts(&self) -> RowCounts {
        let admin_user_id = self.admin_user_id.as_str();
        RowCounts {
            member: self.user_count(MEMBER_USER_ID).await,
            member_sessions: self.session_count(MEMBER_USER_ID).await,
            member_diagrams: self.diagram_count(MEMBER_USER_ID).await,
            admin: self.user_count(admin_user_id).await,
            admin_sessions: self.session_count(admin_user_id).await,
            admin_diagrams: self.diagram_count(admin_user_id).await,
        }
    }

    async fn user_count(&self, user_id: &str) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM users WHERE id = ?", &[user_id])
            .await
    }

    async fn session_count(&self, user_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM sessions WHERE user_id = ?",
                &[user_id],
            )
            .await
    }

    async fn diagram_count(&self, user_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM diagrams WHERE owner_user_id = ?",
                &[user_id],
            )
            .await
    }
}

/// Every row of the set-up server: the member, two sessions and two diagrams; the admin, one
/// session and one diagram.
const ROWS_BEFORE_DELETION: RowCounts = RowCounts {
    member: 1,
    member_sessions: 2,
    member_diagrams: 2,
    admin: 1,
    admin_sessions: 1,
    admin_diagrams: 1,
};

/// The rows once the member's account is deleted: only the admin's stay.
const ROWS_AFTER_DELETION: RowCounts = RowCounts {
    member: 0,
    member_sessions: 0,
    member_diagrams: 0,
    admin: 1,
    admin_sessions: 1,
    admin_diagrams: 1,
};

/// An API request, signed in when a session token is given.
fn api_request(
    method: Method,
    path: &str,
    body: Option<Value>,
    session_token: Option<&str>,
) -> Request<Body> {
    let mut request = Request::builder().method(method).uri(path);
    if let Some(session_token) = session_token {
        request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
    }
    match body {
        Some(body) => request
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string())),
        None => request.body(Body::empty()),
    }
    .expect("the request is valid")
}

/// The session cookie values in the answer's `Set-Cookie` headers.
fn session_cookies(response: &Response) -> Vec<String> {
    response
        .headers()
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .filter(|value| value.starts_with("dbtablesketch_session="))
        .map(str::to_owned)
        .collect()
}

/// The session token in the answer's `Set-Cookie`.
fn session_token(response: &Response) -> String {
    session_cookies(response)
        .iter()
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

fn wrong_password() -> String {
    test_password("wrong horse ", 2)
}

/// An empty password, built at run time like the others.
fn empty_password() -> String {
    test_password("wrong horse ", 0)
}

// AC: AC-02.2
#[tokio::test]
async fn deleting_the_account_answers_204_clears_the_cookie_and_deletes_everything() {
    let server = TestServer::start("deleted").await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);

    let response = server
        .delete_account(
            &valid_password(),
            &format!(" {} ", MEMBER_EMAIL.to_uppercase()),
            &server.member_tokens[0],
        )
        .await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let cookies = session_cookies(&response);
    assert_eq!(cookies.len(), 1, "one session cookie is set");
    assert!(
        cookies[0].starts_with("dbtablesketch_session=;"),
        "the session cookie is emptied"
    );
    assert!(
        cookies[0].contains("Max-Age=0"),
        "the session cookie expires at once"
    );
    assert_eq!(server.row_counts().await, ROWS_AFTER_DELETION);
}

// AC: AC-02.2
#[tokio::test]
async fn a_wrong_password_or_confirmation_deletes_nothing() {
    let server = TestServer::start("refused").await;
    let member_token = server.member_tokens[0].as_str();

    let wrong_password_response = server
        .delete_account(&wrong_password(), MEMBER_EMAIL, member_token)
        .await;
    assert_eq!(
        wrong_password_response.status(),
        StatusCode::UNPROCESSABLE_ENTITY
    );
    let body = body_json(wrong_password_response).await;
    assert_eq!(body["error"]["code"], "wrong_password");
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);

    assert_error(
        server
            .delete_account(&empty_password(), MEMBER_EMAIL, member_token)
            .await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "wrong_password",
        "an empty password",
    )
    .await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);

    assert_error(
        server
            .delete_account(&valid_password(), ADMIN_EMAIL, member_token)
            .await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "confirmation_mismatch",
        "another account's email as the confirmation",
    )
    .await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);

    assert_error(
        server
            .send(Method::DELETE, ACCOUNT_PATH, None, Some(member_token))
            .await,
        StatusCode::BAD_REQUEST,
        "invalid_json",
        "no body",
    )
    .await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);
}

// AC: AC-02.2
#[tokio::test]
async fn wrong_delete_passwords_count_as_failed_sign_ins() {
    let server = TestServer::start("limit").await;
    let member_token = server.member_tokens[0].as_str();

    for attempt in 1..=FAILED_SIGN_INS_PER_EMAIL {
        assert_error(
            server
                .delete_account(&wrong_password(), MEMBER_EMAIL, member_token)
                .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "wrong_password",
            &format!("wrong password {attempt}"),
        )
        .await;
    }

    assert_error(
        server
            .delete_account(&valid_password(), MEMBER_EMAIL, member_token)
            .await,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "the right password after the limit",
    )
    .await;
    assert_error(
        server.sign_in(MEMBER_EMAIL, &valid_password()).await,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "sign-in after the limit",
    )
    .await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);
}

// AC: AC-02.4
#[tokio::test]
async fn after_the_deletion_old_cookies_old_email_and_old_diagrams_are_gone() {
    let server = TestServer::start("gone").await;
    let response = server
        .delete_account(&valid_password(), MEMBER_EMAIL, &server.member_tokens[1])
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    for (browser, member_token) in server.member_tokens.iter().enumerate() {
        assert_error(
            server
                .send(Method::GET, ACCOUNT_PATH, None, Some(member_token))
                .await,
            StatusCode::UNAUTHORIZED,
            "unauthenticated",
            &format!("the member's cookie from browser {browser}"),
        )
        .await;
    }
    assert_error(
        server.sign_in(MEMBER_EMAIL, &valid_password()).await,
        StatusCode::UNAUTHORIZED,
        "invalid_credentials",
        "signing in with the old email",
    )
    .await;
    for diagram_id in MEMBER_DIAGRAM_IDS {
        assert_error(
            server
                .send(
                    Method::GET,
                    &format!("/api/diagrams/{diagram_id}"),
                    None,
                    Some(&server.admin_token),
                )
                .await,
            StatusCode::NOT_FOUND,
            "not_found",
            "the member's diagram read by the admin",
        )
        .await;
    }
    let admin_diagram = server
        .send(
            Method::GET,
            &format!("/api/diagrams/{ADMIN_DIAGRAM_ID}"),
            None,
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(
        admin_diagram.status(),
        StatusCode::OK,
        "the admin's diagram"
    );
}

// AC: AC-02.5
#[tokio::test]
async fn the_admin_cannot_delete_their_account() {
    let server = TestServer::start("admin").await;

    let response = server
        .delete_account(&valid_password(), ADMIN_EMAIL, &server.admin_token)
        .await;

    assert!(
        session_cookies(&response).is_empty(),
        "the admin's cookie stays"
    );
    assert_eq!(response.status(), StatusCode::CONFLICT);
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], "last_admin");
    assert_eq!(
        body["error"]["message"],
        "The instance admin cannot delete their account."
    );
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);
    let account = server
        .send(Method::GET, ACCOUNT_PATH, None, Some(&server.admin_token))
        .await;
    assert_eq!(
        account.status(),
        StatusCode::OK,
        "the admin's session works"
    );
}

// AC: AC-02.2
#[tokio::test]
async fn deleting_needs_a_session() {
    let server = TestServer::start("signed-out").await;

    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    assert_error(
        server
            .send(Method::DELETE, ACCOUNT_PATH, Some(body), None)
            .await,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "no cookie",
    )
    .await;
    assert_eq!(server.row_counts().await, ROWS_BEFORE_DELETION);
}
