//! Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9): sign-in, the session cookie and its row,
//! renewal and expiry on a fixed clock, restarts and signing out, over the real router and a real
//! SQLite file. The counting hasher stands in for argon2id, so the tests are fast and can count
//! verifications. No assertion message prints a token.

mod common;

use std::net::{IpAddr, Ipv4Addr};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel, Settings};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::infrastructure::argon2_hasher::Argon2PasswordHasher;
use dbtablesketch_server::infrastructure::db::{SqliteDatabase, open_sqlite_database};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, fixed_now, fixture_assets, fresh_data_folder,
    test_password, valid_password,
};

/// A unique data folder name per database the tests open.
static DATABASE_COUNT: AtomicUsize = AtomicUsize::new(0);

/// The instance admin every test sets up.
const ADMIN_NAME: &str = "Ada Lovelace";
const ADMIN_EMAIL: &str = "Ada@Example.com";

/// The cookie's attributes after its value, without `Secure` (SV-04.4).
const COOKIE_ATTRIBUTES: &str = "HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000";

/// A server over a fresh SQLite file, with a fixed clock and the counting hasher.
struct TestServer {
    settings: Settings,
    database: SqliteDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    public_url: Option<String>,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let database_number = DATABASE_COUNT.fetch_add(1, Ordering::SeqCst);
        let data_dir = fresh_data_folder(&format!("sessions-{test_name}-{database_number}"));
        let settings = Settings {
            host: IpAddr::V4(Ipv4Addr::LOCALHOST),
            port: 8080,
            public_url: None,
            setup_token: None,
            trust_proxy: false,
            data_dir,
            database_url: None,
            database_connect_seconds: 30,
            log_format: LogFormat::Text,
            log_level: LogLevel::Info,
        };
        let database = open_sqlite_database(&settings)
            .await
            .expect("the app database opens");
        Self {
            settings,
            database,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            public_url: None,
        }
    }

    /// The state over this server's database, as a new process would build it.
    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            ..AppState::with_database(fixture_assets(), self.database.clone())
                .with_public_url(self.public_url.clone())
        }
    }

    /// Closes the database and opens it again from its file, as a restart does (SV-04.7).
    async fn restart(&mut self) {
        self.database.close().await;
        self.database = open_sqlite_database(&self.settings)
            .await
            .expect("the app database opens again");
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Value>,
        session_token: Option<&str>,
    ) -> Response {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string())),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        build_router(self.state())
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    /// Sets the instance up with the admin and answers the setup's response.
    async fn set_up_admin(&self) -> Response {
        let body =
            json!({ "name": ADMIN_NAME, "email": ADMIN_EMAIL, "password": valid_password() });
        let response = self
            .send(Method::POST, "/api/setup", Some(body), None)
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
        response
    }

    async fn sign_in(&self, email: &str, password: &str) -> Response {
        let body = json!({ "email": email, "password": password });
        self.send(Method::POST, "/api/auth/sign-in", Some(body), None)
            .await
    }

    /// Signs in with the right password and answers the new session's token.
    async fn signed_in_token(&self, email: &str) -> String {
        let response = self.sign_in(email, &valid_password()).await;
        assert_eq!(response.status(), StatusCode::OK);
        cookie_token(&session_cookie(&response).expect("sign-in sets the cookie"))
    }

    async fn session_status(&self, session_token: &str) -> StatusCode {
        self.send(Method::GET, "/api/auth/session", None, Some(session_token))
            .await
            .status()
    }

    async fn session_count(&self) -> i64 {
        sqlx::query_scalar("SELECT COUNT(*) FROM sessions")
            .fetch_one(self.database.writer())
            .await
            .expect("the sessions are countable")
    }

    /// The stored expiry of the session with this token.
    async fn stored_expiry(&self, session_token: &str) -> OffsetDateTime {
        let expires_at: String =
            sqlx::query_scalar("SELECT expires_at FROM sessions WHERE token_hash = ?")
                .bind(sha256_hex(session_token))
                .fetch_one(self.database.writer())
                .await
                .expect("the session is stored");
        OffsetDateTime::parse(&expires_at, &time::format_description::well_known::Rfc3339)
            .expect("the expiry is RFC 3339")
    }

    /// Stores a second user straight in the table, with the counting hasher's hash of
    /// `valid_password()`, since only setup creates users so far.
    async fn add_member(&self, email: &str) {
        let password_hash = self
            .password_hasher
            .hash(&valid_password())
            .expect("the fake hasher hashes");
        sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES (?, 'Grace Hopper', ?, ?, 'member', ?, ?)",
        )
        .bind("0193b8a0-0000-7000-8000-000000000002")
        .bind(email)
        .bind(password_hash)
        .bind("2026-12-13T09:30:00Z")
        .bind("2026-12-13T09:30:00Z")
        .execute(self.database.writer())
        .await
        .expect("the member is stored");
    }
}

/// The answer's `Set-Cookie` value for the session cookie, when it sets one.
fn session_cookie(response: &Response) -> Option<String> {
    let session_cookies = session_cookies(response);
    assert!(
        session_cookies.len() <= 1,
        "at most one session cookie per answer"
    );
    session_cookies.into_iter().next()
}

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

/// The token in a `Set-Cookie` value.
fn cookie_token(set_cookie: &str) -> String {
    set_cookie
        .strip_prefix("dbtablesketch_session=")
        .and_then(|rest| rest.split(';').next())
        .expect("the cookie has a value")
        .to_owned()
}

/// The `Set-Cookie` value with its token replaced by `<token>`, so it can be compared and printed.
fn without_token(set_cookie: &str) -> String {
    let token = cookie_token(set_cookie);
    if token.is_empty() {
        return set_cookie.to_owned();
    }
    set_cookie.replacen(&token, "<token>", 1)
}

fn sha256_hex(text: &str) -> String {
    Sha256::digest(text.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

async fn body_bytes(response: Response) -> Vec<u8> {
    response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes()
        .to_vec()
}

async fn body_json(response: Response) -> Value {
    serde_json::from_slice(&body_bytes(response).await).expect("the body is JSON")
}

fn assert_is_admin(body: &Value) {
    let user = &body["user"];
    assert_eq!(user["name"], ADMIN_NAME);
    assert_eq!(user["email"], ADMIN_EMAIL);
    assert_eq!(user["role"], "admin");
    assert_eq!(
        user["id"].as_str().map(str::len),
        Some(36),
        "a UUID: {user}"
    );
    assert_eq!(
        user.as_object().map(|fields| fields.len()),
        Some(4),
        "only id, name, email and role: {user}"
    );
}

// AC: SV-04.2
#[tokio::test]
async fn sign_in_matches_the_email_without_case_or_spaces_and_the_session_answers_the_user() {
    let server = TestServer::start("sign-in").await;
    server.set_up_admin().await;

    let response = server
        .sign_in("  aDA@example.COM ", &valid_password())
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    let token = cookie_token(&session_cookie(&response).expect("sign-in sets the cookie"));
    let signed_in = body_json(response).await;
    assert_is_admin(&signed_in);

    let session = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(session.status(), StatusCode::OK);
    assert_eq!(body_json(session).await, signed_in);

    let signed_out = server
        .send(Method::GET, "/api/auth/session", None, None)
        .await;
    assert_eq!(signed_out.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        body_json(signed_out).await["error"]["code"],
        "unauthenticated"
    );

    let unknown_token = sha256_hex("not a session");
    assert_eq!(
        server.session_status(&unknown_token).await,
        StatusCode::UNAUTHORIZED
    );
}

// AC: SV-04.2
#[tokio::test]
async fn sign_in_with_an_empty_email_or_password_answers_each_field() {
    let server = TestServer::start("sign-in-empty").await;
    server.set_up_admin().await;

    let empty_password = String::new();
    let response = server.sign_in("  ", &empty_password).await;
    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], "invalid_fields");
    assert_eq!(body["error"]["fields"]["email"]["code"], "email_required");
    assert_eq!(
        body["error"]["fields"]["password"]["code"],
        "password_required"
    );
    assert_eq!(server.password_hasher.verify_count(), 0);
    assert_eq!(server.session_count().await, 1, "only setup's session");
}

// AC: SV-04.3
#[tokio::test]
async fn a_wrong_password_and_an_unknown_email_answer_the_same_and_both_verify_once() {
    let server = TestServer::start("invalid-credentials").await;
    server.set_up_admin().await;
    let sessions_before = server.session_count().await;

    let verifications_before = server.password_hasher.verify_count();
    let wrong_password = server
        .sign_in(ADMIN_EMAIL, &test_password("wrong horse ", 2))
        .await;
    assert_eq!(
        server.password_hasher.verify_count(),
        verifications_before + 1
    );

    let verifications_before = server.password_hasher.verify_count();
    let unknown_email = server
        .sign_in("nobody@example.com", &valid_password())
        .await;
    assert_eq!(
        server.password_hasher.verify_count(),
        verifications_before + 1,
        "an unknown email still runs one verification"
    );

    assert_eq!(wrong_password.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(unknown_email.status(), StatusCode::UNAUTHORIZED);
    assert!(session_cookie(&wrong_password).is_none());
    assert!(session_cookie(&unknown_email).is_none());
    let wrong_password_body = body_bytes(wrong_password).await;
    assert_eq!(wrong_password_body, body_bytes(unknown_email).await);
    assert_eq!(
        String::from_utf8_lossy(&wrong_password_body),
        r#"{"error":{"code":"invalid_credentials","message":"Email or password is incorrect."}}"#
    );
    assert_eq!(server.session_count().await, sessions_before);
}

// AC: SV-04.4
#[tokio::test]
async fn the_session_cookie_has_its_attributes_and_secure_only_for_an_https_public_url() {
    let mut server = TestServer::start("cookie-attributes").await;
    let setup_cookie = session_cookie(&server.set_up_admin().await).expect("setup signs in");
    let expected_cookie = format!("dbtablesketch_session=<token>; {COOKIE_ATTRIBUTES}");
    assert_eq!(without_token(&setup_cookie), expected_cookie);

    let token = cookie_token(&setup_cookie);
    assert_eq!(token.len(), 64, "32 bytes as hex");
    assert!(token.chars().all(|character| character.is_ascii_hexdigit()));

    for (public_url, expected) in [
        (None, expected_cookie.clone()),
        (Some("http://192.168.1.20:8080"), expected_cookie.clone()),
        (
            Some("https://dbtablesketch.example.com"),
            format!("{expected_cookie}; Secure"),
        ),
    ] {
        server.public_url = public_url.map(str::to_owned);
        let response = server.sign_in(ADMIN_EMAIL, &valid_password()).await;
        let cookie = session_cookie(&response).expect("sign-in sets the cookie");
        assert_eq!(
            without_token(&cookie),
            expected,
            "public URL {public_url:?}"
        );
    }
}

// AC: SV-04.5
#[tokio::test]
async fn the_sessions_table_holds_only_the_tokens_sha_256() {
    let server = TestServer::start("token-hash").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;

    let rows: Vec<(String, String, String, String, String)> = sqlx::query_as(
        "SELECT token_hash, user_id, created_at, last_used_at, expires_at FROM sessions",
    )
    .fetch_all(server.database.writer())
    .await
    .expect("the sessions are readable");
    assert_eq!(rows.len(), 2, "setup's session and this one");
    for (token_hash, user_id, created_at, last_used_at, expires_at) in &rows {
        for column in [token_hash, user_id, created_at, last_used_at, expires_at] {
            assert!(
                !column.contains(&token),
                "a column holds the cookie's token"
            );
        }
    }
    let token_hash = sha256_hex(&token);
    assert!(
        rows.iter()
            .any(|(stored_hash, ..)| *stored_hash == token_hash),
        "the session's row is the token's SHA-256"
    );
}

// AC: SV-04.7
#[tokio::test]
async fn a_session_from_before_a_restart_still_works_after_it() {
    let mut server = TestServer::start("restart").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;

    server.restart().await;

    let response = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_is_admin(&body_json(response).await);
}

// AC: SV-04.8
#[tokio::test]
async fn a_session_renews_after_a_day_and_expires_30_days_after_its_last_use() {
    let server = TestServer::start("renewal").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;
    let signed_in_at = fixed_now();
    assert_eq!(
        server.stored_expiry(&token).await,
        signed_in_at + Duration::days(30)
    );

    server.clock.set(signed_in_at + Duration::hours(12));
    let response = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    assert!(
        session_cookie(&response).is_none(),
        "no renewal within a day of the last one"
    );
    assert_eq!(
        server.stored_expiry(&token).await,
        signed_in_at + Duration::days(30)
    );

    let renewed_at = signed_in_at + Duration::days(2);
    server.clock.set(renewed_at);
    let response = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    let renewed_cookie = session_cookie(&response).expect("the renewal sends the cookie again");
    assert_eq!(
        without_token(&renewed_cookie),
        format!("dbtablesketch_session=<token>; {COOKIE_ATTRIBUTES}")
    );
    assert!(
        cookie_token(&renewed_cookie) == token,
        "the renewed cookie keeps the token"
    );
    assert_eq!(
        server.stored_expiry(&token).await,
        renewed_at + Duration::days(30)
    );

    server
        .clock
        .set(renewed_at + Duration::days(30) + Duration::seconds(1));
    assert_eq!(
        server.session_status(&token).await,
        StatusCode::UNAUTHORIZED
    );
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sessions WHERE token_hash = ?")
        .bind(sha256_hex(&token))
        .fetch_one(server.database.writer())
        .await
        .expect("the sessions are countable");
    assert_eq!(remaining, 0, "the expired session's row is deleted");
}

// AC: SV-04.8
#[tokio::test]
async fn a_session_unused_for_31_days_answers_401_and_its_row_is_gone() {
    let server = TestServer::start("expiry").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;
    let sessions_before = server.session_count().await;

    server.clock.set(fixed_now() + Duration::days(31));
    let response = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        body_json(response).await["error"]["code"],
        "unauthenticated"
    );
    assert_eq!(server.session_count().await, sessions_before - 1);
}

// AC: SV-04.9
#[tokio::test]
async fn sign_out_deletes_the_session_and_clears_the_cookie() {
    let server = TestServer::start("sign-out").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;
    let sessions_before = server.session_count().await;

    let response = server
        .send(Method::POST, "/api/auth/sign-out", None, Some(&token))
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(
        session_cookie(&response).as_deref(),
        Some("dbtablesketch_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0")
    );
    assert_eq!(server.session_count().await, sessions_before - 1);
    assert_eq!(
        server.session_status(&token).await,
        StatusCode::UNAUTHORIZED
    );

    let without_session = server
        .send(Method::POST, "/api/auth/sign-out", None, None)
        .await;
    assert_eq!(without_session.status(), StatusCode::NO_CONTENT);
    assert!(session_cookie(&without_session).is_some_and(|cookie| cookie.ends_with("Max-Age=0")));
}

// AC: SV-04.9
#[tokio::test]
async fn sign_out_everywhere_ends_every_session_of_the_user_and_no_other() {
    let server = TestServer::start("sign-out-everywhere").await;
    let setup_token =
        cookie_token(&session_cookie(&server.set_up_admin().await).expect("setup signs in"));
    let first_browser = server.signed_in_token(ADMIN_EMAIL).await;
    let second_browser = server.signed_in_token(ADMIN_EMAIL).await;
    server.add_member("grace@example.com").await;
    let member_token = server.signed_in_token("grace@example.com").await;

    let response = server
        .send(
            Method::POST,
            "/api/auth/sign-out-everywhere",
            None,
            Some(&first_browser),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert!(session_cookie(&response).is_some_and(|cookie| cookie.ends_with("Max-Age=0")));

    for token in [&setup_token, &first_browser, &second_browser] {
        assert_eq!(
            server.session_status(token).await,
            StatusCode::UNAUTHORIZED,
            "every session of the admin ends"
        );
    }
    assert_eq!(server.session_status(&member_token).await, StatusCode::OK);
    assert_eq!(server.session_count().await, 1);

    let without_session = server
        .send(Method::POST, "/api/auth/sign-out-everywhere", None, None)
        .await;
    assert_eq!(without_session.status(), StatusCode::UNAUTHORIZED);
}

// AC: SV-04.9
#[tokio::test]
async fn signing_out_everywhere_on_a_session_due_for_renewal_only_clears_the_cookie() {
    let server = TestServer::start("sign-out-renewal").await;
    server.set_up_admin().await;
    let token = server.signed_in_token(ADMIN_EMAIL).await;

    server.clock.set(fixed_now() + Duration::days(2));
    let response = server
        .send(
            Method::POST,
            "/api/auth/sign-out-everywhere",
            None,
            Some(&token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let cookies = session_cookies(&response);
    assert_eq!(cookies.len(), 1, "only the cleared cookie");
    assert!(cookies[0].ends_with("Max-Age=0"));
}

#[tokio::test]
async fn setup_signs_the_admin_in() {
    let server = TestServer::start("setup-signs-in").await;
    let response = server.set_up_admin().await;
    let token = cookie_token(&session_cookie(&response).expect("setup sets the cookie"));
    assert_is_admin(&body_json(response).await);

    let session = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(session.status(), StatusCode::OK);
    assert_is_admin(&body_json(session).await);
}

// AC: SV-04.3
#[test]
fn the_argon2id_dummy_hash_is_made_once_and_matches_no_password() {
    let password_hasher = Argon2PasswordHasher::default();
    let dummy_hash = password_hasher.dummy_hash();
    assert!(
        dummy_hash.starts_with("$argon2id$"),
        "an argon2id PHC string"
    );
    assert_eq!(password_hasher.dummy_hash(), dummy_hash, "made once");
    assert!(!password_hasher.verify(&valid_password(), &dummy_hash));
}
