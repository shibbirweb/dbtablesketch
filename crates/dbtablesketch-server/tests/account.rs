//! The signed-in user's own account (AC-01.5 to AC-01.7) over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and
//! the counting hasher: the name changes freely, the email and the password only with the right
//! current password, a password change ends every other session, and wrong current passwords
//! count toward the sign-in limit. No assertion message prints a token, a password or an email.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, RETRY_AFTER, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::accounts::repository::{MEMBER_ROLE, NewUser, ProfileUpdate};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::repository::NewSession;
use dbtablesketch_server::features::auth::sign_in_limit::{
    FAILED_SIGN_INS_PER_EMAIL, SignInLimiter,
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

/// The password change path.
const PASSWORD_PATH: &str = "/api/account/password";

/// The admin's email, the account the tests change.
const ADMIN_EMAIL: &str = "ada@example.com";

/// The email of another account.
const OTHER_EMAIL: &str = "grace@example.com";

/// The id of the other account the tests store.
const OTHER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

/// A server over a fresh app database with a signed-in admin.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    /// One limiter for every request, as one running server has.
    sign_in_limiter: Arc<SignInLimiter>,
    admin_token: String,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("account-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            admin_token: String::new(),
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

    /// `PATCH /api/account` as the admin.
    async fn update_account(&self, body: Value) -> Response {
        self.send(
            Method::PATCH,
            ACCOUNT_PATH,
            Some(body),
            Some(&self.admin_token),
        )
        .await
    }

    /// `POST /api/account/password` as the admin.
    async fn change_password(&self, current_password: &str, new_password: &str) -> Response {
        let body = json!({ "current_password": current_password, "new_password": new_password });
        self.send(
            Method::POST,
            PASSWORD_PATH,
            Some(body),
            Some(&self.admin_token),
        )
        .await
    }

    /// `GET /api/account`'s user with this session.
    async fn account(&self, session_token: &str) -> Value {
        let response = self
            .send(Method::GET, ACCOUNT_PATH, None, Some(session_token))
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await["user"].clone()
    }

    /// `POST /api/auth/sign-in` with this email and password.
    async fn sign_in(&self, email: &str, password: &str) -> Response {
        let body = json!({ "email": email, "password": password });
        self.send(Method::POST, "/api/auth/sign-in", Some(body), None)
            .await
    }

    /// Stores another account straight in the table.
    async fn store_other_member(&self) {
        let password_hash = self
            .password_hasher
            .hash(&valid_password())
            .expect("the fake hasher hashes");
        self.database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Grace Hopper', ?, ?, 'member', ?, ?)",
                &[
                    OTHER_USER_ID,
                    OTHER_EMAIL,
                    &password_hash,
                    "2026-12-16T09:30:00Z",
                    "2026-12-16T09:30:00Z",
                ],
            )
            .await;
    }

    async fn session_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM sessions", &[])
            .await
    }
}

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

/// Checks an answer is 422 `wrong_password` with the field `current_password`.
async fn assert_wrong_password(response: Response, case: &str) {
    let body = assert_error(
        response,
        StatusCode::UNPROCESSABLE_ENTITY,
        "wrong_password",
        case,
    )
    .await;
    assert_eq!(
        body["error"]["fields"]["current_password"]["code"], "wrong_password",
        "{case}"
    );
}

fn wrong_password() -> String {
    test_password("wrong horse ", 2)
}

fn new_password() -> String {
    test_password("battery staple ", 2).trim_end().to_owned()
}

// AC: AC-01.5
#[tokio::test]
async fn ac_01_5_every_account_path_needs_a_session() {
    let server = TestServer::start("signed-out").await;
    let requests = [
        (Method::GET, ACCOUNT_PATH, None),
        (Method::PATCH, ACCOUNT_PATH, Some(json!({ "name": "Ana" }))),
        (
            Method::POST,
            PASSWORD_PATH,
            Some(json!({ "current_password": valid_password(), "new_password": new_password() })),
        ),
    ];
    for (method, path, body) in requests {
        let case = format!("{method} {path}");
        let response = server.send(method, path, body, None).await;
        assert_error(response, StatusCode::UNAUTHORIZED, "unauthenticated", &case).await;
    }
}

// AC: AC-01.5
#[tokio::test]
async fn ac_01_5_the_name_changes_without_a_password_and_is_kept() {
    let mut server = TestServer::start("name").await;
    let before = server.account(&server.admin_token).await;
    assert_eq!(before["name"], "Ada Lovelace");
    assert_eq!(before["email"], ADMIN_EMAIL);

    let invalid = assert_error(
        server
            .update_account(json!({ "name": "  ", "email": "not-an-email" }))
            .await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "an empty name and a bad email",
    )
    .await;
    assert_eq!(invalid["error"]["fields"]["name"]["code"], "name_required");
    assert_eq!(invalid["error"]["fields"]["email"]["code"], "email_invalid");

    let renamed = server.update_account(json!({ "name": " Ada King " })).await;
    assert_eq!(renamed.status(), StatusCode::OK);
    let renamed_user = body_json(renamed).await["user"].clone();
    assert_eq!(renamed_user["name"], "Ada King");
    assert_eq!(renamed_user["email"], ADMIN_EMAIL);
    assert_eq!(renamed_user["id"], before["id"]);
    assert!(renamed_user.get("password_hash").is_none());

    server.database.reopen().await;
    assert_eq!(server.account(&server.admin_token).await, renamed_user);
}

// AC: AC-01.5
#[tokio::test]
async fn ac_01_5_a_new_email_needs_the_right_current_password() {
    let mut server = TestServer::start("email").await;
    let new_email = "ada.king@example.com";

    assert_wrong_password(
        server.update_account(json!({ "email": new_email })).await,
        "no current password",
    )
    .await;
    assert_wrong_password(
        server
            .update_account(json!({
                "name": "Ada King",
                "email": new_email,
                "current_password": wrong_password(),
            }))
            .await,
        "a wrong current password",
    )
    .await;
    let unchanged = server.account(&server.admin_token).await;
    assert_eq!(unchanged["name"], "Ada Lovelace", "nothing changed");
    assert_eq!(unchanged["email"], ADMIN_EMAIL, "nothing changed");

    let same_email = server
        .update_account(json!({ "email": " ADA@example.com " }))
        .await;
    assert_eq!(
        same_email.status(),
        StatusCode::OK,
        "the same email in another case needs no password"
    );

    let changed = server
        .update_account(json!({
            "email": format!(" {new_email} "),
            "current_password": valid_password(),
        }))
        .await;
    assert_eq!(changed.status(), StatusCode::OK);
    assert_eq!(body_json(changed).await["user"]["email"], new_email);

    server.database.reopen().await;
    assert_eq!(
        server.account(&server.admin_token).await["email"],
        new_email
    );
    assert_eq!(
        server.sign_in(new_email, &valid_password()).await.status(),
        StatusCode::OK,
        "signing in with the new email"
    );
}

// AC: AC-01.5
#[tokio::test]
async fn ac_01_5_another_accounts_email_in_another_case_is_taken() {
    let server = TestServer::start("email-taken").await;
    server.store_other_member().await;

    let taken = assert_error(
        server
            .update_account(json!({
                "name": "Ada King",
                "email": " Grace@Example.COM ",
                "current_password": valid_password(),
            }))
            .await,
        StatusCode::CONFLICT,
        "email_taken",
        "the other account's email in another case",
    )
    .await;
    assert_eq!(
        taken["error"]["message"],
        "An account with this email already exists."
    );
    let unchanged = server.account(&server.admin_token).await;
    assert_eq!(unchanged["name"], "Ada Lovelace", "nothing changed");
    assert_eq!(unchanged["email"], ADMIN_EMAIL, "nothing changed");
}

// AC: AC-01.5
#[tokio::test]
async fn ac_01_5_the_repository_updates_a_profile_once_per_email_without_regard_to_case() {
    let server = TestServer::start("repository-profile").await;
    server.store_other_member().await;
    let users = server.database.state().users;
    let admin_id = server.account(&server.admin_token).await["id"]
        .as_str()
        .expect("the id is text")
        .to_owned();

    let found = users
        .find_with_password_hash(&admin_id)
        .await
        .expect("the select runs")
        .expect("the admin is found by id");
    assert_eq!(found.user.email, ADMIN_EMAIL);
    assert!(
        server
            .password_hasher
            .verify(&valid_password(), &found.password_hash),
        "the stored hash"
    );

    let taken = users
        .update_profile(&admin_id, "Ada King", "GRACE@example.com", fixed_now())
        .await
        .expect("the update runs");
    assert_eq!(taken, ProfileUpdate::EmailTaken);
    let missing = users
        .update_profile(
            "no-such-user",
            "Ada King",
            "nobody@example.com",
            fixed_now(),
        )
        .await
        .expect("the update runs");
    assert_eq!(missing, ProfileUpdate::NotFound);
    let updated = users
        .update_profile(&admin_id, "Ada King", "ada.king@example.com", fixed_now())
        .await
        .expect("the update runs");
    let ProfileUpdate::Updated(updated_user) = updated else {
        panic!("the profile is updated");
    };
    assert_eq!(updated_user.name, "Ada King");
    assert_eq!(updated_user.email, "ada.king@example.com");
    assert_eq!(updated_user.id, admin_id);

    let member = users
        .create_member(NewUser {
            id: "0193b8a0-0000-7000-8000-000000000002".to_owned(),
            name: "Ana Lima".to_owned(),
            email: ADMIN_EMAIL.to_owned(),
            password_hash: "stored-hash".to_owned(),
            role: MEMBER_ROLE.to_owned(),
            created_at: fixed_now(),
        })
        .await
        .expect("the insert runs");
    assert!(member.is_some(), "the old email is free again");
}

// AC: AC-01.6
#[tokio::test]
async fn ac_01_6_a_wrong_current_or_short_new_password_changes_nothing() {
    let server = TestServer::start("password-refused").await;

    assert_wrong_password(
        server
            .change_password(&wrong_password(), &new_password())
            .await,
        "a wrong current password",
    )
    .await;
    assert_wrong_password(
        server.change_password("", &new_password()).await,
        "an empty current password",
    )
    .await;
    let short = assert_error(
        server
            .change_password(&valid_password(), &test_password("short", 1))
            .await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "a short new password",
    )
    .await;
    assert_eq!(
        short["error"]["fields"]["new_password"]["code"],
        "password_length"
    );
    assert_eq!(
        short["error"]["fields"]
            .as_object()
            .map(|fields| fields.len()),
        Some(1)
    );

    assert_eq!(
        server
            .sign_in(ADMIN_EMAIL, &valid_password())
            .await
            .status(),
        StatusCode::OK,
        "the old password still works"
    );
}

// AC: AC-01.6
#[tokio::test]
async fn ac_01_6_changing_the_password_keeps_this_session_and_ends_every_other() {
    let server = TestServer::start("password-changed").await;
    let second_browser = server.sign_in(ADMIN_EMAIL, &valid_password()).await;
    assert_eq!(second_browser.status(), StatusCode::OK);
    let second_token = session_token(&second_browser);
    server.store_other_member().await;
    let other_user = server.sign_in(OTHER_EMAIL, &valid_password()).await;
    assert_eq!(other_user.status(), StatusCode::OK);
    let other_user_token = session_token(&other_user);
    assert_eq!(server.session_count().await, 3);

    let changed = server
        .change_password(&valid_password(), &new_password())
        .await;
    assert_eq!(changed.status(), StatusCode::NO_CONTENT);

    assert_eq!(
        server.account(&server.admin_token).await["email"],
        ADMIN_EMAIL,
        "the session that made the change still works"
    );
    assert_error(
        server
            .send(Method::GET, ACCOUNT_PATH, None, Some(&second_token))
            .await,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "the second browser's session",
    )
    .await;
    assert_eq!(
        server.account(&other_user_token).await["email"],
        OTHER_EMAIL,
        "another user's session"
    );
    assert_eq!(server.session_count().await, 2);

    assert_error(
        server.sign_in(ADMIN_EMAIL, &valid_password()).await,
        StatusCode::UNAUTHORIZED,
        "invalid_credentials",
        "the old password",
    )
    .await;
    assert_eq!(
        server.sign_in(ADMIN_EMAIL, &new_password()).await.status(),
        StatusCode::OK,
        "the new password"
    );
}

// AC: AC-01.6
#[tokio::test]
async fn ac_01_6_the_repository_deletes_every_other_session_of_the_user() {
    let server = TestServer::start("repository-sessions").await;
    server.store_other_member().await;
    let sessions = server.database.state().sessions;
    let admin_id = server.account(&server.admin_token).await["id"]
        .as_str()
        .expect("the id is text")
        .to_owned();
    let new_session = |token_hash: &str, user_id: &str| NewSession {
        token_hash: token_hash.to_owned(),
        user_id: user_id.to_owned(),
        created_at: fixed_now(),
        expires_at: fixed_now() + time::Duration::days(30),
    };
    for (token_hash, user_id) in [
        ("kept-hash", admin_id.as_str()),
        ("other-hash", admin_id.as_str()),
        ("another-user-hash", OTHER_USER_ID),
    ] {
        sessions
            .create_session(new_session(token_hash, user_id))
            .await
            .expect("the insert runs");
    }

    sessions
        .delete_other_user_sessions(&admin_id, "kept-hash")
        .await
        .expect("the delete runs");
    let remaining = server
        .database
        .text_rows("SELECT token_hash FROM sessions ORDER BY token_hash", &[])
        .await;
    assert_eq!(
        remaining,
        vec![
            vec!["another-user-hash".to_owned()],
            vec!["kept-hash".to_owned()]
        ]
    );
}

// AC: AC-01.7
#[tokio::test]
async fn ac_01_7_five_wrong_current_passwords_answer_429_here_and_on_sign_in() {
    let server = TestServer::start("limit").await;

    for attempt in 1..=FAILED_SIGN_INS_PER_EMAIL {
        let response = if attempt % 2 == 0 {
            server
                .update_account(json!({
                    "email": "ada.king@example.com",
                    "current_password": wrong_password(),
                }))
                .await
        } else {
            server
                .change_password(&wrong_password(), &new_password())
                .await
        };
        assert_wrong_password(response, &format!("wrong try {attempt}")).await;
    }

    let locked = server
        .change_password(&valid_password(), &new_password())
        .await;
    assert!(locked.headers().contains_key(RETRY_AFTER));
    assert_error(
        locked,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "the right password after the limit",
    )
    .await;
    assert_error(
        server
            .update_account(json!({
                "email": "ada.king@example.com",
                "current_password": valid_password(),
            }))
            .await,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "a new email after the limit",
    )
    .await;
    assert_error(
        server.sign_in(ADMIN_EMAIL, &valid_password()).await,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "sign-in after the limit",
    )
    .await;
    assert_eq!(
        server
            .update_account(json!({ "name": "Ada King" }))
            .await
            .status(),
        StatusCode::OK,
        "the name needs no password, so no lock"
    );
}
