//! DBTableSketch server.
//!
//! One binary that serves the embedded app and the API on one address (SV-01). The layers follow
//! decision D17 (`docs/plans/10-architecture.md`): handlers parse, call and respond; services hold
//! the rules; ports are traits; adapters live in `infrastructure/`.

use axum::Router;
use axum::http::HeaderValue;
use axum::http::header::{REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS};
use axum::middleware;
use tower_http::compression::CompressionLayer;
use tower_http::set_header::SetResponseHeaderLayer;

pub mod assets;
pub mod config;
pub mod error;
pub mod features;
pub mod infrastructure;
pub mod logging;
pub mod routes;
pub mod state;

use crate::state::AppState;

/// The whole server: every path with its state, wrapped in the common layers.
pub fn build_router(state: AppState) -> Router {
    with_common_layers(routes::app_routes().with_state(state))
}

/// Wraps a router in the layers every response goes through: gzip or brotli when the request asks
/// for it (SV-01.3, decision D9), the request line (SV-01.10) and the security headers
/// (SV-01.12), outermost so errors and fallbacks get them too. Layers only cover the routes
/// already in the router, so this is applied last.
pub fn with_common_layers(router: Router) -> Router {
    router
        .layer(CompressionLayer::new())
        .layer(middleware::from_fn(logging::log_request))
        .layer(SetResponseHeaderLayer::overriding(
            X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
}
