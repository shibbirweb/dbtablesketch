//! The auth endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::post;

use super::handlers::setup;
use crate::state::AppState;

/// `POST /setup` (SV-03.3).
pub fn auth_routes() -> Router<AppState> {
    Router::new().route("/setup", post(setup))
}
