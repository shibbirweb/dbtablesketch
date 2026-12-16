//! The auth endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::{get, post};

use super::handlers::{
    current_session, setup, setup_status, sign_in, sign_out, sign_out_everywhere, sign_up,
};
use crate::state::AppState;

/// `GET /setup` (SV-03.6), `POST /setup` (SV-03.3), sign-up (AC-01.2) and the session endpoints
/// under `/auth` (SV-04.2, SV-04.9).
pub fn auth_routes() -> Router<AppState> {
    Router::new()
        .route("/setup", get(setup_status).post(setup))
        .route("/auth/sign-up", post(sign_up))
        .route("/auth/sign-in", post(sign_in))
        .route("/auth/session", get(current_session))
        .route("/auth/sign-out", post(sign_out))
        .route("/auth/sign-out-everywhere", post(sign_out_everywhere))
}
