//! The sharing endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post, put};

use super::handlers::{make_new_link, read_shared_diagram, set_visibility};
use crate::state::AppState;

/// The largest body changing the visibility takes: 1 KiB, far above `{"visibility":"private"}`.
pub const VISIBILITY_BODY_LIMIT_BYTES: usize = 1024;

/// The owner's `PUT /diagrams/{diagram_id}/visibility` (SH-01.1) and
/// `POST /diagrams/{diagram_id}/share-link` (SH-02.4), and everyone's `GET /shared/{share_id}`
/// (SH-01.2), which answers 405 to any other method (SH-01.4).
pub fn sharing_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/diagrams/{diagram_id}/visibility",
            put(set_visibility).layer(DefaultBodyLimit::max(VISIBILITY_BODY_LIMIT_BYTES)),
        )
        .route("/diagrams/{diagram_id}/share-link", post(make_new_link))
        .route("/shared/{share_id}", get(read_shared_diagram))
}
