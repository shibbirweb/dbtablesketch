//! The rules of snapshots (PG-05, PG-07.3, PG-07.4): anyone makes one while the playground is open,
//! within its table cap and the limit for one client address; it never changes; and its expiry is
//! always stored but counts only while the instance setting `snapshot_expiry` is on.

use std::net::IpAddr;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use time::{Duration, OffsetDateTime};

use super::repository::{NewSnapshot, OpenSnapshotOutcome, SnapshotRepository, StoredSnapshot};
use super::snapshot_id::SnapshotId;
use super::snapshot_limit::SnapshotLimiter;
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::seconds_until;
use crate::features::diagrams::service::read_diagram_document;
use crate::features::instance::service::InstanceSettingsService;
use crate::state::AppState;

/// How long a snapshot nobody opens is kept (PG-05.2).
pub const UNOPENED_SNAPSHOT_LIFETIME: Duration = Duration::days(30);

/// How long a snapshot is kept after each opening (PG-05.2).
pub const OPENED_SNAPSHOT_LIFETIME: Duration = Duration::days(365);

/// The message an unknown or malformed snapshot id answers with.
const SNAPSHOT_NOT_FOUND_MESSAGE: &str = "No snapshot has this id.";

/// Makes and opens snapshots, with the ports it needs.
#[derive(Clone)]
pub struct SnapshotService {
    snapshots: Arc<dyn SnapshotRepository>,
    instance_settings: InstanceSettingsService,
    snapshot_limiter: Arc<SnapshotLimiter>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for SnapshotService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            snapshots: state.snapshots.clone(),
            instance_settings: InstanceSettingsService::from_ref(state),
            snapshot_limiter: state.snapshot_limiter.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl SnapshotService {
    /// Stores the document as a new snapshot and answers its id (PG-07.3). Only a snapshot that is
    /// made counts for the address's limit. While `snapshot_expiry` is on, the documents of all
    /// expired snapshots are deleted too, so the ones nobody opens go when new ones come.
    pub async fn create(
        &self,
        client_address: IpAddr,
        document: Result<Bytes, AppError>,
    ) -> Result<SnapshotId, AppError> {
        let settings = self.instance_settings.read().await?;
        if !settings.playground_open {
            return Err(AppError::PlaygroundClosed);
        }
        let now = self.clock.now();
        // Before the document is read, so a locked address costs the server little.
        if let Some(locked_until) = self.snapshot_limiter.locked_until(client_address, now) {
            return Err(too_many_snapshots(now, locked_until));
        }
        let checked_document = read_diagram_document(&document?)?;
        let is_over_table_cap = settings
            .playground_table_cap
            .is_some_and(|table_cap| checked_document.list_fields.table_count > table_cap.into());
        if is_over_table_cap {
            return Err(AppError::TableCap);
        }
        self.snapshot_limiter
            .count_creation(client_address, now)
            .map_err(|locked_until| too_many_snapshots(now, locked_until))?;
        let snapshot_id = SnapshotId::generate()?;
        self.snapshots
            .create(NewSnapshot {
                id: snapshot_id.clone(),
                document: checked_document.text,
                created_at: now,
                expires_at: expiry_after(now, UNOPENED_SNAPSHOT_LIFETIME)?,
            })
            .await?;
        if settings.snapshot_expiry {
            self.snapshots.delete_expired_documents(now).await?;
        }
        Ok(snapshot_id)
    }

    /// The snapshot with this id, whose expiry moves to a year from now (PG-05.2). While
    /// `snapshot_expiry` is on, one past its date has expired and its document is deleted (PG-05.3).
    /// A closed playground still opens the snapshots made before.
    pub async fn open(&self, snapshot_id: Option<&str>) -> Result<StoredSnapshot, AppError> {
        let snapshot_id = snapshot_id
            .and_then(SnapshotId::parse)
            .ok_or_else(snapshot_not_found)?;
        let settings = self.instance_settings.read().await?;
        let now = self.clock.now();
        let outcome = self
            .snapshots
            .open(
                &snapshot_id,
                settings.snapshot_expiry.then_some(now),
                expiry_after(now, OPENED_SNAPSHOT_LIFETIME)?,
            )
            .await?;
        match outcome {
            OpenSnapshotOutcome::Opened(snapshot) => Ok(snapshot),
            OpenSnapshotOutcome::Expired => {
                if settings.snapshot_expiry {
                    self.snapshots.delete_expired_documents(now).await?;
                }
                Err(AppError::SnapshotExpired)
            }
            OpenSnapshotOutcome::NotFound => Err(snapshot_not_found()),
        }
    }
}

/// `lifetime` after `now` in whole seconds, which is how expiry dates are stored.
fn expiry_after(now: OffsetDateTime, lifetime: Duration) -> Result<OffsetDateTime, AppError> {
    (now + lifetime)
        .replace_nanosecond(0)
        .map_err(AppError::internal)
}

fn too_many_snapshots(now: OffsetDateTime, locked_until: OffsetDateTime) -> AppError {
    AppError::TooManySnapshots {
        retry_after_seconds: seconds_until(now, locked_until),
    }
}

/// The 404 every id that opens nothing answers with.
fn snapshot_not_found() -> AppError {
    AppError::NotFound {
        message: SNAPSHOT_NOT_FOUND_MESSAGE.to_owned(),
    }
}
