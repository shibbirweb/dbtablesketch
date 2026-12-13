//! The health endpoint's path, merged into the API at `/api`.

use axum::Router;
use axum::routing::get;

use super::handlers::health;
use crate::state::AppState;

/// `GET /health`: no session and no setup check (SV-01.4).
pub fn health_routes() -> Router<AppState> {
    Router::new().route("/health", get(health))
}
