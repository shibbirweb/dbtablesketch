//! DBTableSketch server.
//!
//! One binary that serves the embedded app and the API on one address (SV-01). The layers follow
//! decision D17 (`docs/plans/10-architecture.md`): handlers parse, call and respond; services hold
//! the rules; ports are traits; adapters live in `infrastructure/`.

use std::future::Future;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::http::HeaderValue;
use axum::http::header::{REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS};
use axum::middleware;
use tokio::net::TcpListener;
use tokio::sync::Notify;
use tower_http::compression::CompressionLayer;
use tower_http::set_header::SetResponseHeaderLayer;

pub mod assets;
pub mod config;
pub mod error;
pub mod features;
pub mod healthcheck;
pub mod infrastructure;
pub mod logging;
pub mod routes;
pub mod state;

use crate::state::AppState;

/// The whole server: every path with its state, wrapped in the common layers.
pub fn build_router(state: AppState) -> Router {
    with_common_layers(routes::app_routes(&state).with_state(state))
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

/// How long the requests in flight may take once the shutdown signal arrives (SV-01.9 asks for an
/// exit within 10 seconds of the signal, so this leaves room to close the database and exit).
pub const SHUTDOWN_GRACE_PERIOD: Duration = Duration::from_secs(8);

/// How [`serve`] ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ServeOutcome {
    /// Every request in flight was answered after the shutdown signal.
    Finished,
    /// Some requests were still running when [`SHUTDOWN_GRACE_PERIOD`] ran out; they were dropped.
    GracePeriodOver,
}

/// Serves `router` on `listener` until `shutdown_signal` completes, then stops accepting
/// connections and waits up to [`SHUTDOWN_GRACE_PERIOD`] for the requests in flight (SV-01.9).
/// Each request carries its connection's address, the client address of SV-04.12.
pub async fn serve<Signal>(
    listener: TcpListener,
    router: Router,
    shutdown_signal: Signal,
) -> std::io::Result<ServeOutcome>
where
    Signal: Future<Output = ()> + Send + 'static,
{
    let shutdown_started = Arc::new(Notify::new());
    let shutdown_notifier = Arc::clone(&shutdown_started);
    let server = axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        shutdown_signal.await;
        // `notify_one` keeps the wake-up when nobody waits yet, so the grace timer never misses it.
        shutdown_notifier.notify_one();
    });
    let grace_period_over = async {
        shutdown_started.notified().await;
        tokio::time::sleep(SHUTDOWN_GRACE_PERIOD).await;
    };
    tokio::select! {
        result = server => result.map(|()| ServeOutcome::Finished),
        () = grace_period_over => Ok(ServeOutcome::GracePeriodOver),
    }
}
