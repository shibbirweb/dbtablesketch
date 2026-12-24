//! The diagram list (SV-06.6, SV-06.12), a restart on the same database (SV-06.8's Rust half) and
//! 50 saves at once (SV-07.6) over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and the counting hasher. No
//! assertion message prints a token or a user id.

mod common;

use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use time::format_description::well_known::Rfc3339;
use tower::ServiceExt;

use common::{CountingPasswordHasher, FixedClock, TestDatabase, test_database, valid_password};

/// The online shop diagram, as the design parity tests open it.
const ONLINE_SHOP_DOCUMENT: &str =
    include_str!("../../../apps/web/tests/design-parity/fixtures/online-shop.dbts.json");

/// The online shop document's `id`.
const ONLINE_SHOP_ID: &str = "design-parity-online-shop";

/// A small library diagram with seven tables, three relationships and a description (SV-06.12).
const LIBRARY_DOCUMENT: &str = include_str!("fixtures/library-seven-tables.dbts.json");

/// The library document's `id`.
const LIBRARY_ID: &str = "0193b8a0-0000-7000-8000-000000000701";

/// The library document's description.
const LIBRARY_DESCRIPTION: &str = "Books, members and loans across the city's branches.";

/// The member the tests add beside the admin, whose diagrams the admin never sees.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The member's user id.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// Every field of a list item, and nothing else: never the document.
const LIST_ITEM_FIELDS: [&str; 12] = [
    "created_at",
    "description",
    "dialect",
    "id",
    "is_favorite",
    "name",
    "revision",
    "share_id",
    "table_count",
    "thumbnail_revision",
    "updated_at",
    "visibility",
];

/// How many diagrams SV-07.6 saves at the same time.
const SAVES_AT_ONCE: usize = 50;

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
            database: test_database(&format!("diagram-list-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            admin_token: String::new(),
            member_token: String::new(),
        };
        server.admin_token = server.set_up_admin().await;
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

    /// Stores a member straight in the table, since only setup creates users so far, signs them
    /// in and answers their session token.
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

    /// Saves a diagram from `base_revision` and checks it answered 200.
    async fn save(
        &self,
        diagram_id: &str,
        base_revision: i64,
        document: &str,
        session_token: &str,
    ) {
        let response = self
            .send(
                Method::PUT,
                &format!("/api/diagrams/{diagram_id}?base_revision={base_revision}"),
                Some(document.as_bytes().to_vec()),
                Some(session_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
    }

    async fn read(&self, diagram_id: &str, session_token: &str) -> Response {
        self.send(
            Method::GET,
            &format!("/api/diagrams/{diagram_id}"),
            None,
            Some(session_token),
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

    /// The admin's user id, read from the table.
    async fn admin_user_id(&self) -> String {
        self.database
            .text("SELECT id FROM users WHERE email = ?", &["ada@example.com"])
            .await
    }

    /// Marks a diagram as a favorite of a user straight in the table, since the favorite route
    /// (DM-10.1) refuses a row for another user's diagram, which these tests need.
    async fn add_favorite(&self, diagram_id: &str, user_id: &str) {
        let changed = self
            .database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) VALUES (?, ?, ?)",
                &[diagram_id, user_id, "2026-12-16T10:00:00Z"],
            )
            .await;
        assert_eq!(changed, 1);
    }

    async fn favorite_count(&self, diagram_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM diagram_favorites WHERE diagram_id = ?",
                &[diagram_id],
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

/// A document with some top-level fields changed, written as compact JSON.
fn document_with(document: &str, fields: &[(&str, Value)]) -> String {
    let mut document: Value = serde_json::from_str(document).expect("the fixture is JSON");
    for (field, value) in fields {
        document[*field] = value.clone();
    }
    document.to_string()
}

/// The fixed clock's time as the API writes it.
fn wire_time_of(clock: &FixedClock) -> String {
    clock.now().format(&Rfc3339).expect("the time formats")
}

/// The ids of a list, in its order.
fn listed_ids(items: &[Value]) -> Vec<&str> {
    items
        .iter()
        .map(|item| item["id"].as_str().expect("each item has an id"))
        .collect()
}

/// The field names of a list item, sorted.
fn field_names(item: &Value) -> Vec<&str> {
    let mut names: Vec<&str> = item
        .as_object()
        .expect("each item is an object")
        .keys()
        .map(String::as_str)
        .collect();
    names.sort_unstable();
    names
}

/// The library document under another id and name, for a diagram of its own.
fn library_copy(diagram_id: &str, name: &str) -> String {
    document_with(
        LIBRARY_DOCUMENT,
        &[("id", json!(diagram_id)), ("name", json!(name))],
    )
}

// AC: SV-06.6
#[tokio::test]
async fn each_user_lists_only_their_own_diagrams_newest_first_without_documents() {
    let server = TestServer::start("own-diagrams").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    let library_created_at = wire_time_of(&server.clock);
    server.clock.set(server.clock.now() + Duration::minutes(1));
    server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    let online_shop_created_at = wire_time_of(&server.clock);
    server.clock.set(server.clock.now() + Duration::minutes(1));
    let member_diagram_id = "0193b8a0-0000-7000-8000-000000000702";
    server
        .create(
            &library_copy(member_diagram_id, "Member's library"),
            &server.member_token,
        )
        .await;

    let admin_list = server.list(&server.admin_token).await;
    assert_eq!(listed_ids(&admin_list), [ONLINE_SHOP_ID, LIBRARY_ID]);
    assert_eq!(admin_list[0]["name"], "Online shop");
    assert_eq!(admin_list[0]["dialect"], "postgresql");
    assert_eq!(admin_list[0]["revision"], 1);
    assert_eq!(admin_list[0]["updated_at"], json!(online_shop_created_at));
    assert_eq!(admin_list[1]["name"], "Library");
    assert_eq!(admin_list[1]["updated_at"], json!(library_created_at));
    for item in &admin_list {
        assert_eq!(field_names(item), LIST_ITEM_FIELDS);
        assert!(item.get("document").is_none());
    }

    let member_list = server.list(&server.member_token).await;
    assert_eq!(listed_ids(&member_list), [member_diagram_id]);
    assert_eq!(member_list[0]["name"], "Member's library");

    // A save moves the diagram first.
    server.clock.set(server.clock.now() + Duration::minutes(5));
    let renamed = document_with(LIBRARY_DOCUMENT, &[("name", json!("Library v2"))]);
    server
        .save(LIBRARY_ID, 1, &renamed, &server.admin_token)
        .await;
    let admin_list = server.list(&server.admin_token).await;
    assert_eq!(listed_ids(&admin_list), [LIBRARY_ID, ONLINE_SHOP_ID]);
    assert_eq!(admin_list[0]["name"], "Library v2");
    assert_eq!(admin_list[0]["revision"], 2);
    assert_eq!(
        admin_list[0]["updated_at"],
        json!(wire_time_of(&server.clock))
    );
    assert_eq!(
        listed_ids(&server.list(&server.member_token).await),
        [member_diagram_id]
    );
}

// AC: SV-06.6
#[tokio::test]
async fn a_user_without_diagrams_lists_none_and_a_signed_out_request_answers_401() {
    let server = TestServer::start("empty-and-signed-out").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;

    assert!(server.list(&server.member_token).await.is_empty());
    let response = server.send(Method::GET, "/api/diagrams", None, None).await;
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

// AC: SV-06.12
#[tokio::test]
async fn the_list_gives_the_fields_read_from_the_document_and_the_users_favorites() {
    // The fixture, as the core reads it, has seven tables and a description.
    let read = read_document(LIBRARY_DOCUMENT.as_bytes()).expect("the core reads the fixture");
    assert!(!read.is_read_only);
    assert_eq!(read.diagram.schema.tables.len(), 7);
    assert_eq!(read.diagram.description, LIBRARY_DESCRIPTION);

    let server = TestServer::start("list-fields").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    let created_at = wire_time_of(&server.clock);
    let member_diagram_id = "0193b8a0-0000-7000-8000-000000000702";
    server
        .create(
            &library_copy(member_diagram_id, "Member's library"),
            &server.member_token,
        )
        .await;
    let member_list_before = server.list(&server.member_token).await;

    let admin_list = server.list(&server.admin_token).await;
    assert_eq!(
        admin_list,
        [json!({
            "id": LIBRARY_ID,
            "name": "Library",
            "description": LIBRARY_DESCRIPTION,
            "dialect": "postgresql",
            "revision": 1,
            "table_count": 7,
            "created_at": created_at,
            "updated_at": created_at,
            "visibility": "private",
            "share_id": null,
            "thumbnail_revision": null,
            "is_favorite": false,
        })]
    );

    // Another user's favorite row does not mark it for the owner; the owner's own row does.
    server.add_favorite(LIBRARY_ID, MEMBER_USER_ID).await;
    assert_eq!(
        server.list(&server.admin_token).await[0]["is_favorite"],
        false
    );
    server
        .add_favorite(LIBRARY_ID, &server.admin_user_id().await)
        .await;
    assert_eq!(
        server.list(&server.admin_token).await[0]["is_favorite"],
        true
    );
    assert_eq!(server.list(&server.member_token).await, member_list_before);

    // A save with a new name and description shows them; the creation time stays.
    server.clock.set(server.clock.now() + Duration::minutes(5));
    let changed = document_with(
        LIBRARY_DOCUMENT,
        &[
            ("name", json!("City library")),
            ("description", json!("Every branch, after the merger.")),
        ],
    );
    server
        .save(LIBRARY_ID, 1, &changed, &server.admin_token)
        .await;
    let admin_list = server.list(&server.admin_token).await;
    assert_eq!(admin_list[0]["name"], "City library");
    assert_eq!(
        admin_list[0]["description"],
        "Every branch, after the merger."
    );
    assert_eq!(admin_list[0]["table_count"], 7);
    assert_eq!(admin_list[0]["revision"], 2);
    assert_eq!(admin_list[0]["created_at"], json!(created_at));
    assert_eq!(
        admin_list[0]["updated_at"],
        json!(wire_time_of(&server.clock))
    );
    assert_eq!(admin_list[0]["is_favorite"], true);
}

// AC: SV-06.8
#[tokio::test]
async fn a_new_state_on_the_same_database_answers_the_same_bytes_after_a_restart() {
    let mut server = TestServer::start("restart").await;
    server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    server.clock.set(server.clock.now() + Duration::minutes(5));
    let edited = document_with(ONLINE_SHOP_DOCUMENT, &[("name", json!("Edited shop"))]);
    server
        .save(ONLINE_SHOP_ID, 1, &edited, &server.admin_token)
        .await;
    let response = server.read(ONLINE_SHOP_ID, &server.admin_token).await;
    assert_eq!(response.status(), StatusCode::OK);
    let before_restart = body_bytes(response).await;
    let list_before_restart = server.list(&server.admin_token).await;

    // New connections on the same file or database, and a new state over them.
    server.database.reopen().await;
    let response = server.read(ONLINE_SHOP_ID, &server.admin_token).await;
    assert_eq!(response.status(), StatusCode::OK);
    let after_restart = body_bytes(response).await;
    assert_eq!(after_restart, before_restart);
    let answer: Value = serde_json::from_slice(&after_restart).expect("the answer is JSON");
    assert_eq!(answer["revision"], 2);
    assert_eq!(answer["document"]["name"], "Edited shop");
    assert_eq!(server.list(&server.admin_token).await, list_before_restart);
}

// AC: SV-07.6
#[tokio::test(flavor = "multi_thread", worker_threads = 8)]
async fn fifty_saves_of_different_diagrams_at_the_same_time_all_answer_200() {
    let server = TestServer::start("saves-at-once").await;
    let diagram_ids: Vec<String> = (1..=SAVES_AT_ONCE)
        .map(|number| format!("0193b8a0-0000-7000-8000-{number:012}"))
        .collect();
    for diagram_id in &diagram_ids {
        server
            .create(&library_copy(diagram_id, "Library"), &server.admin_token)
            .await;
    }

    let router = server.router();
    let saves: Vec<_> = diagram_ids
        .iter()
        .map(|diagram_id| {
            let router = router.clone();
            let request = api_request(
                Method::PUT,
                &format!("/api/diagrams/{diagram_id}?base_revision=1"),
                Some(library_copy(diagram_id, "Saved library").into_bytes()),
                Some(&server.admin_token),
            );
            tokio::spawn(async move {
                let response = router
                    .oneshot(request)
                    .await
                    .expect("the router always answers");
                let status = response.status();
                (status, body_bytes(response).await)
            })
        })
        .collect();
    for save in saves {
        let (status, body) = save.await.expect("the save task finishes");
        assert_eq!(status, StatusCode::OK, "{}", String::from_utf8_lossy(&body));
    }

    for diagram_id in &diagram_ids {
        let response = server.read(diagram_id, &server.admin_token).await;
        assert_eq!(response.status(), StatusCode::OK);
        let answer = body_json(response).await;
        assert_eq!(answer["revision"], 2);
        assert_eq!(answer["document"]["name"], "Saved library");
    }
}

#[tokio::test]
async fn deleting_a_diagram_deletes_its_favorite_rows() {
    let server = TestServer::start("delete-favorites").await;
    server.create(LIBRARY_DOCUMENT, &server.admin_token).await;
    server
        .add_favorite(LIBRARY_ID, &server.admin_user_id().await)
        .await;
    assert_eq!(server.favorite_count(LIBRARY_ID).await, 1);

    let response = server
        .send(
            Method::DELETE,
            &format!("/api/diagrams/{LIBRARY_ID}"),
            None,
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(server.favorite_count(LIBRARY_ID).await, 0);
}
