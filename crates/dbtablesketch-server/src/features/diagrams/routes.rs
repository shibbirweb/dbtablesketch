//! The diagram endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::get;

use super::handlers::{create_diagram, delete_diagram, list_diagrams, read_diagram, save_diagram};
use crate::state::AppState;

/// The largest document the diagram endpoints take: 32 MiB. A 2,000-table diagram with groups,
/// notes, enums and badges is about 3.6 MB, so this leaves room for wide tables and long notes
/// (decision D8 of the server-storage plan).
pub const DIAGRAM_BODY_LIMIT_BYTES: usize = 32 * 1024 * 1024;

/// `GET /diagrams` (SV-06.6, SV-06.12), `POST /diagrams` (SV-06.1) and `GET`, `PUT` and
/// `DELETE /diagrams/{diagram_id}` (SV-06.2 to SV-06.5), with their own body limit.
pub fn diagram_routes() -> Router<AppState> {
    Router::new()
        .route("/diagrams", get(list_diagrams).post(create_diagram))
        .route(
            "/diagrams/{diagram_id}",
            get(read_diagram).put(save_diagram).delete(delete_diagram),
        )
        .layer(DefaultBodyLimit::max(DIAGRAM_BODY_LIMIT_BYTES))
}
