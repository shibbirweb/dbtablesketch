//! The router's paths: the API under `/api/`, then everything else (the app's pages and files).

use axum::Router;
use axum::extract::{OriginalUri, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{StatusCode, Uri};
use axum::middleware;
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::get;

use crate::assets::{AppFile, INDEX_FILE, cache_control_for, content_type_for};
use crate::error::AppError;
use crate::features::auth::auth_routes;
use crate::features::auth::current_user::send_renewed_session_cookie;
use crate::features::health::health_routes;
use crate::state::AppState;

/// The folder of the app's built scripts, styles and modules: a missing file here is a 404, never
/// the app's page (SV-01.2).
const APP_FILES_FOLDER: &str = "_app/";

/// The first-run page every page path leads to while no user exists (SV-01.8, SV-03.1).
pub const SETUP_PAGE_PATH: &str = "/setup";

/// The answer to a page path on a server built without the app (decision D8).
pub const APP_NOT_BUILT_MESSAGE: &str =
    "This server was built without the app: build apps/web first.";

/// Every path the server answers, before the common layers. Feature routers are merged into
/// [`api_routes`]; every path outside `/api/` is the app's (`GET` and `HEAD`, 405 otherwise).
/// A renewed session's cookie goes out with any answer (SV-04.8).
pub fn app_routes() -> Router<AppState> {
    Router::new()
        .nest("/api", api_routes())
        .fallback(get(serve_app_path))
        .layer(middleware::from_fn(send_renewed_session_cookie))
}

/// The API, nested at `/api`: any path no endpoint takes answers 404 `not_found` (SV-01.2).
pub fn api_routes() -> Router<AppState> {
    let routes = Router::new().merge(health_routes()).merge(auth_routes());
    #[cfg(debug_assertions)]
    let routes = routes.route(SLOW_TEST_PATH, get(slow_test_answer));
    routes.fallback(unknown_api_path)
}

/// A path that answers after the given number of milliseconds, so the shutdown test (SV-01.9) can
/// hold a request in flight while the signal arrives. Only debug builds have it: the release
/// binary people run never does.
#[cfg(debug_assertions)]
pub const SLOW_TEST_PATH: &str = "/test/slow/{milliseconds}";

#[cfg(debug_assertions)]
async fn slow_test_answer(
    axum::extract::Path(milliseconds): axum::extract::Path<u64>,
) -> &'static str {
    tokio::time::sleep(std::time::Duration::from_millis(milliseconds)).await;
    "slow answer"
}

async fn unknown_api_path(OriginalUri(original_uri): OriginalUri) -> AppError {
    AppError::NotFound {
        message: format!("No API endpoint at {}", original_uri.path()),
    }
}

/// A path outside `/api/` (SV-01.2): the app's file at that path when there is one, a 404 for a
/// missing file under `/_app/`, and the app's page for any other path.
async fn serve_app_path(State(state): State<AppState>, uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    if let Some(file) = state.assets.file(path) {
        return file_response(path, file);
    }
    if path.starts_with(APP_FILES_FOLDER) {
        return (StatusCode::NOT_FOUND, "Not found").into_response();
    }
    serve_page(&state, path).await
}

/// The app's page, which runs its own router in the browser. The one place that decides what a
/// page path answers: a redirect to `/setup` while no user exists (except `/setup` itself), the
/// `internal` error when that cannot be read, else `index.html`.
async fn serve_page(state: &AppState, path: &str) -> Response {
    let is_setup_page = path == SETUP_PAGE_PATH.trim_start_matches('/');
    if !is_setup_page {
        match state.setup.has_any_user().await {
            Ok(true) => {}
            Ok(false) => return Redirect::to(SETUP_PAGE_PATH).into_response(),
            Err(error) => return error.into_response(),
        }
    }
    match state.assets.file(INDEX_FILE) {
        Some(file) => file_response(INDEX_FILE, file),
        None => (StatusCode::SERVICE_UNAVAILABLE, APP_NOT_BUILT_MESSAGE).into_response(),
    }
}

/// A file with its content type and cache header (SV-01.3).
fn file_response(path: &str, file: AppFile) -> Response {
    (
        [
            (CONTENT_TYPE, content_type_for(path)),
            (CACHE_CONTROL, cache_control_for(path)),
        ],
        file.bytes,
    )
        .into_response()
}
