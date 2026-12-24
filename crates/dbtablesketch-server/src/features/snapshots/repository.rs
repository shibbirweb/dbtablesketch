//! The port snapshots are stored behind (PG-05, PG-07).

use async_trait::async_trait;
use time::OffsetDateTime;

use super::snapshot_id::SnapshotId;
use crate::error::AppError;

/// A snapshot to store. It has no field for who made it, on purpose.
#[derive(Clone, Debug)]
pub struct NewSnapshot {
    /// The id its link has.
    pub id: SnapshotId,
    /// The document exactly as it was sent.
    pub document: String,
    /// When it was made.
    pub created_at: OffsetDateTime,
    /// When it expires unless it is opened before, in whole seconds.
    pub expires_at: OffsetDateTime,
}

/// A snapshot as a request reads it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredSnapshot {
    /// The document exactly as it was sent.
    pub document: String,
    /// When it was made.
    pub created_at: OffsetDateTime,
}

/// What opening a snapshot found.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum OpenSnapshotOutcome {
    /// The snapshot, whose expiry has moved.
    Opened(StoredSnapshot),
    /// The snapshot is past its date, or its document is deleted already; nothing changed.
    Expired,
    /// No snapshot has this id.
    NotFound,
}

/// Where snapshots are stored.
#[async_trait]
pub trait SnapshotRepository: Send + Sync {
    /// Stores a new snapshot.
    async fn create(&self, new_snapshot: NewSnapshot) -> Result<(), AppError>;

    /// Reads a snapshot and moves its expiry to `new_expires_at` (whole seconds). With
    /// `enforced_at`, one whose expiry is at or before that time has expired; without it no date
    /// counts, and only a snapshot whose document is deleted has expired.
    async fn open(
        &self,
        snapshot_id: &SnapshotId,
        enforced_at: Option<OffsetDateTime>,
        new_expires_at: OffsetDateTime,
    ) -> Result<OpenSnapshotOutcome, AppError>;

    /// Deletes the document of every snapshot whose expiry is at or before `now`. The snapshots'
    /// ids stay, so their links answer that they have expired.
    async fn delete_expired_documents(&self, now: OffsetDateTime) -> Result<(), AppError>;
}
