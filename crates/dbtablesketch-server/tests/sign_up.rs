//! Sign-up (SV-05.6, AC-01.2, AC-01.3) and the public instance answer (SV-05.7) over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set), with a fixed clock and the counting hasher: sign-up is refused while it is closed, makes
//! a signed-in member while it is open, and keeps one account per email. No assertion message
//! prints a token, a user id or an email.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, RETRY_AFTER, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::accounts::repository::{MEMBER_ROLE, NewUser};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::sign_in_limit::{
    FAILED_SIGN_INS_PER_ADDRESS, FAILED_SIGN_INS_PER_EMAIL, SignInLimiter,
};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, TestDatabase, fixed_now, test_database, test_password,
    valid_password,
};

/// The sign-up path.
const SIGN_UP_PATH: &str = "/api/auth/sign-up";

/// The public instance answer's path.
const PUBLIC_PATH: &str = "/api/instance/public";

/// The email of the first member the tests sign up.
const MEMBER_EMAIL: &str = "ana@example.com";

/// A server over a fresh app database, set up or not.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    /// One limiter for every request, as one running server has.
    sign_in_limiter: Arc<SignInLimiter>,
    admin_token: String,
}

impl TestServer {
    /// A fresh database with no user yet.
    async fn before_setup(test_name: &str) -> Self {
        Self {
            database: test_database(&format!("sign-up-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            admin_token: String::new(),
        }
    }

    /// A set-up instance with a signed-in admin, sign-up as a new instance has it (closed).
    async fn start(test_name: &str) -> Self {
        let mut server = Self::before_setup(test_name).await;
        server.admin_token = server.set_up_admin().await;
        server
    }

    /// A set-up instance with sign-up opened by the admin.
    async fn start_open(test_name: &str) -> Self {
        let server = Self::start(test_name).await;
        server.set_sign_up_open(true).await;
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
        body: Option<Vec<u8>>,
        session_token: Option<&str>,
    ) -> Response {
        build_router(self.state())
            .oneshot(api_request(method, path, body, session_token))
            .await
            .expect("the router always answers")
    }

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

    async fn set_sign_up_open(&self, is_open: bool) {
        let body = json!({ "sign_up_open": is_open });
        let response = self
            .send(
                Method::PUT,
                "/api/instance/settings",
                Some(body.to_string().into_bytes()),
                Some(&self.admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
    }

    /// `POST /api/auth/sign-up` with a JSON body, signed out.
    async fn sign_up(&self, body: Value) -> Response {
        self.sign_up_raw(body.to_string().into_bytes()).await
    }

    /// `POST /api/auth/sign-up` with these bytes as the body, signed out.
    async fn sign_up_raw(&self, body: Vec<u8>) -> Response {
        self.send(Method::POST, SIGN_UP_PATH, Some(body), None)
            .await
    }

    /// `GET /api/instance/public` with the session given.
    async fn public_answer(&self, session_token: Option<&str>) -> Value {
        let response = self
            .send(Method::GET, PUBLIC_PATH, None, session_token)
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await
    }

    async fn user_count(&self) -> i64 {
        self.database.count("SELECT COUNT(*) FROM users", &[]).await
    }

    /// Stores a member straight in the table, so a sign-up with this email is a clash.
    async fn store_member(&self, user_id: &str, email: &str) {
        let password_hash = self
            .password_hasher
            .hash(&valid_password())
            .expect("the fake hasher hashes");
        self.database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Stored Member', ?, ?, 'member', ?, ?)",
                &[
                    user_id,
                    email,
                    &password_hash,
                    "2026-12-16T09:30:00Z",
                    "2026-12-16T09:30:00Z",
                ],
            )
            .await;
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

/// Checks an answer is the error with this status and code, and answers its body.
async fn assert_error(response: Response, status: StatusCode, code: &str, case: &str) -> Value {
    assert_eq!(response.status(), status, "{case}");
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], code, "{case}");
    body
}

fn sign_up_body(name: &str, email: &str, password: &str) -> Value {
    json!({ "name": name, "email": email, "password": password })
}

/// A user id for the members the tests store, numbered.
fn stored_member_id(number: usize) -> String {
    format!("0193b8a0-0000-7000-8000-{number:012}")
}

// AC: SV-05.6
#[tokio::test]
async fn sv_05_6_sign_up_while_closed_answers_403_before_reading_the_body() {
    let server = TestServer::start("closed").await;

    let valid_body = sign_up_body("Ana Lima", MEMBER_EMAIL, &valid_password());
    let valid_answer = assert_error(
        server.sign_up(valid_body).await,
        StatusCode::FORBIDDEN,
        "sign_up_closed",
        "a valid body",
    )
    .await;
    assert_eq!(
        valid_answer["error"]["message"],
        "Sign-up is closed on this instance. Ask its admin for an account."
    );
    assert_error(
        server.sign_up_raw(b"not json".to_vec()).await,
        StatusCode::FORBIDDEN,
        "sign_up_closed",
        "a body that is not JSON",
    )
    .await;
    assert_eq!(server.user_count().await, 1, "only the admin");

    server.set_sign_up_open(true).await;
    server.set_sign_up_open(false).await;
    let closed_again = server
        .sign_up(sign_up_body("Ana Lima", MEMBER_EMAIL, &valid_password()))
        .await;
    assert_error(
        closed_again,
        StatusCode::FORBIDDEN,
        "sign_up_closed",
        "closed again",
    )
    .await;
    assert_eq!(server.user_count().await, 1, "only the admin");
}

// AC: SV-05.7
#[tokio::test]
async fn sv_05_7_the_public_answer_needs_no_session_and_holds_only_what_signed_out_pages_need() {
    let server = TestServer::before_setup("public").await;
    let source_url = server.state().running_build.source_code_link();
    assert_eq!(
        server.public_answer(None).await,
        json!({ "sign_up_open": false, "source_url": source_url }),
        "before setup"
    );

    let mut server = server;
    server.admin_token = server.set_up_admin().await;
    assert_eq!(
        server.public_answer(None).await,
        json!({ "sign_up_open": false, "source_url": source_url }),
        "a new instance"
    );

    server.set_sign_up_open(true).await;
    assert_eq!(
        server.public_answer(None).await,
        json!({ "sign_up_open": true, "source_url": source_url }),
        "signed out, sign-up open"
    );
    assert_eq!(
        server.public_answer(Some(&server.admin_token)).await,
        json!({ "sign_up_open": true, "source_url": source_url }),
        "signed in, the same answer"
    );
}

// AC: AC-01.2
#[tokio::test]
async fn ac_01_2_sign_up_checks_every_field_and_makes_a_signed_in_member() {
    let server = TestServer::start_open("fields").await;

    let short_password = test_password("short", 1);
    let invalid_answer = assert_error(
        server
            .sign_up(sign_up_body("  ", "not-an-email", &short_password))
            .await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "three bad fields",
    )
    .await;
    let fields = &invalid_answer["error"]["fields"];
    assert_eq!(fields["name"]["code"], "name_required");
    assert_eq!(fields["email"]["code"], "email_invalid");
    assert_eq!(fields["password"]["code"], "password_length");
    assert_eq!(fields.as_object().map(|fields| fields.len()), Some(3));
    assert_error(
        server.sign_up_raw(b"not json".to_vec()).await,
        StatusCode::BAD_REQUEST,
        "invalid_json",
        "a body that is not JSON",
    )
    .await;
    assert_eq!(server.user_count().await, 1, "only the admin");

    let created = server
        .sign_up(sign_up_body(
            " Ana Lima ",
            &format!(" {MEMBER_EMAIL} "),
            &valid_password(),
        ))
        .await;
    assert_eq!(created.status(), StatusCode::CREATED);
    let member_token = session_token(&created);
    let created_body = body_json(created).await;
    assert_eq!(created_body["user"]["name"], "Ana Lima");
    assert_eq!(created_body["user"]["email"], MEMBER_EMAIL);
    assert_eq!(created_body["user"]["role"], MEMBER_ROLE);
    assert!(created_body["user"].get("password_hash").is_none());
    assert_eq!(
        server
            .database
            .count(
                "SELECT COUNT(*) FROM users WHERE email = ? AND role = 'member'",
                &[MEMBER_EMAIL],
            )
            .await,
        1,
        "the member is stored trimmed"
    );

    let session = server
        .send(Method::GET, "/api/auth/session", None, Some(&member_token))
        .await;
    assert_eq!(session.status(), StatusCode::OK);
    assert_eq!(body_json(session).await["user"], created_body["user"]);
}

// AC: AC-01.3
#[tokio::test]
async fn ac_01_3_an_email_in_another_case_is_taken_and_each_clash_counts_as_a_failed_sign_in() {
    let server = TestServer::start_open("email-taken").await;
    let first = server
        .sign_up(sign_up_body("Ana Lima", MEMBER_EMAIL, &valid_password()))
        .await;
    assert_eq!(first.status(), StatusCode::CREATED);

    let taken_answer = assert_error(
        server
            .sign_up(sign_up_body(
                "Ana Again",
                " Ana@Example.com ",
                &valid_password(),
            ))
            .await,
        StatusCode::CONFLICT,
        "email_taken",
        "the email in another case",
    )
    .await;
    assert_eq!(
        taken_answer["error"]["message"],
        "An account with this email already exists."
    );
    assert_eq!(server.user_count().await, 2, "the admin and one member");

    for attempt in 2..=FAILED_SIGN_INS_PER_EMAIL {
        let response = server
            .sign_up(sign_up_body("Ana Again", MEMBER_EMAIL, &valid_password()))
            .await;
        assert_error(
            response,
            StatusCode::CONFLICT,
            "email_taken",
            &format!("clash {attempt}"),
        )
        .await;
    }
    let locked = server
        .sign_up(sign_up_body("Ana Again", MEMBER_EMAIL, &valid_password()))
        .await;
    assert!(locked.headers().contains_key(RETRY_AFTER));
    assert_error(
        locked,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "after the email's limit",
    )
    .await;
    assert_eq!(server.user_count().await, 2, "the admin and one member");
}

// AC: AC-01.3
#[tokio::test]
async fn ac_01_3_clashes_over_many_emails_lock_the_address_before_the_body_is_read() {
    let server = TestServer::start_open("address-limit").await;
    let stored_emails: Vec<String> = (1..=FAILED_SIGN_INS_PER_ADDRESS)
        .map(|number| format!("person{number}@example.com"))
        .collect();
    for (index, email) in stored_emails.iter().enumerate() {
        server
            .store_member(&stored_member_id(index + 1), email)
            .await;
    }
    let users_before = server.user_count().await;

    for (index, email) in stored_emails.iter().enumerate() {
        let response = server
            .sign_up(sign_up_body("Someone", email, &valid_password()))
            .await;
        assert_error(
            response,
            StatusCode::CONFLICT,
            "email_taken",
            &format!("clash {}", index + 1),
        )
        .await;
    }

    let new_email = server
        .sign_up(sign_up_body("New Person", MEMBER_EMAIL, &valid_password()))
        .await;
    assert!(new_email.headers().contains_key(RETRY_AFTER));
    assert_error(
        new_email,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "a new email from a locked address",
    )
    .await;
    assert_error(
        server.sign_up_raw(b"not json".to_vec()).await,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "a body that is not JSON from a locked address",
    )
    .await;
    assert_eq!(server.user_count().await, users_before);
}

// AC: AC-01.3
#[tokio::test]
async fn ac_01_3_the_repository_stores_one_member_per_email_without_regard_to_case() {
    let server = TestServer::start("repository").await;
    let users = server.database.state().users;
    let new_member = |user_id: String, email: &str| NewUser {
        id: user_id,
        name: "Ana Lima".to_owned(),
        email: email.to_owned(),
        password_hash: "stored-hash".to_owned(),
        role: MEMBER_ROLE.to_owned(),
        created_at: fixed_now(),
    };

    let stored = users
        .create_member(new_member(stored_member_id(1), MEMBER_EMAIL))
        .await
        .expect("the insert runs");
    assert_eq!(stored.map(|user| user.role), Some(MEMBER_ROLE.to_owned()));
    let clash = users
        .create_member(new_member(stored_member_id(2), "ANA@example.COM"))
        .await
        .expect("the insert runs");
    assert!(clash.is_none(), "the same email in another case");
    assert_eq!(
        server
            .database
            .count(
                "SELECT COUNT(*) FROM users WHERE lower(email) = ?",
                &[MEMBER_EMAIL],
            )
            .await,
        1
    );
}
