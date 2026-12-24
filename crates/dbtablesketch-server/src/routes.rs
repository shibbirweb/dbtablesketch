//! The router's paths: the API under `/api/`, then everything else (the app's pages and files).

use axum::Router;
use axum::extract::{FromRef, FromRequestParts, OriginalUri, Request, State};
use axum::http::header::{
    CACHE_CONTROL, CONTENT_SECURITY_POLICY, CONTENT_TYPE, HeaderName, X_FRAME_OPTIONS,
};
use axum::http::request::Parts;
use axum::http::{HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::get;

use crate::assets::{AppFile, INDEX_FILE, cache_control_for, content_type_for};
use crate::error::AppError;
use crate::features::accounts::account_routes;
use crate::features::auth::auth_routes;
use crate::features::auth::current_user::{CurrentUser, send_renewed_session_cookie};
use crate::features::auth::guards::{
    SIGN_IN_PAGE_PATH, refuse_cross_origin_requests, require_setup, sign_in_page_location,
};
use crate::features::diagrams::routes::diagram_routes;
use crate::features::health::health_routes;
use crate::features::instance::routes::instance_routes;
use crate::features::instance::service::InstanceSettingsService;
use crate::features::playground::routes::playground_routes;
use crate::features::sharing::routes::{
    EMBED_PATH_PREFIX, SHARE_ID_PATH_PREFIXES, SHARED_VIEW_PATH_PREFIX, sharing_routes,
};
use crate::features::snapshots::routes::{
    SNAPSHOT_API_PATH_PREFIX, SNAPSHOT_ID_PATH_PREFIXES, SNAPSHOT_PAGE_PATH_PREFIX, snapshot_routes,
};
use crate::features::update_check::routes::update_check_routes;
use crate::features::versions::routes::version_routes;
use crate::state::AppState;

/// The folder of the app's built scripts, styles and modules: a missing file here is a 404, never
/// the app's page (SV-01.2).
const APP_FILES_FOLDER: &str = "_app/";

/// The first-run page every page path leads to while no user exists (SV-01.8, SV-03.1).
pub const SETUP_PAGE_PATH: &str = "/setup";

/// The sign-up page (AC-01.4), open to signed-out visitors like `/login` and `/setup`.
pub const SIGN_UP_PAGE_PATH: &str = "/sign-up";

/// The tools list (IM-12.4). It and the tools pages below it need no signing in: what they are given
/// is read in the browser.
pub const TOOLS_PAGE_PATH: &str = "/tools";

/// The playground's diagram list (PG-01). It and the pages below it open for everyone while the
/// instance setting `playground_open` is on; their diagrams stay in the visitor's browser.
pub const PLAYGROUND_PAGE_PATH: &str = "/draw";

/// The start page a signed-in visitor to `/setup` is sent to (SV-03.4).
pub const START_PAGE_PATH: &str = "/";

/// The path everything of the API is at or below.
const API_PATH: &str = "/api";

/// Tells search engines what to leave out; not one of the `http` crate's names.
const X_ROBOTS_TAG: HeaderName = HeaderName::from_static("x-robots-tag");

/// The answer to a page path on a server built without the app (decision D8).
pub const APP_NOT_BUILT_MESSAGE: &str =
    "This server was built without the app: build apps/web first.";

/// Every path the server answers, before the common layers. Feature routers are merged into
/// [`api_routes`]; every path outside `/api/` is the app's (`GET` and `HEAD`, 405 otherwise).
/// A renewed session's cookie goes out with any answer (SV-04.8), and the framing and robots
/// headers with every answer they cover, refusals and redirects too. The guards' layers read
/// `state`.
pub fn app_routes(state: &AppState) -> Router<AppState> {
    Router::new()
        .nest(API_PATH, api_routes(state))
        .fallback(get(serve_app_path))
        .layer(middleware::from_fn(send_renewed_session_cookie))
        .layer(middleware::from_fn(send_framing_and_robots_headers))
}

/// Middleware that says who may frame a page and what search engines may list, from the path alone,
/// so no answer tells whether a share id or snapshot id exists. Every path outside the API can be framed by this
/// server's own pages only, but the embed's by any site (SH-03.3), and so can a snapshot in the API
/// (PG-07.5); what is read through a share id (SH-01.7) or a snapshot id is not listed.
async fn send_framing_and_robots_headers(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_owned();
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    if path.starts_with(EMBED_PATH_PREFIX) {
        headers.insert(
            CONTENT_SECURITY_POLICY,
            HeaderValue::from_static("frame-ancestors *"),
        );
    } else if !is_page_at_or_below(API_PATH, &path) || path.starts_with(SNAPSHOT_API_PATH_PREFIX) {
        headers.insert(
            CONTENT_SECURITY_POLICY,
            HeaderValue::from_static("frame-ancestors 'self'"),
        );
        headers.insert(X_FRAME_OPTIONS, HeaderValue::from_static("SAMEORIGIN"));
    }
    if SHARE_ID_PATH_PREFIXES
        .iter()
        .chain(&SNAPSHOT_ID_PATH_PREFIXES)
        .any(|prefix| path.starts_with(prefix))
    {
        headers.insert(X_ROBOTS_TAG, HeaderValue::from_static("noindex"));
    }
    response
}

/// The API, nested at `/api`: any path no endpoint takes answers 404 `not_found` (SV-01.2).
/// Every path, the fallback too, goes through the cross-origin check (SV-04.13) and then the
/// setup guard (SV-03.1).
pub fn api_routes(state: &AppState) -> Router<AppState> {
    let routes = Router::new()
        .merge(health_routes())
        .merge(auth_routes())
        .merge(account_routes())
        .merge(diagram_routes(state.max_diagram_bytes))
        .merge(version_routes())
        .merge(sharing_routes())
        .merge(snapshot_routes(state.max_diagram_bytes))
        .merge(instance_routes())
        .merge(playground_routes())
        .merge(update_check_routes());
    #[cfg(debug_assertions)]
    let routes = routes.route(SLOW_TEST_PATH, get(slow_test_answer));
    routes
        .fallback(unknown_api_path)
        .layer(middleware::from_fn_with_state(state.clone(), require_setup))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            refuse_cross_origin_requests,
        ))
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
async fn serve_app_path(State(state): State<AppState>, request: Request) -> Response {
    let (mut request_parts, _body) = request.into_parts();
    let path = request_parts.uri.path().trim_start_matches('/');
    if let Some(file) = state.assets.file(path) {
        return file_response(path, file);
    }
    if path.starts_with(APP_FILES_FOLDER) {
        return (StatusCode::NOT_FOUND, "Not found").into_response();
    }
    match page_redirect(&state, &mut request_parts).await {
        Ok(Some(location)) => Redirect::to(&location).into_response(),
        Ok(None) => serve_page(&state),
        Err(error) => error.into_response(),
    }
}

/// Where a page path sends the visitor instead of the app's page, if anywhere. The one place that
/// decides it, in order: while no user exists every page but `/setup` goes to `/setup`
/// (SV-03.1); after that `/setup` goes to `/` when signed in and to `/login` when not (SV-03.4);
/// `/login`, `/sign-up` and the tools pages (IM-12.1) are open, and so are the shared view and the
/// embed for every share id and the snapshot page for every snapshot id (PG-07.5), since the page
/// itself says when one opens nothing (SH-03.7); the
/// playground is open unless its setting closes it (PG-01.1), when it sends a signed-in visitor to
/// `/` (PG-01.5); any other page sends a signed-out visitor to `/login?next=<path>` (SV-04.14). A
/// failing database is the `internal` error.
async fn page_redirect(
    state: &AppState,
    request_parts: &mut Parts,
) -> Result<Option<String>, AppError> {
    let path = request_parts.uri.path().to_owned();
    let has_any_user = state.setup.has_any_user().await?;
    if !has_any_user {
        let location = (path != SETUP_PAGE_PATH).then(|| SETUP_PAGE_PATH.to_owned());
        return Ok(location);
    }
    if path == SIGN_IN_PAGE_PATH
        || path == SIGN_UP_PAGE_PATH
        || is_page_at_or_below(TOOLS_PAGE_PATH, &path)
        || path.starts_with(SHARED_VIEW_PATH_PREFIX)
        || path.starts_with(EMBED_PATH_PREFIX)
        || path.starts_with(SNAPSHOT_PAGE_PATH_PREFIX)
    {
        return Ok(None);
    }
    let is_playground_page = is_page_at_or_below(PLAYGROUND_PAGE_PATH, &path);
    if is_playground_page && is_playground_open(state).await? {
        return Ok(None);
    }
    let is_signed_in = is_signed_in(state, request_parts).await?;
    if path == SETUP_PAGE_PATH {
        let location = if is_signed_in {
            START_PAGE_PATH
        } else {
            SIGN_IN_PAGE_PATH
        };
        return Ok(Some(location.to_owned()));
    }
    if is_signed_in {
        return Ok(is_playground_page.then(|| START_PAGE_PATH.to_owned()));
    }
    let path_and_query = request_parts
        .uri
        .path_and_query()
        .map_or(path.as_str(), |path_and_query| path_and_query.as_str());
    Ok(Some(sign_in_page_location(path_and_query)))
}

/// Whether the path is the given page or one below it, not one that only starts alike.
fn is_page_at_or_below(page_path: &str, path: &str) -> bool {
    path.strip_prefix(page_path)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

/// Whether the instance setting `playground_open` is on (PG-01.5).
async fn is_playground_open(state: &AppState) -> Result<bool, AppError> {
    let settings = InstanceSettingsService::from_ref(state).read().await?;
    Ok(settings.playground_open)
}

/// Whether the request has a working session, read the way [`CurrentUser`] reads it, so a
/// renewed session's cookie goes out with the page too (SV-04.8).
async fn is_signed_in(state: &AppState, request_parts: &mut Parts) -> Result<bool, AppError> {
    match CurrentUser::from_request_parts(request_parts, state).await {
        Ok(_) => Ok(true),
        Err(AppError::Unauthenticated) => Ok(false),
        Err(error) => Err(error),
    }
}

/// The app's page, which runs its own router in the browser: `index.html`, or 503 on a server
/// built without the app.
fn serve_page(state: &AppState) -> Response {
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
