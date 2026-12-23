//! The version endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post};

use super::handlers::{delete_version, list_versions, read_version, tag_version};
use crate::state::AppState;

/// The largest body tagging a version takes: 64 KiB, well above the longest name and note, since
/// the document is never sent (VH-01.3).
pub const TAG_BODY_LIMIT_BYTES: usize = 64 * 1024;

/// `POST` (VH-01.3) and `GET /diagrams/{diagram_id}/versions` (VH-02.2), and `GET` (VH-03.3) and
/// `DELETE /diagrams/{diagram_id}/versions/{version_id}` (VH-02.3).
pub fn version_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/diagrams/{diagram_id}/versions",
            post(tag_version)
                .layer(DefaultBodyLimit::max(TAG_BODY_LIMIT_BYTES))
                .get(list_versions),
        )
        .route(
            "/diagrams/{diagram_id}/versions/{version_id}",
            get(read_version).delete(delete_version),
        )
}
