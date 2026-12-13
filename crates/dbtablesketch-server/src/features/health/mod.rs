//! `GET /api/health` (SV-01.4): whether the server and its app database answer, for Docker's
//! health check and monitoring.

mod handlers;
mod routes;

use async_trait::async_trait;

pub use routes::health_routes;

/// The port the health endpoint reads.
#[async_trait]
pub trait HealthCheck: Send + Sync {
    /// Whether the app database answers a query.
    async fn database_answers(&self) -> bool;
}
