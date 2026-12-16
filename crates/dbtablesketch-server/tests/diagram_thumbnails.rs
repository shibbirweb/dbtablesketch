//! Diagram thumbnails (SV-06.13, SV-06.14) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and the counting
//! hasher. The images are small fake WebP bytes, which the server never decodes. No assertion
//! message prints a token or a user id.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::diagrams::routes::THUMBNAIL_BODY_LIMIT_BYTES;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{CountingPasswordHasher, FixedClock, TestDatabase, test_database, valid_password};

/// The online shop diagram, as the design parity tests open it.
const ONLINE_SHOP_DOCUMENT: &str =
    include_str!("../../../apps/web/tests/design-parity/fixtures/online-shop.dbts.json");

/// The online shop document's `id`.
const ONLINE_SHOP_ID: &str = "design-parity-online-shop";

/// An id no diagram has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The member the tests add beside the admin, whose diagrams the admin never sees.
const MEMBER_EMAIL: &str = "grace@example.com";

/// The content type every thumbnail is uploaded and answered with.
const WEBP: &str = "image/webp";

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
            database: test_database(&format!("diagram-thumbnails-{test_name}")).await,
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

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<(Option<&str>, Vec<u8>)>,
        session_token: Option<&str>,
    ) -> Response {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = match body {
            Some((content_type, body)) => {
                if let Some(content_type) = content_type {
                    request = request.header(CONTENT_TYPE, content_type);
                }
                request.body(Body::from(body))
            }
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        build_router(self.state())
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    async fn send_json(&self, method: Method, path: &str, body: Vec<u8>) -> Response {
        self.send(
            method,
            path,
            Some((Some("application/json"), body)),
            Some(&self.admin_token),
        )
        .await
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
                Some((Some("application/json"), body.to_string().into_bytes())),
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
                Some((Some("application/json"), body.to_string().into_bytes())),
                None,
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        session_token(&response)
    }

    /// Creates the online shop diagram for the admin, at revision 1.
    async fn create_online_shop(&self) {
        let response = self
            .send_json(
                Method::POST,
                "/api/diagrams",
                ONLINE_SHOP_DOCUMENT.as_bytes().to_vec(),
            )
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
    }

    /// Saves the online shop again from `base_revision`, moving it to the next revision.
    async fn save_online_shop(&self, base_revision: i64) {
        let response = self
            .send_json(
                Method::PUT,
                &format!("/api/diagrams/{ONLINE_SHOP_ID}?base_revision={base_revision}"),
                ONLINE_SHOP_DOCUMENT.as_bytes().to_vec(),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
    }

    /// Uploads `image` as the admin, with the query and content type given.
    async fn upload_with(
        &self,
        diagram_id: &str,
        query: &str,
        content_type: Option<&str>,
        image: Vec<u8>,
        session_token: &str,
    ) -> Response {
        self.send(
            Method::PUT,
            &format!("/api/diagrams/{diagram_id}/thumbnail{query}"),
            Some((content_type, image)),
            Some(session_token),
        )
        .await
    }

    /// Uploads `image` as the admin's online shop thumbnail of `revision`, as WebP.
    async fn upload(&self, revision: i64, image: Vec<u8>) -> Response {
        self.upload_with(
            ONLINE_SHOP_ID,
            &format!("?revision={revision}"),
            Some(WEBP),
            image,
            &self.admin_token,
        )
        .await
    }

    async fn read_thumbnail(&self, diagram_id: &str, session_token: &str) -> Response {
        self.send(
            Method::GET,
            &format!("/api/diagrams/{diagram_id}/thumbnail"),
            None,
            Some(session_token),
        )
        .await
    }

    /// The admin's online shop thumbnail, read through the API.
    async fn stored_image(&self) -> Vec<u8> {
        let response = self.read_thumbnail(ONLINE_SHOP_ID, &self.admin_token).await;
        assert_eq!(response.status(), StatusCode::OK);
        body_bytes(response).await
    }

    /// The online shop's `thumbnail_revision` in the admin's list.
    async fn listed_thumbnail_revision(&self) -> Value {
        let response = self
            .send(Method::GET, "/api/diagrams", None, Some(&self.admin_token))
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        let items = body_json(response).await;
        items[0]["thumbnail_revision"].clone()
    }

    async fn thumbnail_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM diagram_thumbnails", &[])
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

/// Bytes that start like a WebP file (`RIFF`, a size, `WEBP`), `length` long in all, filled with
/// `fill` so two images tell apart. The server never decodes them.
fn fake_webp(length: usize, fill: u8) -> Vec<u8> {
    let mut image = b"RIFF\0\0\0\0WEBPVP8 ".to_vec();
    image.resize(length, fill);
    image
}

// AC: SV-06.13
#[tokio::test]
async fn a_webp_thumbnail_is_stored_for_its_revision_and_the_list_gives_that_revision() {
    let server = TestServer::start("upload").await;
    server.create_online_shop().await;
    assert_eq!(server.listed_thumbnail_revision().await, Value::Null);

    let image = fake_webp(2_000, 1);
    let response = server.upload(1, image.clone()).await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert!(body_bytes(response).await.is_empty());
    assert_eq!(server.listed_thumbnail_revision().await, json!(1));
    assert_eq!(server.stored_image().await, image);

    // The content type is compared without its parameters and case.
    let response = server
        .upload_with(
            ONLINE_SHOP_ID,
            "?revision=1",
            Some("Image/WebP; quality=80"),
            fake_webp(2_000, 2),
            &server.admin_token,
        )
        .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(server.stored_image().await, fake_webp(2_000, 2));
}

// AC: SV-06.13
#[tokio::test]
async fn a_thumbnail_that_is_not_webp_answers_415_and_stores_nothing() {
    let server = TestServer::start("content-type").await;
    server.create_online_shop().await;

    for (case, content_type) in [
        ("a PNG", Some("image/png")),
        ("JSON", Some("application/json")),
        ("no content type", None),
    ] {
        let response = server
            .upload_with(
                ONLINE_SHOP_ID,
                "?revision=1",
                content_type,
                fake_webp(2_000, 1),
                &server.admin_token,
            )
            .await;
        assert_eq!(
            response.status(),
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "{case}"
        );
        assert_eq!(
            body_json(response).await,
            json!({ "error": {
                "code": "unsupported_media_type",
                "message": "Thumbnails must be WebP images.",
            }}),
            "{case}"
        );
    }
    assert_eq!(server.thumbnail_count().await, 0);
}

// AC: SV-06.13
#[tokio::test]
async fn a_thumbnail_of_256_kib_is_taken_and_one_byte_more_answers_413() {
    let server = TestServer::start("size").await;
    server.create_online_shop().await;
    assert_eq!(THUMBNAIL_BODY_LIMIT_BYTES, 256 * 1024);

    let largest = fake_webp(THUMBNAIL_BODY_LIMIT_BYTES, 1);
    let response = server.upload(1, largest.clone()).await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    let response = server
        .upload(1, fake_webp(THUMBNAIL_BODY_LIMIT_BYTES + 1, 2))
        .await;
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(body_json(response).await["error"]["code"], "body_too_large");
    assert_eq!(server.stored_image().await, largest);
}

// AC: SV-06.13
#[tokio::test]
async fn an_upload_for_an_older_revision_than_the_stored_thumbnail_answers_409_and_keeps_it() {
    let server = TestServer::start("outdated").await;
    server.create_online_shop().await;
    server.save_online_shop(1).await;
    let newer_image = fake_webp(2_000, 2);
    let response = server.upload(2, newer_image.clone()).await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    // A slow upload of revision 1's thumbnail arrives after revision 2's.
    let response = server.upload(1, fake_webp(2_000, 1)).await;

    assert_eq!(response.status(), StatusCode::CONFLICT);
    assert_eq!(
        body_json(response).await,
        json!({ "error": {
            "code": "thumbnail_outdated",
            "message": "A thumbnail of a newer revision is already stored.",
            "revision": 2,
        }})
    );
    assert_eq!(server.stored_image().await, newer_image);
    assert_eq!(server.listed_thumbnail_revision().await, json!(2));
}

// AC: SV-06.13
#[tokio::test]
async fn a_revision_the_diagram_has_not_had_answers_422() {
    let server = TestServer::start("revision").await;
    server.create_online_shop().await;

    for (case, query) in [
        ("above the diagram's revision", "?revision=2"),
        ("zero", "?revision=0"),
        ("not a whole number", "?revision=one"),
        ("missing", ""),
    ] {
        let response = server
            .upload_with(
                ONLINE_SHOP_ID,
                query,
                Some(WEBP),
                fake_webp(2_000, 1),
                &server.admin_token,
            )
            .await;
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "{case}"
        );
        let answer = body_json(response).await;
        assert_eq!(answer["error"]["code"], "invalid_fields", "{case}");
        assert_eq!(
            answer["error"]["fields"]["revision"]["code"], "thumbnail_revision_invalid",
            "{case}"
        );
    }
    assert_eq!(server.thumbnail_count().await, 0);
}

// AC: SV-06.14
#[tokio::test]
async fn the_stored_thumbnail_is_answered_as_webp_and_a_diagram_without_one_answers_404() {
    let server = TestServer::start("read").await;
    server.create_online_shop().await;

    let response = server
        .read_thumbnail(ONLINE_SHOP_ID, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert_eq!(body_json(response).await["error"]["code"], "not_found");

    let image = fake_webp(3_000, 7);
    server.upload(1, image.clone()).await;
    let response = server
        .read_thumbnail(ONLINE_SHOP_ID, &server.admin_token)
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()[CONTENT_TYPE], WEBP);
    assert_eq!(response.headers()[CACHE_CONTROL], "private, no-cache");
    assert_eq!(body_bytes(response).await, image);
}

// AC: SV-06.14
#[tokio::test]
async fn another_users_diagram_answers_404_to_both_thumbnail_requests_as_a_missing_one() {
    let server = TestServer::start("other-user").await;
    server.create_online_shop().await;
    let image = fake_webp(2_000, 1);
    server.upload(1, image.clone()).await;

    let mut answers = Vec::new();
    for (case, diagram_id) in [
        ("another user's diagram", ONLINE_SHOP_ID),
        ("a missing diagram", MISSING_DIAGRAM_ID),
    ] {
        // The owner check comes first: a PNG for another user's diagram is still 404.
        for content_type in [WEBP, "image/png"] {
            let response = server
                .upload_with(
                    diagram_id,
                    "?revision=1",
                    Some(content_type),
                    fake_webp(2_000, 9),
                    &server.member_token,
                )
                .await;
            assert_eq!(response.status(), StatusCode::NOT_FOUND, "{case}");
            answers.push(body_json(response).await);
        }
        let response = server
            .read_thumbnail(diagram_id, &server.member_token)
            .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{case}");
        answers.push(body_json(response).await);
    }

    let missing_answer = json!({ "error": {
        "code": "not_found",
        "message": "No diagram has this id.",
    }});
    assert!(answers.iter().all(|answer| *answer == missing_answer));
    assert_eq!(server.stored_image().await, image);
}

// AC: SV-06.14
#[tokio::test]
async fn deleting_a_diagram_deletes_its_thumbnail() {
    let server = TestServer::start("delete").await;
    server.create_online_shop().await;
    server.upload(1, fake_webp(2_000, 1)).await;
    assert_eq!(server.thumbnail_count().await, 1);

    let response = server
        .send(
            Method::DELETE,
            &format!("/api/diagrams/{ONLINE_SHOP_ID}"),
            None,
            Some(&server.admin_token),
        )
        .await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(server.thumbnail_count().await, 0);
    let response = server
        .read_thumbnail(ONLINE_SHOP_ID, &server.admin_token)
        .await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert_eq!(body_json(response).await["error"]["code"], "not_found");
}
