//! The diagram API (SV-06.1 to SV-06.5, SV-06.7, and SV-06.6's answer to another user's id) over
//! the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and the counting hasher. No
//! assertion message prints a token or a user id.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde::Deserialize;
use serde_json::value::RawValue;
use serde_json::{Value, json};
use time::Duration;
use time::format_description::well_known::Rfc3339;
use tower::ServiceExt;

use common::{CountingPasswordHasher, FixedClock, TestDatabase, test_database, valid_password};

/// The online shop diagram, as the design parity tests open it (a trailing newline included).
const ONLINE_SHOP_DOCUMENT: &str =
    include_str!("../../../apps/web/tests/design-parity/fixtures/online-shop.dbts.json");

/// The online shop document's `id`.
const ONLINE_SHOP_ID: &str = "design-parity-online-shop";

/// An id no diagram has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The member the tests add beside the admin, whose diagrams the admin never sees.
const MEMBER_EMAIL: &str = "grace@example.com";

/// `GET /api/diagrams/{diagram_id}`'s answer, with the document as the raw text it holds.
#[derive(Deserialize)]
struct DiagramAnswer {
    revision: i64,
    updated_at: String,
    document: Box<RawValue>,
}

/// A server over a fresh app database with a signed-in admin and a signed-in member.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    admin_token: String,
    member_token: String,
    /// The diagram size bound the router is built with (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`).
    max_diagram_bytes: usize,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("diagram-api-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            admin_token: String::new(),
            member_token: String::new(),
            max_diagram_bytes: DEFAULT_MAX_DIAGRAM_BYTES,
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
        .with_max_diagram_bytes(self.max_diagram_bytes)
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
        session_token: Option<&str>,
    ) -> Response {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body)),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        build_router(self.state())
            .oneshot(request)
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
                    "0193b8a0-0000-7000-8000-000000000002",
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

    async fn create(&self, document: &str, session_token: &str) -> Response {
        self.send(
            Method::POST,
            "/api/diagrams",
            Some(document.as_bytes().to_vec()),
            Some(session_token),
        )
        .await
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

    async fn save(
        &self,
        diagram_id: &str,
        base_revision: i64,
        document: &str,
        session_token: &str,
    ) -> Response {
        self.send(
            Method::PUT,
            &format!("/api/diagrams/{diagram_id}?base_revision={base_revision}"),
            Some(document.as_bytes().to_vec()),
            Some(session_token),
        )
        .await
    }

    async fn delete(&self, diagram_id: &str, session_token: &str) -> Response {
        self.send(
            Method::DELETE,
            &format!("/api/diagrams/{diagram_id}"),
            None,
            Some(session_token),
        )
        .await
    }

    /// The admin's stored diagram, read through the API.
    async fn read_answer(&self, diagram_id: &str) -> DiagramAnswer {
        let response = self.read(diagram_id, &self.admin_token).await;
        assert_eq!(response.status(), StatusCode::OK);
        serde_json::from_slice(&body_bytes(response).await).expect("the answer is a diagram")
    }

    /// The document text stored for this id, straight from the table.
    async fn stored_document(&self, diagram_id: &str) -> String {
        self.database
            .text("SELECT document FROM diagrams WHERE id = ?", &[diagram_id])
            .await
    }

    async fn diagram_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM diagrams", &[])
            .await
    }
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

/// The online shop document with one top-level field changed, written as compact JSON.
fn online_shop_with(field: &str, value: Value) -> String {
    let mut document: Value =
        serde_json::from_str(ONLINE_SHOP_DOCUMENT).expect("the fixture is JSON");
    document[field] = value;
    document.to_string()
}

/// The online shop document without one top-level field, written as compact JSON.
fn online_shop_without(field: &str) -> String {
    let mut document: Value =
        serde_json::from_str(ONLINE_SHOP_DOCUMENT).expect("the fixture is JSON");
    document
        .as_object_mut()
        .expect("the fixture is an object")
        .remove(field);
    document.to_string()
}

/// The fixed clock's time as the API writes it.
fn wire_time_of(clock: &FixedClock) -> String {
    clock.now().format(&Rfc3339).expect("the time formats")
}

// AC: SV-06.1
#[tokio::test]
async fn creating_a_diagram_answers_its_id_and_revision_1_and_a_taken_id_changes_nothing() {
    let server = TestServer::start("create").await;

    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    assert_eq!(
        body_json(response).await,
        json!({
            "id": ONLINE_SHOP_ID,
            "revision": 1,
            "updated_at": wire_time_of(&server.clock),
        })
    );

    // The same id again, from the same user or another one (decision D2), keeps the first.
    let renamed = online_shop_with("name", json!("Renamed shop"));
    for (case, session_token) in [
        ("the same user", &server.admin_token),
        ("another user", &server.member_token),
    ] {
        let response = server.create(&renamed, session_token).await;
        assert_eq!(response.status(), StatusCode::CONFLICT, "{case}");
        assert_eq!(
            body_json(response).await["error"]["code"],
            "diagram_exists",
            "{case}"
        );
    }
    assert_eq!(server.diagram_count().await, 1);
    let stored = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(stored.revision, 1);
    assert_eq!(
        server.stored_document(ONLINE_SHOP_ID).await,
        ONLINE_SHOP_DOCUMENT
    );
}

// AC: SV-06.2
#[tokio::test]
async fn reading_a_diagram_answers_the_saved_document_byte_for_byte() {
    let server = TestServer::start("read").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    // The table holds the bytes received, the trailing newline too.
    assert_eq!(
        server.stored_document(ONLINE_SHOP_ID).await,
        ONLINE_SHOP_DOCUMENT
    );
    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 1);
    assert_eq!(answer.updated_at, wire_time_of(&server.clock));
    // The answer holds the document's JSON value as those bytes: only the whitespace around the
    // value, which is not part of it, is left out.
    assert_eq!(answer.document.get(), ONLINE_SHOP_DOCUMENT.trim());
}

// AC: SV-06.3
#[tokio::test]
async fn saving_from_the_stored_revision_answers_the_next_revision_and_a_later_time() {
    let server = TestServer::start("save").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    let created_at = wire_time_of(&server.clock);

    server.clock.set(server.clock.now() + Duration::minutes(5));
    let renamed = online_shop_with("name", json!("Renamed shop"));
    let response = server
        .save(ONLINE_SHOP_ID, 1, &renamed, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    let saved = body_json(response).await;
    assert_eq!(
        saved,
        json!({
            "revision": 2,
            "updated_at": wire_time_of(&server.clock),
            "visibility": "private",
            "share_id": null
        })
    );
    assert_ne!(saved["updated_at"], json!(created_at));

    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 2);
    assert_eq!(answer.document.get(), renamed);
}

// AC: SV-06.4
#[tokio::test]
async fn saving_from_an_older_revision_answers_the_stored_revision_and_changes_nothing() {
    let server = TestServer::start("conflict").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    let first_save = online_shop_with("name", json!("First save"));
    let response = server
        .save(ONLINE_SHOP_ID, 1, &first_save, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::OK);

    let late_save = online_shop_with("name", json!("Late save"));
    let response = server
        .save(ONLINE_SHOP_ID, 1, &late_save, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CONFLICT);
    let error = body_json(response).await["error"].clone();
    assert_eq!(error["code"], "revision_conflict");
    assert_eq!(error["revision"], 2);
    assert_eq!(
        error["message"],
        "This diagram was changed since you opened it."
    );

    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 2);
    assert_eq!(answer.document.get(), first_save);
}

// AC: SV-06.4
#[tokio::test]
async fn two_saves_at_once_from_the_same_revision_give_one_save_and_one_conflict() {
    let server = TestServer::start("saves-at-once").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let first_document = online_shop_with("name", json!("First tab"));
    let second_document = online_shop_with("name", json!("Second tab"));
    let (first_response, second_response) = tokio::join!(
        server.save(ONLINE_SHOP_ID, 1, &first_document, &server.admin_token),
        server.save(ONLINE_SHOP_ID, 1, &second_document, &server.admin_token),
    );
    let mut statuses = [first_response.status(), second_response.status()];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::CONFLICT]);

    let winning_document = if first_response.status() == StatusCode::OK {
        &first_document
    } else {
        &second_document
    };
    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 2);
    assert_eq!(answer.document.get(), winning_document);
}

// AC: SV-06.5
#[tokio::test]
async fn a_deleted_diagram_answers_not_found_to_read_save_and_delete() {
    let server = TestServer::start("delete").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let response = server.delete(ONLINE_SHOP_ID, &server.admin_token).await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert!(body_bytes(response).await.is_empty());
    assert_eq!(server.diagram_count().await, 0);

    let responses = [
        (
            "read",
            server.read(ONLINE_SHOP_ID, &server.admin_token).await,
        ),
        (
            "save",
            server
                .save(ONLINE_SHOP_ID, 1, ONLINE_SHOP_DOCUMENT, &server.admin_token)
                .await,
        ),
        (
            "delete",
            server.delete(ONLINE_SHOP_ID, &server.admin_token).await,
        ),
    ];
    for (case, response) in responses {
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{case}");
        assert_eq!(
            body_json(response).await,
            json!({ "error": { "code": "not_found", "message": "No diagram has this id." } }),
            "{case}"
        );
    }
    assert_eq!(server.diagram_count().await, 0);
}

// AC: CM-03.7
#[tokio::test]
async fn a_code_mode_text_is_stored_and_returned_byte_for_byte() {
    let server = TestServer::start("code-mode-text").await;
    let dbml_text = "// Bücher 📝\r\n\r\nTable users {\r\n\tid bigint [pk]  \r\n}\n\n  ";
    let with_text = online_shop_with("dbml_text", json!(dbml_text));
    let response = server.create(&with_text, &server.admin_token).await;
    assert_eq!(response.status(), StatusCode::CREATED);
    assert_eq!(server.stored_document(ONLINE_SHOP_ID).await, with_text);
    let response = server.read(ONLINE_SHOP_ID, &server.admin_token).await;
    assert_eq!(
        body_json(response).await["document"]["dbml_text"],
        json!(dbml_text)
    );

    let changed_text = format!("{dbml_text}// one more line");
    let changed = online_shop_with("dbml_text", json!(changed_text));
    let response = server
        .save(ONLINE_SHOP_ID, 1, &changed, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(server.stored_document(ONLINE_SHOP_ID).await, changed);
}

// AC: SV-06.7
#[tokio::test]
async fn a_body_that_is_not_a_document_or_is_too_new_is_refused_and_not_stored() {
    let server = TestServer::start("invalid-documents").await;
    let cases = [
        (
            "not JSON",
            "this is not JSON".to_owned(),
            "invalid_document",
        ),
        (
            "another format",
            online_shop_with("format", json!("another-format")),
            "invalid_document",
        ),
        (
            "no schema",
            online_shop_without("schema"),
            "invalid_document",
        ),
        (
            "a newer format version",
            online_shop_with("format_version", json!(999)),
            "format_too_new",
        ),
    ];
    for (case, document, code) in &cases {
        let response = server.create(document, &server.admin_token).await;
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "{case}"
        );
        assert_eq!(body_json(response).await["error"]["code"], *code, "{case}");
    }
    assert_eq!(server.diagram_count().await, 0);

    // Saving any of them over a stored diagram keeps the stored one.
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    for (case, document, code) in &cases {
        let response = server
            .save(ONLINE_SHOP_ID, 1, document, &server.admin_token)
            .await;
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "{case}"
        );
        assert_eq!(body_json(response).await["error"]["code"], *code, "{case}");
    }
    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 1);
    assert_eq!(
        server.stored_document(ONLINE_SHOP_ID).await,
        ONLINE_SHOP_DOCUMENT
    );
}

// AC: SV-06.7
#[tokio::test]
async fn saving_another_diagrams_document_answers_invalid_document() {
    let server = TestServer::start("another-document").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let other_document = online_shop_with("id", json!(MISSING_DIAGRAM_ID));
    let response = server
        .save(ONLINE_SHOP_ID, 1, &other_document, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(
        body_json(response).await["error"]["code"],
        "invalid_document"
    );
    assert_eq!(server.read_answer(ONLINE_SHOP_ID).await.revision, 1);
}

// AC: SV-06.6
#[tokio::test]
async fn another_users_diagram_answers_exactly_as_a_missing_one() {
    let server = TestServer::start("another-user").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    for diagram_id in [ONLINE_SHOP_ID, MISSING_DIAGRAM_ID] {
        let case = if diagram_id == ONLINE_SHOP_ID {
            "the admin's diagram"
        } else {
            "a missing diagram"
        };
        let document = online_shop_with("id", json!(diagram_id));
        let responses = [
            ("read", server.read(diagram_id, &server.member_token).await),
            (
                "save",
                server
                    .save(diagram_id, 1, &document, &server.member_token)
                    .await,
            ),
            (
                "delete",
                server.delete(diagram_id, &server.member_token).await,
            ),
        ];
        for (request, response) in responses {
            assert_eq!(
                response.status(),
                StatusCode::NOT_FOUND,
                "{request} of {case}"
            );
            assert_eq!(
                body_json(response).await,
                json!({ "error": { "code": "not_found", "message": "No diagram has this id." } }),
                "{request} of {case}"
            );
        }
    }
    let answer = server.read_answer(ONLINE_SHOP_ID).await;
    assert_eq!(answer.revision, 1);
    assert_eq!(
        server.stored_document(ONLINE_SHOP_ID).await,
        ONLINE_SHOP_DOCUMENT
    );
}

#[tokio::test]
async fn every_diagram_request_needs_a_session() {
    let server = TestServer::start("signed-out").await;
    let document = Some(ONLINE_SHOP_DOCUMENT.as_bytes().to_vec());
    let diagram_path = format!("/api/diagrams/{ONLINE_SHOP_ID}");
    let save_path = format!("{diagram_path}?base_revision=1");
    let requests = [
        (Method::POST, "/api/diagrams", document.clone()),
        (Method::GET, diagram_path.as_str(), None),
        (Method::PUT, save_path.as_str(), document),
        (Method::DELETE, diagram_path.as_str(), None),
    ];
    for (method, path, body) in requests {
        let case = method.to_string();
        let response = server.send(method, path, body, None).await;
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED, "{case}");
        assert_eq!(
            body_json(response).await["error"]["code"],
            "unauthenticated",
            "{case}"
        );
    }
    assert_eq!(server.diagram_count().await, 0);
}

#[tokio::test]
async fn a_save_without_a_whole_number_base_revision_names_the_field() {
    let server = TestServer::start("base-revision").await;
    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let diagram_path = format!("/api/diagrams/{ONLINE_SHOP_ID}");
    for path in [
        diagram_path.clone(),
        format!("{diagram_path}?base_revision=one"),
    ] {
        let response = server
            .send(
                Method::PUT,
                &path,
                Some(ONLINE_SHOP_DOCUMENT.as_bytes().to_vec()),
                Some(&server.admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let error = body_json(response).await["error"].clone();
        assert_eq!(error["code"], "invalid_fields");
        assert_eq!(
            error["fields"]["base_revision"]["code"],
            "base_revision_required"
        );
    }
    assert_eq!(server.read_answer(ONLINE_SHOP_ID).await.revision, 1);
}

// AC: SV-05.8
#[tokio::test]
async fn sv_05_8_a_document_over_the_bound_answers_diagram_too_large() {
    let mut server = TestServer::start("too-large").await;
    server.max_diagram_bytes = ONLINE_SHOP_DOCUMENT.len();
    let one_byte_over = format!("{ONLINE_SHOP_DOCUMENT} ");

    let response = server.create(&one_byte_over, &server.admin_token).await;
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    let error = body_json(response).await["error"].clone();
    assert_eq!(error["code"], "diagram_too_large");
    assert_eq!(
        error["message"],
        "This diagram is larger than this server takes."
    );
    assert_eq!(server.diagram_count().await, 0);

    let response = server
        .create(ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(
        response.status(),
        StatusCode::CREATED,
        "a document at the bound is taken"
    );

    let response = server
        .save(ONLINE_SHOP_ID, 1, &one_byte_over, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(
        body_json(response).await["error"]["code"],
        "diagram_too_large"
    );
    assert_eq!(server.read_answer(ONLINE_SHOP_ID).await.revision, 1);
    assert_eq!(
        server.stored_document(ONLINE_SHOP_ID).await,
        ONLINE_SHOP_DOCUMENT
    );

    let response = server
        .save(ONLINE_SHOP_ID, 1, ONLINE_SHOP_DOCUMENT, &server.admin_token)
        .await;
    assert_eq!(
        response.status(),
        StatusCode::OK,
        "a save at the bound is taken"
    );
}

// AC: SV-05.8
#[tokio::test]
async fn sv_05_8_the_bound_is_64_mib_unless_set() {
    let server = TestServer::start("default-bound").await;
    assert_eq!(DEFAULT_MAX_DIAGRAM_BYTES, 64 * 1024 * 1024);
    assert_eq!(
        server.database.state().max_diagram_bytes,
        DEFAULT_MAX_DIAGRAM_BYTES
    );
    let one_byte_over = vec![b' '; DEFAULT_MAX_DIAGRAM_BYTES + 1];
    let response = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(one_byte_over),
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(
        body_json(response).await["error"]["code"],
        "diagram_too_large"
    );
    assert_eq!(server.diagram_count().await, 0);
}
