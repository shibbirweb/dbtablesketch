//! The snapshot endpoints' wire shapes (PG-07). They go to strangers: nothing about who made one.

use serde::Serialize;
use serde_json::value::RawValue;

use super::repository::StoredSnapshot;
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `POST /api/snapshots`'s 201 answer (PG-07.3).
#[derive(Debug, Serialize)]
pub struct CreatedSnapshotBody {
    /// The id the link `/snapshot/<snapshot id>` has.
    pub snapshot_id: String,
}

/// `GET /api/snapshots/{snapshot_id}`'s 200 answer (PG-07.4).
#[derive(Debug, Serialize)]
pub struct SnapshotBody {
    /// When the snapshot was taken, as RFC 3339 text.
    pub created_at: String,
    /// The document exactly as it was sent.
    pub document: Box<RawValue>,
}

impl SnapshotBody {
    /// The answer for a stored snapshot.
    pub fn from_stored(stored: StoredSnapshot) -> Result<Self, AppError> {
        Ok(Self {
            created_at: wire_time(stored.created_at)?,
            document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
        })
    }
}
