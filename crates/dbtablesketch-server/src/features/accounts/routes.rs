//! The account endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::{get, post};

use super::handlers::{change_password, read_account, update_account};
use crate::state::AppState;

/// `GET` and `PATCH /account` (AC-01.5) and `POST /account/password` (AC-01.6).
pub fn account_routes() -> Router<AppState> {
    Router::new()
        .route("/account", get(read_account).patch(update_account))
        .route("/account/password", post(change_password))
}
