//! The health answer. Its body is fixed by SV-01.4, not the API's error shape, so a health check
//! reads it the same way whether the database answers or not.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use crate::state::AppState;

/// The server's version, as the health answer reports it.
const SERVER_VERSION: &str = env!("CARGO_PKG_VERSION");

/// 200 `{"status":"ok","version":...}` while the app database answers a query, else 503
/// `{"status":"unavailable"}`.
pub async fn health(State(state): State<AppState>) -> Response {
    if state.health.database_answers().await {
        (
            StatusCode::OK,
            Json(json!({ "status": "ok", "version": SERVER_VERSION })),
        )
            .into_response()
    } else {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "status": "unavailable" })),
        )
            .into_response()
    }
}
