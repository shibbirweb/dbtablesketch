//! The playground endpoint's path, merged into the API at `/api`.

use axum::Router;
use axum::routing::get;

use super::handlers::read_playground;
use crate::state::AppState;

/// `GET /playground` (PG-01.5).
pub fn playground_routes() -> Router<AppState> {
    Router::new().route("/playground", get(read_playground))
}
