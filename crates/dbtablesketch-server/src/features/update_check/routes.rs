//! The update check endpoint's path, merged into the API at `/api` next to the instance settings
//! (decision D1 of the update-check plan).

use axum::Router;
use axum::routing::get;

use super::handlers::{check_for_updates, read_update_check};
use crate::state::AppState;

/// The path of both update check routes, under `/api`.
pub const UPDATE_CHECK_PATH: &str = "/instance/update-check";

/// `GET` and `POST /instance/update-check` (SV-08.2, SV-08.3, SV-08.7, SV-08.8).
pub fn update_check_routes() -> Router<AppState> {
    Router::new().route(
        UPDATE_CHECK_PATH,
        get(read_update_check).post(check_for_updates),
    )
}
