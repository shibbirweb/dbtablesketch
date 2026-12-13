//! The router's paths: the API under `/api/`, then everything else (the app's pages and files).

use axum::Router;
use axum::extract::OriginalUri;
use axum::http::StatusCode;

use crate::error::AppError;
use crate::state::AppState;

/// Every path the server answers, before the common layers. Feature routers are merged into
/// [`api_routes`].
pub fn app_routes() -> Router<AppState> {
    Router::new()
        .nest("/api", api_routes())
        .fallback(unknown_page)
}

/// The API, nested at `/api`: any path no endpoint takes answers 404 `not_found` (SV-01.2).
pub fn api_routes() -> Router<AppState> {
    Router::new().fallback(unknown_api_path)
}

async fn unknown_api_path(OriginalUri(original_uri): OriginalUri) -> AppError {
    AppError::NotFound {
        message: format!("No API endpoint at {}", original_uri.path()),
    }
}

/// Paths outside `/api/` answer a plain 404 until the server embeds the app.
async fn unknown_page() -> StatusCode {
    StatusCode::NOT_FOUND
}
