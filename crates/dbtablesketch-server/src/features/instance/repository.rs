//! The port the instance settings are stored behind (decision D2): one row per key, its value as
//! JSON text.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;

/// Where the instance settings are stored.
#[async_trait]
pub trait InstanceSettingsRepository: Send + Sync {
    /// Every stored row as its key and its value's JSON text, ordered by key. A key with no row
    /// has never been saved.
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError>;

    /// Stores every key with its value's JSON text in one transaction, replacing a stored value,
    /// so either every value is saved or none is.
    async fn save(
        &self,
        values: Vec<(String, String)>,
        updated_at: OffsetDateTime,
    ) -> Result<(), AppError>;
}
