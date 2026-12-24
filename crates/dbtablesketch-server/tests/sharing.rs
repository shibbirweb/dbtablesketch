//! Public and private diagrams (SH-01.1 to SH-01.4, SH-01.8, SH-02.4) over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a
//! fixed clock and the counting hasher. No assertion message prints a token or a user id.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{
    CACHE_CONTROL, CONTENT_TYPE, COOKIE, ETAG, IF_NONE_MATCH, LOCATION, SET_COOKIE,
};
use axum::http::{HeaderMap, Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, TestDatabase, fixed_now, test_database, valid_password,
};

/// A small library diagram with seven tables.
const LIBRARY_DOCUMENT: &str = include_str!("fixtures/library-seven-tables.dbts.json");

/// The library document's `id`.
const LIBRARY_ID: &str = "0193b8a0-0000-7000-8000-000000000701";

/// The owner's name and email, which no stranger's answer may hold.
const OWNER_NAME: &str = "Ada Lovelace";
const OWNER_EMAIL: &str = "ada@example.com";

/// The member the tests add beside the owner.
const MEMBER_EMAIL: &str = "grace@example.com";

/// A well-formed share id no diagram has.
const UNKNOWN_SHARE_ID: &str = "AAAAAAAAAAAAAAAAAAAAAA";

/// What a request answered, its body read.
#[derive(Debug, PartialEq, Eq)]
struct Answer {
    status: StatusCode,
    headers: HeaderMap,
    body: Vec<u8>,
}

impl Answer {
    fn json(&self) -> Value {
        serde_json::from_slice(&self.body).expect("the body is JSON")
    }

    fn error_code(&self) -> String {
        self.json()["error"]["code"]
            .as_str()
            .expect("the answer has an error code")
            .to_owned()
    }

    fn header(&self, name: impl axum::http::header::AsHeaderName) -> Option<&str> {
        self.headers.get(name).and_then(|value| value.to_str().ok())
    }
}

/// A server over a fresh app database with a signed-in owner, who has the library diagram, and
/// another signed-in user.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    owner_token: String,
    member_token: String,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("sharing-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            owner_token: String::new(),
            member_token: String::new(),
        };
        server.owner_token = server.set_up_owner().await;
        server.member_token = server.add_signed_in_member().await;
        let created = server
            .send(
                Method::POST,
                "/api/diagrams",
                Some(LIBRARY_DOCUMENT),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        server
    }

    async fn send_request(&self, request: Request<Body>) -> Answer {
        let state = AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            ..self.database.state()
        };
        let state = AppState {
            assets: common::fixture_assets(),
            ..state
        };
        let response: Response = build_router(state)
            .oneshot(request)
            .await
            .expect("the router always answers");
        let (parts, body) = response.into_parts();
        Answer {
            status: parts.status,
            headers: parts.headers,
            body: body
                .collect()
                .await
                .expect("the body is readable")
                .to_bytes()
                .to_vec(),
        }
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&str>,
        session_token: Option<&str>,
    ) -> Answer {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_owned())),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        self.send_request(request).await
    }

    async fn set_up_owner(&self) -> String {
        let body = json!({
            "name": OWNER_NAME,
            "email": OWNER_EMAIL,
            "password": valid_password(),
        });
        let answer = self
            .send(Method::POST, "/api/setup", Some(&body.to_string()), None)
            .await;
        assert_eq!(answer.status, StatusCode::CREATED);
        session_token(&answer)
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
                    "0193b8a0-0000-7000-8000-000000000002",
                    MEMBER_EMAIL,
                    &password_hash,
                    "2026-12-13T09:30:00Z",
                    "2026-12-13T09:30:00Z",
                ],
            )
            .await;
        let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() });
        let answer = self
            .send(
                Method::POST,
                "/api/auth/sign-in",
                Some(&body.to_string()),
                None,
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        session_token(&answer)
    }

    /// The owner's request to change the library's visibility.
    async fn set_visibility(&self, visibility: &str) -> Answer {
        self.send(
            Method::PUT,
            &visibility_path(),
            Some(&json!({ "visibility": visibility }).to_string()),
            Some(&self.owner_token),
        )
        .await
    }

    /// Makes the library public and answers its share id.
    async fn make_public(&self) -> String {
        let answer = self.set_visibility("public").await;
        assert_eq!(answer.status, StatusCode::OK);
        share_id_of(&answer.json())
    }

    async fn make_new_link(&self) -> Answer {
        self.send(
            Method::POST,
            &share_link_path(),
            None,
            Some(&self.owner_token),
        )
        .await
    }

    /// A stranger's request for a share id.
    async fn read_shared(&self, share_id: &str) -> Answer {
        self.send(Method::GET, &format!("/api/shared/{share_id}"), None, None)
            .await
    }

    /// The owner's library as `GET /api/diagrams/{diagram_id}` answers it.
    async fn owner_diagram(&self) -> Value {
        let answer = self
            .send(Method::GET, &diagram_path(), None, Some(&self.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The owner's library as the list shows it.
    async fn owner_list_item(&self) -> Value {
        let answer = self
            .send(Method::GET, "/api/diagrams", None, Some(&self.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()[0].clone()
    }

    async fn save(&self, base_revision: i64, document: &str) {
        let answer = self
            .send(
                Method::PUT,
                &format!("{}?base_revision={base_revision}", diagram_path()),
                Some(document),
                Some(&self.owner_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
    }
}

fn diagram_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}")
}

fn visibility_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}/visibility")
}

fn share_link_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}/share-link")
}

/// The session token in the answer's `Set-Cookie`.
fn session_token(answer: &Answer) -> String {
    answer
        .header(SET_COOKIE)
        .and_then(|cookie| cookie.strip_prefix("dbtablesketch_session="))
        .and_then(|rest| rest.split(';').next())
        .expect("the answer sets the session cookie")
        .to_owned()
}

fn share_id_of(body: &Value) -> String {
    body["share_id"]
        .as_str()
        .expect("a public diagram has a share id")
        .to_owned()
}

/// The library document with a space no serializer writes, so a rewritten document would show.
fn respaced_library() -> String {
    let respaced = LIBRARY_DOCUMENT.replacen("\"name\":", "\"name\"  :", 1);
    assert_ne!(respaced, LIBRARY_DOCUMENT);
    respaced
}

// AC: SH-01.1
#[tokio::test]
async fn a_new_diagram_is_private_and_making_it_public_gives_one_share_id() {
    let server = TestServer::start("visibility").await;
    for owner_view in [server.owner_diagram().await, server.owner_list_item().await] {
        assert_eq!(owner_view["visibility"], "private");
        assert_eq!(owner_view.get("share_id"), Some(&Value::Null));
    }
    let created = server.owner_diagram().await;

    // Later, so a changed `updated_at` would show.
    server.clock.set(fixed_now() + Duration::hours(1));
    let made_public = server.set_visibility("public").await;
    assert_eq!(made_public.status, StatusCode::OK);
    let share_id = share_id_of(&made_public.json());
    assert_eq!(
        made_public.json(),
        json!({ "visibility": "public", "share_id": share_id })
    );
    assert_eq!(share_id.len(), 22);
    assert!(
        share_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_'),
        "the share id is URL-safe"
    );

    let made_public_again = server.set_visibility("public").await;
    assert_eq!(made_public_again.json(), made_public.json());

    for owner_view in [server.owner_diagram().await, server.owner_list_item().await] {
        assert_eq!(owner_view["visibility"], "public");
        assert_eq!(owner_view["share_id"], share_id);
        assert_eq!(owner_view["revision"], created["revision"]);
        assert_eq!(owner_view["updated_at"], created["updated_at"]);
    }

    let made_private = server.set_visibility("private").await;
    assert_eq!(made_private.status, StatusCode::OK);
    assert_eq!(
        made_private.json(),
        json!({ "visibility": "private", "share_id": null })
    );
    assert_eq!(server.owner_diagram().await, created);
}

// AC: SH-01.1
#[tokio::test]
async fn any_other_visibility_is_refused_and_changes_nothing() {
    let server = TestServer::start("invalid-visibility").await;
    for body in [
        r#"{"visibility":"Public"}"#,
        r#"{"visibility":"team"}"#,
        r#"{"visibility":""}"#,
        r#"{"visibility":null}"#,
        r#"{"visibility":true}"#,
        r#"{"visibility":["public"]}"#,
        "{}",
    ] {
        let answer = server
            .send(
                Method::PUT,
                &visibility_path(),
                Some(body),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_visibility", "{body}");
    }
    let not_json = server
        .send(
            Method::PUT,
            &visibility_path(),
            Some("public"),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(not_json.status, StatusCode::BAD_REQUEST);
    assert_eq!(not_json.error_code(), "invalid_json");
    assert_eq!(server.owner_diagram().await["visibility"], "private");
}

// AC: SH-01.1
#[tokio::test]
async fn two_requests_at_once_give_one_share_id() {
    let server = TestServer::start("at-once").await;
    let (first, second, third) = tokio::join!(
        server.make_public(),
        server.make_public(),
        server.make_public()
    );
    assert!(first == second && second == third, "one share id");
    assert_eq!(server.owner_diagram().await["share_id"], first);
}

// AC: SH-01.2
#[tokio::test]
async fn a_share_id_answers_the_saved_document_to_a_stranger_and_nothing_about_the_owner() {
    let server = TestServer::start("shared-document").await;
    let share_id = server.make_public().await;
    let document = respaced_library();
    server.clock.set(fixed_now() + Duration::hours(1));
    server.save(1, &document).await;

    let answer = server.read_shared(&share_id).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.header(SET_COOKIE).is_none());
    let owner_diagram = server.owner_diagram().await;
    // The whole answer, byte for byte: three fields, the last one the document as it was sent.
    let expected_body = format!(
        "{{\"revision\":2,\"updated_at\":{},\"document\":{}}}",
        owner_diagram["updated_at"],
        document.trim()
    );
    assert!(
        String::from_utf8_lossy(&answer.body) == expected_body,
        "the answer is the revision, the time and the stored document only"
    );

    let owner_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let whole_answer = format!(
        "{:?} {}",
        answer.headers,
        String::from_utf8_lossy(&answer.body)
    );
    for private_text in [
        owner_id.as_str(),
        OWNER_NAME,
        OWNER_EMAIL,
        "is_favorite",
        "thumbnail",
        "owner",
    ] {
        assert!(
            !whole_answer.contains(private_text),
            "the answer holds something about the owner"
        );
    }

    // The same to everyone: the owner's session changes nothing in it.
    let owner_answer = server
        .send(
            Method::GET,
            &format!("/api/shared/{share_id}"),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert!(owner_answer == answer, "the owner reads the same answer");
}

// AC: SH-01.2
#[tokio::test]
async fn a_held_revision_answers_304_until_the_next_save() {
    let server = TestServer::start("entity-tag").await;
    let share_id = server.make_public().await;
    let first_answer = server.read_shared(&share_id).await;
    let entity_tag = first_answer
        .header(ETAG)
        .expect("the answer has an ETag")
        .to_owned();
    assert_eq!(first_answer.header(CACHE_CONTROL), Some("no-cache"));

    let read_holding = async |held_tags: &str| {
        let request = Request::get(format!("/api/shared/{share_id}"))
            .header(IF_NONE_MATCH, held_tags)
            .body(Body::empty())
            .expect("the request is valid");
        server.send_request(request).await
    };
    let strong_tag = entity_tag.trim_start_matches("W/").to_owned();
    for held_tags in [
        entity_tag.clone(),
        strong_tag,
        format!("\"other\", {entity_tag}"),
        "*".to_owned(),
    ] {
        let answer = read_holding(&held_tags).await;
        assert_eq!(answer.status, StatusCode::NOT_MODIFIED, "{held_tags}");
        assert!(answer.body.is_empty(), "{held_tags}");
        assert_eq!(answer.header(ETAG), Some(entity_tag.as_str()));
    }
    assert_eq!(read_holding("W/\"99\"").await.status, StatusCode::OK);

    server.save(1, &respaced_library()).await;
    let after_save = read_holding(&entity_tag).await;
    assert_eq!(after_save.status, StatusCode::OK);
    assert_eq!(after_save.json()["revision"], 2);
    assert_ne!(after_save.header(ETAG), Some(entity_tag.as_str()));

    // A held revision opens nothing once the diagram is private.
    server.set_visibility("private").await;
    assert_eq!(read_holding("*").await.status, StatusCode::NOT_FOUND);
}

// AC: SH-01.3
#[tokio::test]
async fn every_share_id_that_opens_nothing_answers_the_same_404() {
    let server = TestServer::start("not-shared").await;
    let unknown = server.read_shared(UNKNOWN_SHARE_ID).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown.error_code(), "not_found");

    let old_share_id = server.make_public().await;
    assert_eq!(
        server.read_shared(&old_share_id).await.status,
        StatusCode::OK
    );
    server.set_visibility("private").await;
    let too_long = "a".repeat(200);
    let cases = [
        ("made private again", old_share_id.as_str()),
        ("too short", "abc"),
        ("200 characters", &too_long),
        ("the diagram's own id", LIBRARY_ID),
        ("a zero byte", "AAAAAAAAAAAAAAAAAAAAA%00"),
        ("not Unicode", "%FF"),
    ];
    for (case, share_id) in cases {
        assert!(
            server.read_shared(share_id).await == unknown,
            "{case}: the same status, headers and body"
        );
    }

    let new_share_id = server.make_public().await;
    assert!(new_share_id != old_share_id, "a new share id");
    assert_eq!(
        server.read_shared(&new_share_id).await.status,
        StatusCode::OK
    );
    assert!(server.read_shared(&old_share_id).await == unknown);
}

// AC: SH-01.4
#[tokio::test]
async fn a_public_diagram_opens_nothing_else_to_a_stranger_or_another_user() {
    let server = TestServer::start("nothing-else").await;
    let share_id = server.make_public().await;
    let before = server.owner_diagram().await;

    let page = server
        .send(Method::GET, &format!("/d/{LIBRARY_ID}"), None, None)
        .await;
    assert_eq!(page.status, StatusCode::SEE_OTHER);
    assert_eq!(
        page.header(LOCATION),
        Some(format!("/login?next=%2Fd%2F{LIBRARY_ID}").as_str())
    );

    let thumbnail_path = format!("{}/thumbnail", diagram_path());
    let requests = [
        (Method::GET, diagram_path(), None),
        (
            Method::PUT,
            format!("{}?base_revision=1", diagram_path()),
            Some(LIBRARY_DOCUMENT),
        ),
        (Method::DELETE, diagram_path(), None),
        (Method::GET, thumbnail_path.clone(), None),
        (
            Method::PUT,
            format!("{thumbnail_path}?revision=1"),
            Some("image"),
        ),
        (
            Method::PUT,
            visibility_path(),
            Some(r#"{"visibility":"private"}"#),
        ),
        (
            Method::PUT,
            visibility_path(),
            Some(r#"{"visibility":"public"}"#),
        ),
        (Method::POST, share_link_path(), None),
    ];
    for (method, path, body) in requests {
        let signed_out = server.send(method.clone(), &path, body, None).await;
        assert_eq!(
            signed_out.status,
            StatusCode::UNAUTHORIZED,
            "{method} {path}"
        );
        assert_eq!(signed_out.error_code(), "unauthenticated");
        let other_user = server
            .send(method.clone(), &path, body, Some(&server.member_token))
            .await;
        assert_eq!(other_user.status, StatusCode::NOT_FOUND, "{method} {path}");
        assert_eq!(other_user.error_code(), "not_found");
    }

    for method in [Method::PUT, Method::POST, Method::PATCH, Method::DELETE] {
        for session_token in [None, Some(server.owner_token.as_str())] {
            let mut answers = Vec::new();
            for id in [share_id.as_str(), UNKNOWN_SHARE_ID] {
                let path = format!("/api/shared/{id}");
                answers.push(
                    server
                        .send(method.clone(), &path, Some("{}"), session_token)
                        .await,
                );
            }
            assert_eq!(answers[0].status, StatusCode::METHOD_NOT_ALLOWED);
            assert!(answers[0] == answers[1], "{method} tells no ids apart");
        }
    }
    assert_eq!(server.owner_diagram().await, before);
}

// AC: SH-01.8
#[tokio::test]
async fn deleting_a_public_diagram_deletes_its_share_id() {
    let server = TestServer::start("delete").await;
    let share_id = server.make_public().await;
    let deleted = server
        .send(
            Method::DELETE,
            &diagram_path(),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(
        server.read_shared(&share_id).await == server.read_shared(UNKNOWN_SHARE_ID).await,
        "the same answer as an unknown share id"
    );
    let rows_with_the_share_id = server
        .database
        .count(
            "SELECT COUNT(*) FROM diagrams WHERE share_id = ?",
            &[&share_id],
        )
        .await;
    assert_eq!(rows_with_the_share_id, 0);
}

// AC: SH-02.4
#[tokio::test]
async fn a_new_link_replaces_the_share_id_of_a_public_diagram_only() {
    let server = TestServer::start("new-link").await;
    let while_private = server.make_new_link().await;
    assert_eq!(while_private.status, StatusCode::CONFLICT);
    assert_eq!(while_private.error_code(), "diagram_private");

    let old_share_id = server.make_public().await;
    let before = server.owner_diagram().await;
    server.clock.set(fixed_now() + Duration::hours(1));
    let new_link = server.make_new_link().await;
    assert_eq!(new_link.status, StatusCode::OK);
    let new_share_id = share_id_of(&new_link.json());
    assert_eq!(
        new_link.json(),
        json!({ "visibility": "public", "share_id": new_share_id })
    );
    assert!(new_share_id != old_share_id, "a new share id");

    assert_eq!(
        server.read_shared(&old_share_id).await.status,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        server.read_shared(&new_share_id).await.status,
        StatusCode::OK
    );
    let after = server.owner_diagram().await;
    assert_eq!(after["share_id"], new_share_id);
    assert_eq!(after["revision"], before["revision"]);
    assert_eq!(after["updated_at"], before["updated_at"]);
}
