//! The snapshot endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post};

use super::handlers::{create_snapshot, read_snapshot};
use crate::state::AppState;

/// What the path of a snapshot in the API starts with, before its id.
pub const SNAPSHOT_API_PATH_PREFIX: &str = "/api/snapshots/";

/// What the path of a snapshot's page starts with, before its id (PG-07.5).
pub const SNAPSHOT_PAGE_PATH_PREFIX: &str = "/snapshot/";

/// What every path with a snapshot id in it starts with.
pub const SNAPSHOT_ID_PATH_PREFIXES: [&str; 2] =
    [SNAPSHOT_API_PATH_PREFIX, SNAPSHOT_PAGE_PATH_PREFIX];

/// `POST /snapshots` (PG-07.3), whose body is bounded by `max_diagram_bytes` (SV-05.8), and
/// `GET /snapshots/{snapshot_id}`, which answers 405 to `PUT`, `PATCH` and `DELETE` (PG-07.4).
pub fn snapshot_routes(max_diagram_bytes: usize) -> Router<AppState> {
    Router::new()
        .route(
            "/snapshots",
            post(create_snapshot).layer(DefaultBodyLimit::max(max_diagram_bytes)),
        )
        .route("/snapshots/{snapshot_id}", get(read_snapshot))
}
