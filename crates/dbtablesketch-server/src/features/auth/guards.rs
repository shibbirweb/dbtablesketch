//! The guards in front of the API (SV-03.1, SV-04.13): setup first, and no unsafe request from
//! another site. Page paths have their own rules in `routes::serve_page` (SV-03.4, SV-04.14),
//! which use [`sign_in_page_location`].

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use async_trait::async_trait;
use axum::extract::{OriginalUri, Request, State};
use axum::http::header::{HOST, ORIGIN};
use axum::http::{HeaderMap, Method};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use super::repository::SetupState;
use crate::error::AppError;
use crate::state::AppState;

/// The API paths that answer before setup (SV-03.1): health, setup itself, and the public answer
/// the signed-out pages read (SV-05.7), which says sign-up is closed until the admin opens it.
const PATHS_OPEN_BEFORE_SETUP: [&str; 3] = ["/api/health", "/api/setup", "/api/instance/public"];

/// The debug build's test paths (`routes::SLOW_TEST_PATH`) answer before setup too, so the
/// shutdown test can run on a fresh server. The release build has no such paths.
const TEST_PATHS_PREFIX: &str = "/api/test/";

/// The request header browsers send to say where a request without `Origin` came from.
const SEC_FETCH_SITE: &str = "sec-fetch-site";

/// The sign-in page signed-out visitors are sent to (SV-04.14).
pub const SIGN_IN_PAGE_PATH: &str = "/login";

/// [`SetupState`] that remembers a `true`: setup cannot be undone (no feature removes the last
/// user), so once a user exists the guards stop asking the database.
pub struct RememberedSetupState {
    setup: Arc<dyn SetupState>,
    is_set_up: AtomicBool,
}

impl RememberedSetupState {
    /// Asks `setup` until it answers `true` once.
    pub fn new(setup: Arc<dyn SetupState>) -> Self {
        Self {
            setup,
            is_set_up: AtomicBool::new(false),
        }
    }
}

#[async_trait]
impl SetupState for RememberedSetupState {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        if self.is_set_up.load(Ordering::Relaxed) {
            return Ok(true);
        }
        let has_any_user = self.setup.has_any_user().await?;
        if has_any_user {
            self.is_set_up.store(true, Ordering::Relaxed);
        }
        Ok(has_any_user)
    }
}

/// A layer on the API (SV-03.1): while no user exists, every path but health and setup answers
/// 409 `setup_required`.
pub async fn require_setup(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    if is_open_before_setup(full_path(&request)) {
        return next.run(request).await;
    }
    match state.setup.has_any_user().await {
        Ok(true) => next.run(request).await,
        Ok(false) => AppError::SetupRequired.into_response(),
        Err(error) => error.into_response(),
    }
}

fn is_open_before_setup(path: &str) -> bool {
    if cfg!(debug_assertions) && path.starts_with(TEST_PATHS_PREFIX) {
        return true;
    }
    PATHS_OPEN_BEFORE_SETUP.contains(&path)
}

/// The request's path as the browser sent it, before `/api` was stripped by nesting.
fn full_path(request: &Request) -> &str {
    request
        .extensions()
        .get::<OriginalUri>()
        .map_or_else(|| request.uri().path(), |original_uri| original_uri.path())
}

/// A layer on the API (SV-04.13): a `POST`, `PUT`, `PATCH` or `DELETE` whose `Origin` is not the
/// instance's, or that has no `Origin` and `Sec-Fetch-Site: cross-site`, answers 403
/// `cross_origin` before any handler runs. It sits outside [`require_setup`], so a setup from
/// another site is refused too.
pub async fn refuse_cross_origin_requests(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    let is_unsafe_method =
        [Method::POST, Method::PUT, Method::PATCH, Method::DELETE].contains(request.method());
    if is_unsafe_method && is_cross_origin(&request, state.public_url.as_deref()) {
        return AppError::CrossOrigin.into_response();
    }
    next.run(request).await
}

fn is_cross_origin(request: &Request, public_url: Option<&str>) -> bool {
    let headers = request.headers();
    let Some(origin) = headers.get(ORIGIN) else {
        return header_text(headers, SEC_FETCH_SITE) == Some("cross-site");
    };
    let Some(origin) = origin.to_str().ok().and_then(WebOrigin::parse) else {
        // `null` (a sandboxed page or a file) and anything unreadable are another site.
        return true;
    };
    match public_url {
        // The public URL names the instance: scheme, host and port must all match.
        Some(public_url) => WebOrigin::parse(public_url).as_ref() != Some(&origin),
        // Without it, the request's own host stands in; the scheme is unknown behind a proxy.
        None => {
            let host = header_text(headers, HOST.as_str()).or_else(|| {
                request
                    .uri()
                    .authority()
                    .map(|authority| authority.as_str())
            });
            host.map(|host| origin.host_without_default_port(host)) != Some(origin.host)
        }
    }
}

fn header_text<'headers>(headers: &'headers HeaderMap, name: &str) -> Option<&'headers str> {
    headers.get(name).and_then(|value| value.to_str().ok())
}

/// A web origin: scheme and host with its port, lowercase, without the scheme's default port.
#[derive(Debug, PartialEq, Eq)]
struct WebOrigin {
    scheme: String,
    host: String,
}

impl WebOrigin {
    /// The origin of an `http://` or `https://` URL (an `Origin` header or the public URL).
    fn parse(url: &str) -> Option<Self> {
        let (scheme, rest) = url.split_once("://")?;
        let scheme = scheme.to_ascii_lowercase();
        if scheme != "http" && scheme != "https" {
            return None;
        }
        let host = rest
            .split(['/', '?', '#'])
            .next()
            .unwrap_or_default()
            .to_ascii_lowercase();
        if host.is_empty() || host.contains('@') {
            return None;
        }
        let mut origin = Self {
            scheme,
            host: String::new(),
        };
        origin.host = origin.host_without_default_port(&host);
        Some(origin)
    }

    /// A host with its port, lowercase, without this scheme's default port (`:80`, `:443`).
    fn host_without_default_port(&self, host: &str) -> String {
        let default_port = if self.scheme == "https" {
            ":443"
        } else {
            ":80"
        };
        let host = host.to_ascii_lowercase();
        match host.strip_suffix(default_port) {
            Some(host_without_port) => host_without_port.to_owned(),
            None => host,
        }
    }
}

/// Where a signed-out visitor to a page goes (SV-04.14): `/login?next=` and the page's path with
/// its query string, percent-encoded as a query value.
pub fn sign_in_page_location(path_and_query: &str) -> String {
    format!(
        "{SIGN_IN_PAGE_PATH}?next={}",
        percent_encoded_query_value(path_and_query)
    )
}

/// Every byte but the unreserved characters of RFC 3986 as `%XX`.
fn percent_encoded_query_value(value: &str) -> String {
    value
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}
