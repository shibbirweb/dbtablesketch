//! The diagram endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, put};

use super::handlers::{
    add_favorite, create_diagram, delete_diagram, list_diagrams, read_diagram, read_thumbnail,
    remove_favorite, save_diagram, upload_thumbnail,
};
use crate::state::AppState;

/// The largest document the diagram endpoints take unless `DBTABLESKETCH_MAX_DIAGRAM_BYTES` says
/// otherwise: 64 MiB (SV-05.8). A 2,000-table diagram with groups, notes, enums and badges is
/// about 3.6 MB, so this is a safety bound well above the largest supported diagram, not a
/// feature limit. It replaces server-storage's fixed 32 MiB (its decision D8; decision D4 of the
/// instance-settings-and-accounts plan).
pub const DEFAULT_MAX_DIAGRAM_BYTES: usize = 64 * 1024 * 1024;

/// The largest thumbnail the upload takes: 256 KiB of WebP (SV-06.13).
pub const THUMBNAIL_BODY_LIMIT_BYTES: usize = 256 * 1024;

/// `GET /diagrams` (SV-06.6, SV-06.12), `POST /diagrams` (SV-06.1) and `GET`, `PUT` and
/// `DELETE /diagrams/{diagram_id}` (SV-06.2 to SV-06.5), whose bodies are bounded by
/// `max_diagram_bytes` (SV-05.8), and `PUT`
/// and `GET /diagrams/{diagram_id}/thumbnail` (SV-06.13, SV-06.14), whose upload has a smaller
/// limit of its own: set on the method, it sits closer to the handler than the router's, so it
/// is the one that counts. `PUT` and `DELETE /diagrams/{diagram_id}/favorite` (DM-10.1) mark and
/// unmark the diagram as one of the user's favorites, without a body.
pub fn diagram_routes(max_diagram_bytes: usize) -> Router<AppState> {
    Router::new()
        .route("/diagrams", get(list_diagrams).post(create_diagram))
        .route(
            "/diagrams/{diagram_id}",
            get(read_diagram).put(save_diagram).delete(delete_diagram),
        )
        .route(
            "/diagrams/{diagram_id}/favorite",
            put(add_favorite).delete(remove_favorite),
        )
        .route(
            "/diagrams/{diagram_id}/thumbnail",
            put(upload_thumbnail)
                .layer(DefaultBodyLimit::max(THUMBNAIL_BODY_LIMIT_BYTES))
                .get(read_thumbnail),
        )
        .layer(DefaultBodyLimit::max(max_diagram_bytes))
}
