//! The instance settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::get;

use super::handlers::{read_instance_settings, read_public_instance, save_instance_settings};
use crate::state::AppState;

/// `GET` and `PUT /instance/settings` (SV-05.2 to SV-05.5) and `GET /instance/public` (SV-05.7).
pub fn instance_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/instance/settings",
            get(read_instance_settings).put(save_instance_settings),
        )
        .route("/instance/public", get(read_public_instance))
}
