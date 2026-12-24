//! The sharing endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post, put};

use super::handlers::{
    list_shared_versions, make_new_link, read_share_image, read_shared_diagram,
    read_shared_version, set_visibility, upload_share_image,
};
use crate::state::AppState;

/// The largest body changing the visibility takes: 1 KiB, far above `{"visibility":"private"}`.
pub const VISIBILITY_BODY_LIMIT_BYTES: usize = 1024;

/// The largest share image the upload takes: 5 MiB of PNG (SH-04.2).
pub const SHARE_IMAGE_BODY_LIMIT_BYTES: usize = 5 * 1024 * 1024;

/// What the shared view's page paths start with, before the share id (SH-01.5).
pub const SHARED_VIEW_PATH_PREFIX: &str = "/s/";

/// What the embed's page paths start with, before the share id (SH-03.2).
pub const EMBED_PATH_PREFIX: &str = "/embed/";

/// What every path with a share id in it starts with (decision D21): the API, the shared view and
/// the embed.
pub const SHARE_ID_PATH_PREFIXES: [&str; 3] =
    ["/api/shared/", SHARED_VIEW_PATH_PREFIX, EMBED_PATH_PREFIX];

/// The owner's `PUT /diagrams/{diagram_id}/visibility` (SH-01.1),
/// `POST /diagrams/{diagram_id}/share-link` (SH-02.4) and
/// `PUT /diagrams/{diagram_id}/share-image` (SH-04.2), and everyone's `GET /shared/{share_id}`
/// (SH-01.2) with its `image.png` (SH-04.3) and `versions` (VH-06.2), which answer 405 to any other
/// method (SH-01.4).
pub fn sharing_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/diagrams/{diagram_id}/visibility",
            put(set_visibility).layer(DefaultBodyLimit::max(VISIBILITY_BODY_LIMIT_BYTES)),
        )
        .route("/diagrams/{diagram_id}/share-link", post(make_new_link))
        .route(
            "/diagrams/{diagram_id}/share-image",
            put(upload_share_image).layer(DefaultBodyLimit::max(SHARE_IMAGE_BODY_LIMIT_BYTES)),
        )
        .route("/shared/{share_id}", get(read_shared_diagram))
        .route("/shared/{share_id}/image.png", get(read_share_image))
        .route("/shared/{share_id}/versions", get(list_shared_versions))
        .route(
            "/shared/{share_id}/versions/{version_id}",
            get(read_shared_version),
        )
}
