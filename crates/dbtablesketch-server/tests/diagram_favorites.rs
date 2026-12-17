//! Favorite diagrams (DM-10.1, DM-10.4): `PUT` and `DELETE /api/diagrams/{diagram_id}/favorite`
//! over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and the counting hasher. A
//! favorite is the user's own, stays after a rename and goes with the diagram and the user. No
//! assertion message prints a token or a user id.

mod common;

use std::sync::Arc;

use axum::Router;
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

/// A small library diagram with seven tables, three relationships and a description.
const LIBRARY_DOCUMENT: &str = include_str!("fixtures/library-seven-tables.dbts.json");

/// The library document's `id`.
const LIBRARY_ID: &str = "0193b8a0-0000-7000-8000-000000000701";

/// The id of the member's own copy of the library.
const MEMBER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

/// An id no diagram has.
const UNKNOWN_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000799";

/// The admin's email.
const ADMIN_EMAIL: &str = "ada@example.com";

/// The member the tests add beside the admin, who never sees the admin's diagrams.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The member's user id.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// A server over a fresh app database with a signed-in admin and a signed-in member.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    admin_token: String,
    admin_user_id: String,
    member_token: String,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("diagram-favorites-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            admin_token: String::new(),
            admin_user_id: String::new(),
            member_token: String::new(),
        };
        server.set_up_admin().await;
        server.member_token = server.add_signed_in_member().await;
        server
    }

    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            ..self.database.state()
        }
    }

    fn router(&self) -> Router {
        build_router(self.state())
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
        session_token: Option<&str>,
    ) -> Response {
        self.router()
            .oneshot(api_request(method, path, body, session_token))
            .await
            .expect("the router always answers")
    }

    /// Sets the instance up and keeps the admin's session token and user id.
    async fn set_up_admin(&mut self) {
        let body = json!({
            "name": "Ada Lovelace",
            "email": ADMIN_EMAIL,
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
        self.admin_token = session_token(&response);
        self.admin_user_id = body_json(response).await["user"]["id"]
            .as_str()
            .expect("the user has an id")
            .to_owned();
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
                    "2026-12-13T09:30:00Z",
                    "2026-12-13T09:30:00Z",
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

    /// Creates a diagram and checks it answered 201.
    async fn create(&self, document: &str, session_token: &str) {
        let response = self
            .send(
                Method::POST,
                "/api/diagrams",
                Some(document.as_bytes().to_vec()),
                Some(session_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
    }

    /// `PUT` (mark) or `DELETE` (unmark) the diagram's favorite, signed in when a token is given.
    async fn send_favorite(
        &self,
        method: Method,
        diagram_id: &str,
        session_token: Option<&str>,
    ) -> Response {
        self.send(
            method,
            &format!("/api/diagrams/{diagram_id}/favorite"),
            None,
            session_token,
        )
        .await
    }

    /// The user's diagram list, checked to answer 200 with an array.
    async fn list(&self, session_token: &str) -> Vec<Value> {
        let response = self
            .send(Method::GET, "/api/diagrams", None, Some(session_token))
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        match body_json(response).await {
            Value::Array(items) => items,
            other => panic!("the list is an array, not {other}"),
        }
    }

    /// The listed item with this id; panics when the list does not have it.
    async fn listed(&self, diagram_id: &str, session_token: &str) -> Value {
        self.list(session_token)
            .await
            .into_iter()
            .find(|item| item["id"] == diagram_id)
            .expect("the list has the diagram")
    }

    async fn favorite_count_of_diagram(&self, diagram_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM diagram_favorites WHERE diagram_id = ?",
                &[diagram_id],
            )
            .await
    }

    async fn favorite_count_of_user(&self, user_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM diagram_favorites WHERE user_id = ?",
                &[user_id],
            )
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

/// Checks an answer is 204 with an empty body.
async fn assert_no_content(response: Response, case: &str) {
    assert_eq!(response.status(), StatusCode::NO_CONTENT, "{case}");
    assert!(body_bytes(response).await.is_empty(), "{case}: no body");
}

/// Checks an answer is the 404 every missing diagram answers with.
async fn assert_not_found(response: Response, case: &str) {
    assert_eq!(response.status(), StatusCode::NOT_FOUND, "{case}");
    assert_eq!(
        body_json(response).await,
        json!({ "error": { "code": "not_found", "message": "No diagram has this id." } }),
        "{case}"
    );
}

/// A document with some top-level fields changed, written as compact JSON.
fn document_with(document: &str, fields: &[(&str, Value)]) -> String {
    let mut document: Value = serde_json::from_str(document).expect("the fixture is JSON");
    for (field, value) in fields {
        document[*field] = value.clone();
    }
    document.to_string()
}

// AC: DM-10.1
#[tokio::test]
async fn put_and_delete_favorite_answer_204_and_can_be_sent_twice() {
    let server = TestServer::start("twice").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    assert_eq!(
        server.listed(LIBRARY_ID, &server.admin_token).await["is_favorite"],
        false
    );

    for attempt in ["first", "second"] {
        let response = server
            .send_favorite(Method::PUT, LIBRARY_ID, Some(&server.admin_token))
            .await;
        assert_no_content(response, &format!("{attempt} PUT")).await;
        assert_eq!(
            server.listed(LIBRARY_ID, &server.admin_token).await["is_favorite"],
            true,
            "after the {attempt} PUT"
        );
        assert_eq!(server.favorite_count_of_diagram(LIBRARY_ID).await, 1);
    }

    for attempt in ["first", "second"] {
        let response = server
            .send_favorite(Method::DELETE, LIBRARY_ID, Some(&server.admin_token))
            .await;
        assert_no_content(response, &format!("{attempt} DELETE")).await;
        assert_eq!(
            server.listed(LIBRARY_ID, &server.admin_token).await["is_favorite"],
            false,
            "after the {attempt} DELETE"
        );
        assert_eq!(server.favorite_count_of_diagram(LIBRARY_ID).await, 0);
    }
}

// AC: DM-10.1
#[tokio::test]
async fn a_favorite_is_the_users_own() {
    let server = TestServer::start("own").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    let member_document = document_with(
        LIBRARY_DOCUMENT,
        &[
            ("id", json!(MEMBER_DIAGRAM_ID)),
            ("name", json!("Member's library")),
        ],
    );
    server.create(&member_document, &server.member_token).await;
    let response = server
        .send_favorite(Method::PUT, LIBRARY_ID, Some(&server.admin_token))
        .await;
    assert_no_content(response, "the admin's PUT").await;

    // The member's list never shows the admin's diagram, and their own is not a favorite.
    let member_list = server.list(&server.member_token).await;
    assert_eq!(member_list.len(), 1);
    assert_eq!(member_list[0]["id"], MEMBER_DIAGRAM_ID);
    assert_eq!(member_list[0]["is_favorite"], false);

    // The member's PUT and DELETE on the admin's diagram answer as a missing one and leave the
    // admin's favorite.
    let response = server
        .send_favorite(Method::PUT, LIBRARY_ID, Some(&server.member_token))
        .await;
    assert_not_found(response, "the member's PUT on the admin's diagram").await;
    let response = server
        .send_favorite(Method::DELETE, LIBRARY_ID, Some(&server.member_token))
        .await;
    assert_not_found(response, "the member's DELETE on the admin's diagram").await;
    assert_eq!(server.favorite_count_of_user(MEMBER_USER_ID).await, 0);
    assert_eq!(
        server.listed(LIBRARY_ID, &server.admin_token).await["is_favorite"],
        true
    );

    // An unknown id answers 404 to both, and a signed-out request 401.
    for method in [Method::PUT, Method::DELETE] {
        let response = server
            .send_favorite(
                method.clone(),
                UNKNOWN_DIAGRAM_ID,
                Some(&server.admin_token),
            )
            .await;
        assert_not_found(response, &format!("{method} on an unknown id")).await;
        let response = server.send_favorite(method.clone(), LIBRARY_ID, None).await;
        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "{method} without a session"
        );
    }
    assert_eq!(server.favorite_count_of_diagram(LIBRARY_ID).await, 1);
}

// AC: DM-10.4
#[tokio::test]
async fn a_favorite_stays_after_a_rename() {
    let server = TestServer::start("rename").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    let response = server
        .send_favorite(Method::PUT, LIBRARY_ID, Some(&server.admin_token))
        .await;
    assert_no_content(response, "the PUT").await;

    let renamed = document_with(LIBRARY_DOCUMENT, &[("name", json!("City library"))]);
    let response = server
        .send(
            Method::PUT,
            &format!("/api/diagrams/{LIBRARY_ID}?base_revision=1"),
            Some(renamed.into_bytes()),
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::OK);

    let listed = server.listed(LIBRARY_ID, &server.admin_token).await;
    assert_eq!(listed["name"], "City library");
    assert_eq!(listed["revision"], 2);
    assert_eq!(listed["is_favorite"], true);
}

// AC: DM-10.4
#[tokio::test]
async fn deleting_the_diagram_or_the_user_removes_the_favorite_rows() {
    let server = TestServer::start("deleted").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    let member_document = document_with(LIBRARY_DOCUMENT, &[("id", json!(MEMBER_DIAGRAM_ID))]);
    server.create(&member_document, &server.member_token).await;
    for (diagram_id, session_token) in [
        (LIBRARY_ID, &server.admin_token),
        (MEMBER_DIAGRAM_ID, &server.member_token),
    ] {
        let response = server
            .send_favorite(Method::PUT, diagram_id, Some(session_token))
            .await;
        assert_no_content(response, "a PUT").await;
    }
    assert_eq!(server.favorite_count_of_diagram(LIBRARY_ID).await, 1);
    assert_eq!(server.favorite_count_of_user(MEMBER_USER_ID).await, 1);

    // Deleting the diagram takes its favorite rows with it.
    let response = server
        .send(
            Method::DELETE,
            &format!("/api/diagrams/{LIBRARY_ID}"),
            None,
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(server.favorite_count_of_diagram(LIBRARY_ID).await, 0);
    assert_eq!(
        server.favorite_count_of_user(&server.admin_user_id).await,
        0
    );

    // Deleting the member's account takes their favorite rows with it.
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    let response = server
        .send(
            Method::DELETE,
            "/api/account",
            Some(body.to_string().into_bytes()),
            Some(&server.member_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(server.favorite_count_of_user(MEMBER_USER_ID).await, 0);
    assert_eq!(server.favorite_count_of_diagram(MEMBER_DIAGRAM_ID).await, 0);
}
