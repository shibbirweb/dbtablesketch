//! `GET /api/health` (SV-01.4) on the real router with fakes of the database ports.

mod common;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, SET_COOKIE};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{FakeSetupState, fixture_state_with};

async fn get_health(state: AppState) -> Response {
    let request = Request::builder()
        .uri("/api/health")
        .body(Body::empty())
        .expect("the request is valid");
    build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers")
}

async fn json_body(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

// AC: SV-01.4
#[tokio::test]
async fn health_answers_ok_with_the_version_without_a_session_before_setup() {
    let response = get_health(fixture_state_with(true, FakeSetupState::WithoutUser)).await;

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()[CONTENT_TYPE], "application/json");
    assert!(response.headers().get(SET_COOKIE).is_none());
    assert_eq!(
        json_body(response).await,
        json!({ "status": "ok", "version": env!("CARGO_PKG_VERSION") })
    );
}

// AC: SV-01.4
#[tokio::test]
async fn health_answers_503_unavailable_when_the_database_does_not_answer() {
    let response = get_health(fixture_state_with(false, FakeSetupState::WithUser)).await;

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(
        json_body(response).await,
        json!({ "status": "unavailable" })
    );
}

// AC: SV-01.4
#[tokio::test]
async fn health_needs_no_setup_check_even_when_it_fails() {
    let response = get_health(fixture_state_with(true, FakeSetupState::Failing)).await;

    assert_eq!(response.status(), StatusCode::OK);
}
