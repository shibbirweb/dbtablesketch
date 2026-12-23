//! The version API (VH-01.3, VH-01.5, VH-02.2, and the server half of VH-02.3 and VH-03.3) over the
//! real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set), with a fixed clock and the counting hasher. No assertion message prints a token or a
//! user id.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, HOST, ORIGIN, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::versions::routes::TAG_BODY_LIMIT_BYTES;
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

/// The id of the owner's second diagram.
const SECOND_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000d2";

/// An id no diagram and no version has.
const MISSING_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The member the tests add beside the admin, who never sees the admin's diagrams.
const MEMBER_EMAIL: &str = "grace@example.com";

/// `GET /api/diagrams/{diagram_id}/versions/{version_id}`'s answer, with the document as the raw
/// text it holds.
#[derive(Deserialize)]
struct VersionAnswer {
    document: Box<RawValue>,
}

/// A server over a fresh app database with a signed-in admin, who has the online shop diagram at
/// revision 1, and a signed-in member.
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
            database: test_database(&format!("version-api-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            admin_token: String::new(),
            member_token: String::new(),
        };
        server.admin_token = server.set_up_admin().await;
        server.member_token = server.add_signed_in_member().await;
        server.create_diagram(ONLINE_SHOP_DOCUMENT).await;
        server
    }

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
        self.send_with_headers(method, path, body, session_token, &[])
            .await
    }

    async fn send_with_headers(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
        session_token: Option<&str>,
        headers: &[(&str, &str)],
    ) -> Response {
        let mut request = Request::builder().method(method).uri(path);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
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

    /// Stores a new diagram of the admin.
    async fn create_diagram(&self, document: &str) {
        let response = self
            .send(
                Method::POST,
                "/api/diagrams",
                Some(document.as_bytes().to_vec()),
                Some(&self.admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
    }

    /// Saves the admin's online shop from `base_revision`.
    async fn save_online_shop(&self, base_revision: i64, document: &str) {
        let response = self
            .send(
                Method::PUT,
                &format!("/api/diagrams/{ONLINE_SHOP_ID}?base_revision={base_revision}"),
                Some(document.as_bytes().to_vec()),
                Some(&self.admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
    }

    /// Sends a tag of a diagram with this body.
    async fn tag(&self, diagram_id: &str, body: &Value, session_token: &str) -> Response {
        self.send(
            Method::POST,
            &versions_path(diagram_id),
            Some(body.to_string().into_bytes()),
            Some(session_token),
        )
        .await
    }

    /// Tags the admin's online shop at `revision`, which must work, and answers the version's id.
    async fn tag_online_shop(&self, name: &str, revision: i64) -> String {
        let body = json!({ "name": name, "revision": revision });
        let response = self.tag(ONLINE_SHOP_ID, &body, &self.admin_token).await;
        assert_eq!(response.status(), StatusCode::CREATED, "{name}");
        version_id_of(&body_json(response).await)
    }

    async fn list(&self, diagram_id: &str, session_token: &str) -> Response {
        self.send(
            Method::GET,
            &versions_path(diagram_id),
            None,
            Some(session_token),
        )
        .await
    }

    /// The versions of the admin's online shop as the list answers them.
    async fn listed_versions(&self) -> Vec<Value> {
        let response = self.list(ONLINE_SHOP_ID, &self.admin_token).await;
        assert_eq!(response.status(), StatusCode::OK);
        serde_json::from_slice(&body_bytes(response).await).expect("the answer is a list")
    }

    async fn read(&self, diagram_id: &str, version_id: &str, session_token: &str) -> Response {
        self.send(
            Method::GET,
            &version_path(diagram_id, version_id),
            None,
            Some(session_token),
        )
        .await
    }

    /// The document text of a version of the admin's online shop, cut from the answer.
    async fn version_document(&self, version_id: &str) -> String {
        let response = self
            .read(ONLINE_SHOP_ID, version_id, &self.admin_token)
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        let answer: VersionAnswer =
            serde_json::from_slice(&body_bytes(response).await).expect("the answer is a version");
        answer.document.get().to_owned()
    }

    async fn delete(&self, diagram_id: &str, version_id: &str, session_token: &str) -> Response {
        self.send(
            Method::DELETE,
            &version_path(diagram_id, version_id),
            None,
            Some(session_token),
        )
        .await
    }

    /// Moves the clock on, so the next version is newer.
    fn wait_a_minute(&self) {
        self.clock.set(self.clock.now() + Duration::minutes(1));
    }
}

fn versions_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/versions")
}

fn version_path(diagram_id: &str, version_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/versions/{version_id}")
}

fn version_id_of(version: &Value) -> String {
    version["version_id"]
        .as_str()
        .expect("the version has an id")
        .to_owned()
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

/// Checks for a 404 with exactly this message.
async fn assert_not_found(response: Response, message: &str, case: &str) {
    assert_eq!(response.status(), StatusCode::NOT_FOUND, "{case}");
    assert_eq!(
        body_json(response).await,
        json!({ "error": { "code": "not_found", "message": message } }),
        "{case}"
    );
}

/// The online shop document with one top-level field changed, written as compact JSON.
fn online_shop_with(field: &str, value: Value) -> String {
    let mut document: Value =
        serde_json::from_str(ONLINE_SHOP_DOCUMENT).expect("the fixture is JSON");
    document[field] = value;
    document.to_string()
}

/// The fixed clock's time as the API writes it.
fn wire_time_of(clock: &FixedClock) -> String {
    clock.now().format(&Rfc3339).expect("the time formats")
}

// AC: VH-01.3
#[tokio::test]
async fn vh_01_3_tagging_answers_every_field_of_the_new_version() {
    let server = TestServer::start("tag").await;
    let note = "  Orders and payments\nin one table  ";

    let response = server
        .tag(
            ONLINE_SHOP_ID,
            &json!({ "name": "  Before the split ", "note": note, "revision": 1 }),
            &server.admin_token,
        )
        .await;

    assert_eq!(response.status(), StatusCode::CREATED);
    let tagged = body_json(response).await;
    let version_id = version_id_of(&tagged);
    let parsed_id = uuid::Uuid::parse_str(&version_id).expect("the id is a UUID");
    assert_eq!(parsed_id.get_version_num(), 7);
    assert_eq!(
        tagged,
        json!({
            "version_id": version_id,
            "name": "Before the split",
            "note": note,
            "revision": 1,
            "created_at": wire_time_of(&server.clock),
            "author": "Ada Lovelace",
        })
    );
    assert_eq!(server.listed_versions().await, [tagged]);

    // A version without a note, left out or null, has an empty one.
    for body in [
        json!({ "name": "No note", "revision": 1 }),
        json!({ "name": "No note", "note": null, "revision": 1 }),
    ] {
        let response = server.tag(ONLINE_SHOP_ID, &body, &server.admin_token).await;
        assert_eq!(response.status(), StatusCode::CREATED);
        assert_eq!(body_json(response).await["note"], "");
    }
}

// AC: VH-01.3
#[tokio::test]
async fn vh_01_3_another_revision_than_the_stored_one_conflicts_and_stores_nothing() {
    let server = TestServer::start("revision-conflict").await;
    server
        .save_online_shop(1, &online_shop_with("name", json!("Saved again")))
        .await;

    for (case, revision) in [("an older revision", 1), ("a newer revision", 3)] {
        let response = server
            .tag(
                ONLINE_SHOP_ID,
                &json!({ "name": "Release", "revision": revision }),
                &server.admin_token,
            )
            .await;
        assert_eq!(response.status(), StatusCode::CONFLICT, "{case}");
        let error = body_json(response).await["error"].clone();
        assert_eq!(error["code"], "revision_conflict", "{case}");
        assert_eq!(error["revision"], 2, "{case}");
        assert!(server.listed_versions().await.is_empty(), "{case}");
    }
}

// AC: VH-01.3
#[tokio::test]
async fn vh_01_3_a_name_or_note_that_breaks_its_rule_answers_invalid_version_and_stores_nothing() {
    let server = TestServer::start("invalid-version").await;
    // Each character is one code point of two to four bytes.
    let longest_name = "\u{e9}\u{6ce8}\u{1f6d2}\u{fc}".repeat(25);
    let longest_note = "\u{1f6d2}\u{e9}".repeat(1_000);
    let too_long_name = format!("{longest_name}\u{e9}");
    let too_long_note = format!("{longest_note}\u{e9}");

    let refused_cases = [
        (
            "no name",
            json!({ "revision": 1 }),
            json!({ "name": "name_required" }),
        ),
        (
            "an empty name",
            json!({ "name": "", "revision": 1 }),
            json!({ "name": "name_required" }),
        ),
        (
            "only spaces",
            json!({ "name": " \t\n ", "revision": 1 }),
            json!({ "name": "name_required" }),
        ),
        (
            "a name of 101 characters",
            json!({ "name": too_long_name, "revision": 1 }),
            json!({ "name": "name_too_long" }),
        ),
        (
            "a note of 2,001 characters",
            json!({ "name": "Release", "note": too_long_note, "revision": 1 }),
            json!({ "note": "note_too_long" }),
        ),
        (
            "both, with a revision that conflicts too",
            json!({ "name": "", "note": too_long_note, "revision": 9 }),
            json!({ "name": "name_required", "note": "note_too_long" }),
        ),
    ];
    for (case, body, expected_codes) in refused_cases {
        let response = server.tag(ONLINE_SHOP_ID, &body, &server.admin_token).await;
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "{case}"
        );
        let error = body_json(response).await["error"].clone();
        assert_eq!(error["code"], "invalid_version", "{case}");
        let field_codes: Value = error["fields"]
            .as_object()
            .expect("the answer names the fields")
            .iter()
            .map(|(field, field_error)| (field.clone(), field_error["code"].clone()))
            .collect::<serde_json::Map<_, _>>()
            .into();
        assert_eq!(field_codes, expected_codes, "{case}");
        assert!(server.listed_versions().await.is_empty(), "{case}");
    }

    // The longest name, counted without the spaces around it, and the longest note are stored.
    let response = server
        .tag(
            ONLINE_SHOP_ID,
            &json!({ "name": format!(" {longest_name} "), "note": longest_note, "revision": 1 }),
            &server.admin_token,
        )
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    let listed = server.listed_versions().await;
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0]["name"], json!(longest_name));
    assert_eq!(listed[0]["note"], json!(longest_note));
}

#[tokio::test]
async fn a_body_that_is_not_a_tag_or_is_too_large_is_refused_and_stores_nothing() {
    let server = TestServer::start("invalid-body").await;
    let too_large_body =
        json!({ "name": "Release", "revision": 1 }).to_string() + &" ".repeat(TAG_BODY_LIMIT_BYTES);

    for (case, body, status, code) in [
        (
            "not JSON",
            "not JSON".to_owned(),
            StatusCode::BAD_REQUEST,
            "invalid_json",
        ),
        (
            "no revision",
            json!({ "name": "Release" }).to_string(),
            StatusCode::BAD_REQUEST,
            "invalid_json",
        ),
        (
            "a revision that is text",
            json!({ "name": "Release", "revision": "1" }).to_string(),
            StatusCode::BAD_REQUEST,
            "invalid_json",
        ),
        (
            "over the limit",
            too_large_body,
            StatusCode::PAYLOAD_TOO_LARGE,
            "body_too_large",
        ),
    ] {
        let response = server
            .send(
                Method::POST,
                &versions_path(ONLINE_SHOP_ID),
                Some(body.into_bytes()),
                Some(&server.admin_token),
            )
            .await;
        assert_eq!(response.status(), status, "{case}");
        assert_eq!(body_json(response).await["error"]["code"], code, "{case}");
        assert!(server.listed_versions().await.is_empty(), "{case}");
    }
}

// AC: VH-01.5
#[tokio::test]
async fn vh_01_5_after_20_versions_and_50_saves_every_document_is_as_it_was_tagged() {
    let server = TestServer::start("20-versions-50-saves").await;
    let mut tagged_documents = Vec::new();
    let mut document = ONLINE_SHOP_DOCUMENT.trim().to_owned();
    for revision in 1..=50 {
        if revision <= 20 {
            let version_id = server
                .tag_online_shop(&format!("Version {revision}"), revision)
                .await;
            tagged_documents.push((version_id, document));
            server.wait_a_minute();
        }
        document = online_shop_with("name", json!(format!("Save {revision}")));
        server.save_online_shop(revision, &document).await;
    }

    let listed_ids: Vec<String> = server
        .listed_versions()
        .await
        .iter()
        .map(version_id_of)
        .collect();
    let newest_first_ids: Vec<String> = tagged_documents
        .iter()
        .rev()
        .map(|(version_id, _)| version_id.clone())
        .collect();
    assert_eq!(listed_ids, newest_first_ids);
    for (index, (version_id, tagged_document)) in tagged_documents.iter().enumerate() {
        assert!(
            server.version_document(version_id).await == *tagged_document,
            "the document of version {} changed",
            index + 1
        );
    }
}

// AC: VH-01.5
#[tokio::test]
async fn vh_01_5_deleting_the_diagram_deletes_its_versions() {
    let server = TestServer::start("diagram-deleted").await;
    let version_id = server.tag_online_shop("Release", 1).await;

    let response = server
        .send(
            Method::DELETE,
            &format!("/api/diagrams/{ONLINE_SHOP_ID}"),
            None,
            Some(&server.admin_token),
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    let list_response = server.list(ONLINE_SHOP_ID, &server.admin_token).await;
    assert_not_found(list_response, "No diagram has this id.", "the list").await;
    let read_response = server
        .read(ONLINE_SHOP_ID, &version_id, &server.admin_token)
        .await;
    assert_not_found(read_response, "No version has this id.", "the version").await;

    // A new diagram under the same id starts without versions.
    server.create_diagram(ONLINE_SHOP_DOCUMENT).await;
    assert!(server.listed_versions().await.is_empty());
}

// AC: VH-02.2
#[tokio::test]
async fn vh_02_2_the_list_has_the_versions_newest_first_without_documents() {
    let server = TestServer::start("list").await;
    assert!(server.listed_versions().await.is_empty());

    let first_time = wire_time_of(&server.clock);
    let first_id = server.tag_online_shop("First", 1).await;
    server
        .save_online_shop(1, &online_shop_with("name", json!("Saved again")))
        .await;
    server.wait_a_minute();
    let second_id = server.tag_online_shop("Second", 2).await;

    // Compared whole, so a `document` key would fail.
    assert_eq!(
        server.listed_versions().await,
        [
            json!({
                "version_id": second_id,
                "name": "Second",
                "note": "",
                "revision": 2,
                "created_at": wire_time_of(&server.clock),
                "author": "Ada Lovelace",
            }),
            json!({
                "version_id": first_id,
                "name": "First",
                "note": "",
                "revision": 1,
                "created_at": first_time,
                "author": "Ada Lovelace",
            }),
        ]
    );
}

#[tokio::test]
async fn a_version_whose_authors_account_is_gone_has_a_null_author() {
    let server = TestServer::start("no-author").await;
    let version_id = server.tag_online_shop("Release", 1).await;
    server
        .database
        .execute("UPDATE diagram_versions SET author_user_id = NULL", &[])
        .await;

    let listed = server.listed_versions().await;
    assert_eq!(listed[0].get("author"), Some(&Value::Null));
    let response = server
        .read(ONLINE_SHOP_ID, &version_id, &server.admin_token)
        .await;
    assert_eq!(body_json(response).await.get("author"), Some(&Value::Null));
}

// AC: VH-02.2
#[tokio::test]
async fn vh_02_2_another_users_diagram_answers_exactly_as_a_missing_one() {
    let server = TestServer::start("another-user").await;
    let version_id = server.tag_online_shop("Release", 1).await;
    let tag_body = json!({ "name": "Mine now", "revision": 1 });

    for (case, diagram_id) in [
        ("the admin's diagram", ONLINE_SHOP_ID),
        ("a missing diagram", MISSING_ID),
    ] {
        let list_response = server.list(diagram_id, &server.member_token).await;
        assert_not_found(list_response, "No diagram has this id.", case).await;
        let tag_response = server
            .tag(diagram_id, &tag_body, &server.member_token)
            .await;
        assert_not_found(tag_response, "No diagram has this id.", case).await;
        let read_response = server
            .read(diagram_id, &version_id, &server.member_token)
            .await;
        assert_not_found(read_response, "No version has this id.", case).await;
        let delete_response = server
            .delete(diagram_id, &version_id, &server.member_token)
            .await;
        assert_not_found(delete_response, "No version has this id.", case).await;
    }
    assert_eq!(server.listed_versions().await.len(), 1);
}

// AC: VH-02.3
#[tokio::test]
async fn vh_02_3_a_deleted_version_is_not_found_and_the_others_stay() {
    let server = TestServer::start("delete").await;
    let kept_id = server.tag_online_shop("Kept", 1).await;
    let deleted_id = server.tag_online_shop("Deleted", 1).await;

    let response = server
        .delete(ONLINE_SHOP_ID, &deleted_id, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert!(body_bytes(response).await.is_empty());

    let read_response = server
        .read(ONLINE_SHOP_ID, &deleted_id, &server.admin_token)
        .await;
    assert_not_found(read_response, "No version has this id.", "read").await;
    let delete_response = server
        .delete(ONLINE_SHOP_ID, &deleted_id, &server.admin_token)
        .await;
    assert_not_found(delete_response, "No version has this id.", "delete again").await;

    let listed = server.listed_versions().await;
    assert_eq!(listed.len(), 1);
    assert_eq!(version_id_of(&listed[0]), kept_id);
    assert_eq!(
        server.version_document(&kept_id).await,
        ONLINE_SHOP_DOCUMENT.trim()
    );
}

// AC: VH-03.3
#[tokio::test]
async fn vh_03_3_a_version_answers_its_document_byte_for_byte_after_the_diagram_changed() {
    let server = TestServer::start("read").await;
    let version_id = server.tag_online_shop("Release", 1).await;
    let tagged_at = wire_time_of(&server.clock);
    server.wait_a_minute();
    server
        .save_online_shop(1, &online_shop_with("name", json!("Changed shop")))
        .await;

    // The answer holds the document's JSON value: only the whitespace around it is left out.
    assert_eq!(
        server.version_document(&version_id).await,
        ONLINE_SHOP_DOCUMENT.trim()
    );
    let response = server
        .read(ONLINE_SHOP_ID, &version_id, &server.admin_token)
        .await;
    let mut version = body_json(response).await;
    version
        .as_object_mut()
        .expect("the answer is an object")
        .remove("document");
    assert_eq!(
        version,
        json!({
            "version_id": version_id,
            "name": "Release",
            "note": "",
            "revision": 1,
            "created_at": tagged_at,
            "author": "Ada Lovelace",
        })
    );
}

// AC: VH-03.3
#[tokio::test]
async fn vh_03_3_an_unknown_version_or_one_of_another_diagram_is_not_found() {
    let server = TestServer::start("unknown-version").await;
    let version_id = server.tag_online_shop("Release", 1).await;
    server
        .create_diagram(&online_shop_with("id", json!(SECOND_DIAGRAM_ID)))
        .await;

    for (case, diagram_id, asked_id) in [
        ("an unknown version", ONLINE_SHOP_ID, MISSING_ID),
        (
            "a version of another diagram",
            SECOND_DIAGRAM_ID,
            version_id.as_str(),
        ),
    ] {
        let read_response = server.read(diagram_id, asked_id, &server.admin_token).await;
        assert_not_found(read_response, "No version has this id.", case).await;
        let delete_response = server
            .delete(diagram_id, asked_id, &server.admin_token)
            .await;
        assert_not_found(delete_response, "No version has this id.", case).await;
    }
    assert_eq!(server.listed_versions().await.len(), 1);
}

#[tokio::test]
async fn a_tag_or_delete_from_another_origin_is_refused_and_changes_nothing() {
    let server = TestServer::start("cross-origin").await;
    let version_id = server.tag_online_shop("Release", 1).await;
    let foreign_headers = [
        (HOST.as_str(), "localhost:8080"),
        (ORIGIN.as_str(), "https://attacker.example.net"),
    ];
    let tag_body = json!({ "name": "Not mine", "revision": 1 }).to_string();

    for (method, path, body) in [
        (
            Method::POST,
            versions_path(ONLINE_SHOP_ID),
            Some(tag_body.into_bytes()),
        ),
        (
            Method::DELETE,
            version_path(ONLINE_SHOP_ID, &version_id),
            None,
        ),
    ] {
        let case = method.to_string();
        let response = server
            .send_with_headers(
                method,
                &path,
                body,
                Some(&server.admin_token),
                &foreign_headers,
            )
            .await;
        assert_eq!(response.status(), StatusCode::FORBIDDEN, "{case}");
        assert_eq!(
            body_json(response).await["error"]["code"],
            "cross_origin",
            "{case}"
        );
    }
    let listed = server.listed_versions().await;
    assert_eq!(listed.len(), 1);
    assert_eq!(version_id_of(&listed[0]), version_id);
}
