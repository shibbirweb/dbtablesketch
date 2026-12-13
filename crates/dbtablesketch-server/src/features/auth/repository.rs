//! The ports first-run setup reads.

use async_trait::async_trait;

use crate::error::AppError;

/// Whether the instance has been set up: until the first user exists, page paths lead to
/// `/setup` (SV-01.8, SV-03.1).
#[async_trait]
pub trait SetupState: Send + Sync {
    /// Whether at least one user exists.
    async fn has_any_user(&self) -> Result<bool, AppError>;
}
