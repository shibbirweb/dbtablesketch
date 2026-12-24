//! Snapshots (PG-05, PG-07.3 to PG-07.5, PG-01.5, PG-02.3) over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a clock the test moves
//! and one state for every request, so the limit counts across them.

mod common;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::header::{
    CACHE_CONTROL, CONTENT_SECURITY_POLICY, CONTENT_TYPE, COOKIE, RETRY_AFTER, SET_COOKIE,
    X_FRAME_OPTIONS,
};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::snapshots::snapshot_limit::SNAPSHOTS_PER_ADDRESS;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use tower::ServiceExt;

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, UNKNOWN_SHARE_ID as UNKNOWN_SNAPSHOT_ID,
    respaced_library, session_token,
};
use common::{
    CountingPasswordHasher, FixedClock, INDEX_MARKER, TestDatabase, fixed_now, fixture_assets,
    test_database, valid_password,
};

const ADMIN_EMAIL: &str = "ada@example.com";

const CLIENT_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));
const OTHER_CLIENT_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 20));

/// A server with its admin set up, and visitors who never sign in.
struct SnapshotServer {
    database: TestDatabase,
    state: AppState,
    clock: Arc<FixedClock>,
    admin_token: String,
}

impl SnapshotServer {
    async fn start(test_name: &str) -> Self {
        let database = test_database(&format!("snapshots-{test_name}")).await;
        let clock = Arc::new(FixedClock::default());
        let state = AppState {
            assets: fixture_assets(),
            clock: clock.clone(),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            ..database.state()
        };
        let mut server = Self {
            database,
            state,
            clock,
            admin_token: String::new(),
        };
        let setup = json!({
            "name": "Ada Lovelace",
            "email": ADMIN_EMAIL,
            "password": valid_password(),
        });
        let answer = server
            .send(
                Method::POST,
                "/api/setup",
                &setup.to_string(),
                None,
                CLIENT_ADDRESS,
            )
            .await;
        assert_eq!(answer.status, StatusCode::CREATED);
        server.admin_token = session_token(&answer);
        server
    }

    async fn send(
        &self,
        method: Method,
        path: &str,
        body: &str,
        session_token: Option<&str>,
        client_address: IpAddr,
    ) -> Answer {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header(CONTENT_TYPE, "application/json")
            .extension(ConnectInfo(SocketAddr::new(client_address, 51_000)));
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = request
            .body(Body::from(body.to_owned()))
            .expect("the request is valid");
        let response = build_router(self.state.clone())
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

    async fn create_from(&self, document: &str, client_address: IpAddr) -> Answer {
        self.send(
            Method::POST,
            "/api/snapshots",
            document,
            None,
            client_address,
        )
        .await
    }

    async fn create(&self, document: &str) -> Answer {
        self.create_from(document, CLIENT_ADDRESS).await
    }

    /// Makes a snapshot of the library and answers its id.
    async fn snapshot(&self) -> String {
        snapshot_id_of(&self.create(LIBRARY_DOCUMENT).await)
    }

    async fn get(&self, path: &str) -> Answer {
        self.send(Method::GET, path, "", None, CLIENT_ADDRESS).await
    }

    async fn open(&self, snapshot_id: &str) -> Answer {
        self.get(&format!("/api/snapshots/{snapshot_id}")).await
    }

    async fn assert_opens(&self, snapshot_id: &str, case: &str) {
        assert_eq!(
            self.open(snapshot_id).await.status,
            StatusCode::OK,
            "{case}"
        );
    }

    async fn assert_expired(&self, snapshot_id: &str, case: &str) {
        let answer = self.open(snapshot_id).await;
        assert_eq!(answer.status, StatusCode::GONE, "{case}");
        assert_eq!(answer.error_code(), "snapshot_expired", "{case}");
        assert_eq!(self.document_count(snapshot_id).await, 0, "{case}");
    }

    /// Saves the settings as the admin, signed in again since the clock may have moved past the end
    /// of an earlier session.
    async fn save_settings(&self, changes: Value) {
        let credentials = json!({ "email": ADMIN_EMAIL, "password": valid_password() });
        let signed_in = self
            .send(
                Method::POST,
                "/api/auth/sign-in",
                &credentials.to_string(),
                None,
                CLIENT_ADDRESS,
            )
            .await;
        assert_eq!(signed_in.status, StatusCode::OK);
        let answer = self
            .send(
                Method::PUT,
                "/api/instance/settings",
                &changes.to_string(),
                Some(&session_token(&signed_in)),
                CLIENT_ADDRESS,
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
    }

    fn move_to_day(&self, day: i64) {
        self.clock.set(fixed_now() + Duration::days(day));
    }

    async fn document_count(&self, snapshot_id: &str) -> i64 {
        self.database
            .count(
                "SELECT COUNT(*) FROM snapshot_documents WHERE snapshot_id = ?",
                &[snapshot_id],
            )
            .await
    }

    async fn snapshot_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM snapshots", &[])
            .await
    }
}

fn snapshot_id_of(answer: &Answer) -> String {
    assert_eq!(answer.status, StatusCode::CREATED);
    answer.json()["snapshot_id"]
        .as_str()
        .expect("the answer has the snapshot's id")
        .to_owned()
}

fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

// AC: PG-07.3
#[tokio::test]
async fn pg_07_3_anyone_makes_a_snapshot_and_its_id_is_22_url_safe_characters() {
    let server = SnapshotServer::start("create").await;
    let answer = server.create(LIBRARY_DOCUMENT).await;
    let snapshot_id = snapshot_id_of(&answer);
    assert_eq!(answer.json(), json!({ "snapshot_id": snapshot_id }));
    assert!(answer.header(SET_COOKIE).is_none());
    assert_eq!(snapshot_id.len(), 22);
    assert!(
        snapshot_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    );

    let signed_in = server
        .send(
            Method::POST,
            "/api/snapshots",
            LIBRARY_DOCUMENT,
            Some(&server.admin_token),
            CLIENT_ADDRESS,
        )
        .await;
    let made_signed_in = snapshot_id_of(&signed_in);

    // What is stored names no one: only the id, the dates and the document.
    let stored = server
        .database
        .text_rows("SELECT id, created_at, expires_at FROM snapshots", &[])
        .await;
    assert_eq!(stored.len(), 2);
    assert!(
        stored
            .iter()
            .all(|row| { row[1..] == ["2026-12-13T09:30:00Z", "2027-01-12T09:30:00Z"] })
    );
    server.assert_opens(&made_signed_in, "made signed in").await;
}

// AC: PG-07.3
#[tokio::test]
async fn pg_07_3_a_body_that_is_not_a_document_or_is_too_large_makes_no_snapshot() {
    let mut server = SnapshotServer::start("refused-bodies").await;
    for body in ["", "not json", "{}", "[]", "{\"id\":\"diagram\"}"] {
        assert_refused(
            &server.create(body).await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_document",
            body,
        );
    }
    server.state.max_diagram_bytes = LIBRARY_DOCUMENT.len();
    assert_refused(
        &server.create(&format!("{LIBRARY_DOCUMENT} ")).await,
        StatusCode::PAYLOAD_TOO_LARGE,
        "diagram_too_large",
        "one byte over the bound",
    );
    assert_eq!(server.snapshot_count().await, 0);
    snapshot_id_of(&server.create(LIBRARY_DOCUMENT).await);
}

// AC: PG-07.3
#[tokio::test]
async fn pg_07_3_one_client_address_makes_30_snapshots_an_hour() {
    let server = SnapshotServer::start("limit").await;
    // Refused bodies do not count.
    server.create("not json").await;
    server.snapshot().await;
    server.clock.set(fixed_now() + Duration::minutes(10));
    for _ in 1..SNAPSHOTS_PER_ADDRESS {
        server.snapshot().await;
    }

    server.clock.set(fixed_now() + Duration::minutes(20));
    for body in [LIBRARY_DOCUMENT, "not json"] {
        let refused = server.create(body).await;
        assert_refused(
            &refused,
            StatusCode::TOO_MANY_REQUESTS,
            "too_many_snapshots",
            "the 31st within the hour",
        );
        assert_eq!(refused.header(RETRY_AFTER), Some("2400"));
    }
    assert_eq!(server.snapshot_count().await, 30);
    snapshot_id_of(
        &server
            .create_from(LIBRARY_DOCUMENT, OTHER_CLIENT_ADDRESS)
            .await,
    );

    // An hour after the first, one more; the next waits for the ones made at minute 10.
    server.clock.set(fixed_now() + Duration::hours(1));
    server.snapshot().await;
    let refused = server.create(LIBRARY_DOCUMENT).await;
    assert_eq!(refused.header(RETRY_AFTER), Some("600"));
}

// AC: PG-07.4
#[tokio::test]
async fn pg_07_4_a_snapshot_never_changes_and_a_second_one_has_its_own_id() {
    let server = SnapshotServer::start("frozen").await;
    // Spacing no serializer writes, so a rewritten document would show.
    let sent = respaced_library();
    let snapshot_id = snapshot_id_of(&server.create(&sent).await);
    let path = format!("/api/snapshots/{snapshot_id}");
    let first = server.open(&snapshot_id).await;
    assert_eq!(first.status, StatusCode::OK);
    assert_eq!(first.header(CACHE_CONTROL), Some("no-cache"));
    assert_eq!(
        String::from_utf8(first.body.clone()).expect("the answer is Unicode"),
        format!(
            "{{\"created_at\":\"2026-12-13T09:30:00Z\",\"document\":{}}}",
            sent.trim()
        )
    );

    for method in [Method::PUT, Method::PATCH, Method::DELETE, Method::POST] {
        for session_token in [None, Some(server.admin_token.as_str())] {
            let refused = server
                .send(
                    method.clone(),
                    &path,
                    LIBRARY_DOCUMENT,
                    session_token,
                    CLIENT_ADDRESS,
                )
                .await;
            assert_eq!(refused.status, StatusCode::METHOD_NOT_ALLOWED, "{method}");
        }
    }

    server.move_to_day(1);
    let edited = sent.replacen("\"name\"", "\"name\" ", 1);
    let second_id = snapshot_id_of(&server.create(&edited).await);
    assert!(second_id != snapshot_id);
    assert!(
        server.open(&snapshot_id).await == first,
        "the first answers the same after a second one"
    );
}

// AC: PG-07.5
#[tokio::test]
async fn pg_07_5_every_id_that_opens_nothing_answers_the_same_404() {
    let server = SnapshotServer::start("unknown").await;
    server.snapshot().await;
    let unknown = server.open(UNKNOWN_SNAPSHOT_ID).await;
    assert_refused(&unknown, StatusCode::NOT_FOUND, "not_found", "unknown");
    let too_long = "a".repeat(200);
    for id in [
        "abc",
        LIBRARY_ID,
        "AAAAAAAAAAAAAAAAAAAA%2B%2F",
        "%FF",
        &too_long,
    ] {
        assert!(server.open(id).await == unknown, "{id} tells nothing apart");
    }
}

// AC: PG-07.5
#[tokio::test]
async fn pg_07_5_the_page_opens_signed_out_and_nothing_of_a_snapshot_is_listed_or_framed() {
    let server = SnapshotServer::start("page").await;
    let snapshot_id = server.snapshot().await;
    let page = server.get(&format!("/snapshot/{snapshot_id}")).await;
    assert_eq!(page.status, StatusCode::OK);
    assert!(String::from_utf8_lossy(&page.body).contains(INDEX_MARKER));
    for id in [UNKNOWN_SNAPSHOT_ID, "abc", "%FF"] {
        let other = server.get(&format!("/snapshot/{id}")).await;
        assert!(other == page, "/snapshot/{id} tells nothing apart");
    }

    for id in [snapshot_id.as_str(), UNKNOWN_SNAPSHOT_ID, "abc"] {
        for path in [format!("/snapshot/{id}"), format!("/api/snapshots/{id}")] {
            let answer = server.get(&path).await;
            assert_eq!(answer.header("x-robots-tag"), Some("noindex"), "{path}");
            assert_eq!(
                answer.header(CONTENT_SECURITY_POLICY),
                Some("frame-ancestors 'self'"),
                "{path}"
            );
            assert_eq!(answer.header(X_FRAME_OPTIONS), Some("SAMEORIGIN"), "{path}");
        }
    }
    let other_page = server.get("/snapshots").await;
    assert_eq!(other_page.status, StatusCode::SEE_OTHER);
    assert!(other_page.header("x-robots-tag").is_none());
}

// AC: PG-01.5
#[tokio::test]
async fn pg_01_5_a_closed_playground_takes_no_snapshot() {
    let server = SnapshotServer::start("closed").await;
    let made_before = server.snapshot().await;
    server
        .save_settings(json!({ "playground_open": false }))
        .await;
    for body in [LIBRARY_DOCUMENT, "not json"] {
        assert_refused(
            &server.create(body).await,
            StatusCode::FORBIDDEN,
            "playground_closed",
            body,
        );
    }
    assert_eq!(server.snapshot_count().await, 1);
    server.assert_opens(&made_before, "made before").await;

    server
        .save_settings(json!({ "playground_open": true }))
        .await;
    server.snapshot().await;
}

// AC: PG-02.3
#[tokio::test]
async fn pg_02_3_a_document_with_more_tables_than_the_cap_makes_no_snapshot() {
    let server = SnapshotServer::start("table-cap").await;
    server
        .save_settings(json!({ "playground_table_cap": 6 }))
        .await;
    assert_refused(
        &server.create(LIBRARY_DOCUMENT).await,
        StatusCode::UNPROCESSABLE_ENTITY,
        "table_cap",
        "seven tables, a cap of six",
    );
    assert_eq!(server.snapshot_count().await, 0);
    for table_cap in [json!(7), Value::Null] {
        server
            .save_settings(json!({ "playground_table_cap": table_cap }))
            .await;
        server.snapshot().await;
    }
}

// AC: PG-05.1
#[tokio::test]
async fn pg_05_1_expiry_is_off_at_first_and_a_snapshot_then_opens_after_two_years() {
    let server = SnapshotServer::start("expiry-off").await;
    let settings = server
        .send(
            Method::GET,
            "/api/instance/settings",
            "",
            Some(&server.admin_token),
            CLIENT_ADDRESS,
        )
        .await;
    assert_eq!(settings.json()["snapshot_expiry"], false);
    let snapshot_id = server.snapshot().await;
    server.move_to_day(2 * 365);
    server.snapshot().await;
    server.assert_opens(&snapshot_id, "two years later").await;
}

// AC: PG-05.2
#[tokio::test]
async fn pg_05_2_each_opening_moves_the_expiry_to_a_year_later() {
    let server = SnapshotServer::start("expiry-moves").await;
    server
        .save_settings(json!({ "snapshot_expiry": true }))
        .await;
    let never_opened = server.snapshot().await;
    let opened_at_393 = server.snapshot().await;
    let not_opened_again = server.snapshot().await;

    server.move_to_day(29);
    server.assert_opens(&opened_at_393, "day 29").await;
    server.assert_opens(&not_opened_again, "day 29").await;
    server
        .clock
        .set(fixed_now() + Duration::days(30) - Duration::seconds(1));
    let opened_last_second = server.snapshot().await;
    server.assert_opens(&opened_last_second, "at once").await;
    server.move_to_day(30);
    server.assert_expired(&never_opened, "day 30").await;

    server.move_to_day(393);
    server.assert_opens(&opened_at_393, "day 393").await;
    server.move_to_day(395);
    server.assert_expired(&not_opened_again, "day 395").await;
    server
        .assert_opens(&opened_at_393, "day 395, opened at day 393")
        .await;
}

// AC: PG-05.3
#[tokio::test]
async fn pg_05_3_an_expired_snapshot_answers_410_and_its_document_is_deleted() {
    let server = SnapshotServer::start("expired").await;
    server
        .save_settings(json!({ "snapshot_expiry": true }))
        .await;
    let expired = server.snapshot().await;
    let never_asked_for = server.snapshot().await;
    server.move_to_day(20);
    let newer = server.snapshot().await;
    server.move_to_day(31);
    assert_eq!(server.document_count(&expired).await, 1);
    server.assert_expired(&expired, "day 31").await;
    assert_eq!(
        server.document_count(&never_asked_for).await,
        0,
        "every expired document goes with it"
    );
    server.assert_opens(&newer, "not past its date").await;

    // A document that is gone stays gone when the setting is turned off.
    server
        .save_settings(json!({ "snapshot_expiry": false }))
        .await;
    server.assert_expired(&expired, "expiry off again").await;
}

// AC: PG-05.3
#[tokio::test]
async fn pg_05_3_a_new_snapshot_deletes_the_expired_documents_nobody_opens() {
    let server = SnapshotServer::start("expired-unopened").await;
    server
        .save_settings(json!({ "snapshot_expiry": true }))
        .await;
    let expired = server.snapshot().await;
    // A fraction of a second in the clock's time does not keep one past its date.
    server
        .clock
        .set(fixed_now() + Duration::days(30) + Duration::milliseconds(500));
    let newer = server.snapshot().await;
    assert_eq!(server.document_count(&expired).await, 0);
    assert_eq!(server.document_count(&newer).await, 1);
    server.assert_expired(&expired, "deleted already").await;
}

// AC: PG-05.4
#[tokio::test]
async fn pg_05_4_turning_expiry_on_later_expires_only_snapshots_past_their_date() {
    let server = SnapshotServer::start("expiry-later").await;
    let never_opened = server.snapshot().await;
    let opened = server.snapshot().await;
    server.move_to_day(20);
    server.assert_opens(&opened, "day 20").await;
    let newer = server.snapshot().await;

    server.move_to_day(40);
    server
        .save_settings(json!({ "snapshot_expiry": true }))
        .await;
    server.assert_expired(&never_opened, "never opened").await;
    server.assert_opens(&opened, "opened at day 20").await;
    server.assert_opens(&newer, "made at day 20").await;
}
