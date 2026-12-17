//! The first run (SV-01.8, router half): a data folder that does not exist yet gets its SQLite app
//! database, health answers, and page paths lead to `/setup` until the first user exists.

mod common;

use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, LOCATION};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel, Settings};
use dbtablesketch_server::infrastructure::db::{
    DATABASE_FILE_NAME, SQLITE_MIGRATOR, SqliteDatabase, open_sqlite_database,
};
use dbtablesketch_server::routes::SETUP_PAGE_PATH;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;

use common::{FakeSetupState, INDEX_MARKER, fixture_assets, fixture_state_with, fresh_data_folder};

fn settings_for(data_dir: PathBuf) -> Settings {
    Settings {
        host: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port: 8080,
        public_url: None,
        source_url: None,
        setup_token: None,
        trust_proxy: false,
        data_dir,
        database_url: None,
        database_connect_seconds: 30,
        max_diagram_bytes: 64 * 1024 * 1024,
        log_format: LogFormat::Text,
        log_level: LogLevel::Info,
    }
}

async fn send_get(state: AppState, path: &str) -> Response {
    let request = Request::builder()
        .uri(path)
        .body(Body::empty())
        .expect("the request is valid");
    build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers")
}

async fn body_text(response: Response) -> String {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    String::from_utf8(bytes.to_vec()).expect("the body is text")
}

fn assert_redirects_to_setup(response: &Response, path: &str) {
    assert_eq!(response.status(), StatusCode::SEE_OTHER, "{path}");
    assert_eq!(response.headers()[LOCATION], SETUP_PAGE_PATH, "{path}");
}

/// The answer for `/` on a set-up server without a session (SV-04.14).
fn assert_redirects_to_sign_in(response: &Response) {
    assert_eq!(response.status(), StatusCode::SEE_OTHER);
    assert_eq!(response.headers()[LOCATION], "/login?next=%2F");
}

async fn insert_first_user(database: &SqliteDatabase) {
    sqlx::query(
        "INSERT INTO users (id, email, password_hash, role, created_at, updated_at) \
         VALUES ('first-user', 'owner@example.com', 'not-a-real-hash', 'admin', \
         '2026-12-13T00:00:00Z', '2026-12-13T00:00:00Z')",
    )
    .execute(database.writer())
    .await
    .expect("the user is inserted");
}

// AC: SV-01.8
#[tokio::test]
async fn a_missing_data_folder_gets_its_database_then_pages_redirect_to_setup() {
    let data_dir = fresh_data_folder("first-run");
    let database = open_sqlite_database(&settings_for(data_dir.clone()))
        .await
        .expect("the app database opens");
    assert!(data_dir.join(DATABASE_FILE_NAME).is_file());
    let state = AppState::with_database(fixture_assets(), database.clone());

    let health_response = send_get(state.clone(), "/api/health").await;
    assert_eq!(health_response.status(), StatusCode::OK);
    let health_body: Value =
        serde_json::from_str(&body_text(health_response).await).expect("the body is JSON");
    assert_eq!(health_body["status"], "ok");

    for path in ["/", "/d/some-id", "/login"] {
        assert_redirects_to_setup(&send_get(state.clone(), path).await, path);
    }

    // Once the first user exists, pages no longer lead to setup: a signed-out visitor is sent to
    // sign in instead (SV-04.14).
    insert_first_user(&database).await;
    assert_redirects_to_sign_in(&send_get(state, "/").await);
}

// AC: SV-01.8
#[tokio::test]
async fn the_database_opens_again_in_wal_mode_with_its_migrations() {
    let data_dir = fresh_data_folder("reopen");
    let settings = settings_for(data_dir);
    let database = open_sqlite_database(&settings)
        .await
        .expect("the app database opens");
    insert_first_user(&database).await;
    drop(database);

    let reopened = open_sqlite_database(&settings)
        .await
        .expect("the app database opens again");
    let journal_mode: String = sqlx::query_scalar("PRAGMA journal_mode")
        .fetch_one(reopened.writer())
        .await
        .expect("the journal mode is readable");
    assert_eq!(journal_mode, "wal");
    let applied_versions: Vec<i64> =
        sqlx::query_scalar("SELECT version FROM _sqlx_migrations ORDER BY version")
            .fetch_all(reopened.writer())
            .await
            .expect("the applied migrations are readable");
    let known_versions: Vec<i64> = SQLITE_MIGRATOR
        .iter()
        .map(|migration| migration.version)
        .collect();
    assert_eq!(applied_versions, known_versions);

    let state = AppState::with_database(fixture_assets(), reopened);
    assert_redirects_to_sign_in(&send_get(state, "/").await);
}

// AC: SV-01.8
#[tokio::test]
async fn setup_api_and_app_files_are_never_redirected() {
    let state = || fixture_state_with(true, FakeSetupState::WithoutUser);

    let setup_response = send_get(state(), SETUP_PAGE_PATH).await;
    assert_eq!(setup_response.status(), StatusCode::OK);
    assert!(body_text(setup_response).await.contains(INDEX_MARKER));

    // The API answers JSON, never the redirect: before setup that is `setup_required` (SV-03.1).
    let api_response = send_get(state(), "/api/missing").await;
    assert_eq!(api_response.status(), StatusCode::CONFLICT);
    assert_eq!(api_response.headers()[CONTENT_TYPE], "application/json");

    let missing_file_response = send_get(state(), "/_app/immutable/missing.js").await;
    assert_eq!(missing_file_response.status(), StatusCode::NOT_FOUND);

    let favicon_response = send_get(state(), "/favicon.svg").await;
    assert_eq!(favicon_response.status(), StatusCode::OK);
    assert_eq!(favicon_response.headers()[CONTENT_TYPE], "image/svg+xml");
}

#[tokio::test]
async fn a_failing_setup_check_answers_internal_instead_of_the_app() {
    let response = send_get(fixture_state_with(true, FakeSetupState::Failing), "/").await;

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let body: Value = serde_json::from_str(&body_text(response).await).expect("the body is JSON");
    assert_eq!(body["error"]["code"], "internal");
}
