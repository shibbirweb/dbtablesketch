//! The instance settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::get;

use super::handlers::{read_instance_settings, save_instance_settings};
use crate::state::AppState;

/// `GET` and `PUT /instance/settings` (SV-05.2 to SV-05.5).
pub fn instance_routes() -> Router<AppState> {
    Router::new().route(
        "/instance/settings",
        get(read_instance_settings).put(save_instance_settings),
    )
}
