//! Logs through `tracing` (SV-01.10): the subscriber for the chosen format and level, and one line
//! per request.

use std::time::Instant;

use axum::extract::Request;
use axum::middleware::Next;
use axum::response::Response;
use tracing::{Level, Subscriber};
use tracing_subscriber::fmt::MakeWriter;

use crate::config::{LogFormat, LogLevel};
use crate::features::sharing::routes::SHARE_ID_PATH_PREFIXES;
use crate::features::snapshots::routes::SNAPSHOT_ID_PATH_PREFIXES;

/// The target of the line logged for each request.
pub const REQUEST_LOG_TARGET: &str = "dbtablesketch::request";

/// What stands for a share id or a snapshot id in the log.
const HIDDEN_ID: &str = "***";

impl From<LogLevel> for Level {
    fn from(log_level: LogLevel) -> Self {
        match log_level {
            LogLevel::Trace => Level::TRACE,
            LogLevel::Debug => Level::DEBUG,
            LogLevel::Info => Level::INFO,
            LogLevel::Warn => Level::WARN,
            LogLevel::Error => Level::ERROR,
        }
    }
}

/// A subscriber that writes events at `level` and above to `writer`: text lines, or one JSON
/// object per line with the event's fields at the top level. Text has no colours, since the logs
/// usually go to a container's log or a file.
pub fn log_subscriber<W>(
    format: LogFormat,
    level: LogLevel,
    writer: W,
) -> Box<dyn Subscriber + Send + Sync>
where
    W: for<'writer> MakeWriter<'writer> + Send + Sync + 'static,
{
    let builder = tracing_subscriber::fmt()
        .with_max_level(Level::from(level))
        .with_writer(writer);
    match format {
        LogFormat::Text => Box::new(builder.finish()),
        LogFormat::Json => Box::new(
            builder
                .json()
                .flatten_event(true)
                .with_current_span(false)
                .with_span_list(false)
                .finish(),
        ),
    }
}

/// Middleware that logs one line once each request is answered: method, path without its query
/// string (which can hold secrets) and with its share or snapshot id hidden,
/// status and duration in milliseconds.
pub async fn log_request(request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let path = path_without_secret_id(request.uri().path());
    let started = Instant::now();
    let response = next.run(request).await;
    let duration_ms = (started.elapsed().as_secs_f64() * 1_000_000.0).round() / 1_000.0;
    tracing::info!(
        target: REQUEST_LOG_TARGET,
        method = %method,
        path = %path,
        status = response.status().as_u16(),
        duration_ms,
        "request answered"
    );
    response
}

/// The path with the share id or snapshot id in it, if any, replaced by `***`: whoever has the id can
/// read the diagram, so it stays out of the log. What follows the id is kept.
fn path_without_secret_id(path: &str) -> String {
    let after_prefix = SHARE_ID_PATH_PREFIXES
        .iter()
        .chain(&SNAPSHOT_ID_PATH_PREFIXES)
        .find_map(|prefix| Some((prefix, path.strip_prefix(prefix)?)));
    let Some((prefix, after_prefix)) = after_prefix else {
        return path.to_owned();
    };
    let after_id = after_prefix
        .find('/')
        .map_or("", |id_end| &after_prefix[id_end..]);
    format!("{prefix}{HIDDEN_ID}{after_id}")
}
