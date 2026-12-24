//! How many snapshots one client address may make (PG-07.3): counted in memory over the last hour,
//! as the sign-in limit counts failures. The addresses are never stored or logged.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Mutex, MutexGuard, PoisonError};

use time::{Duration, OffsetDateTime};

/// How long a snapshot counts.
pub const SNAPSHOT_LIMIT_WINDOW: Duration = Duration::hours(1);

/// How many snapshots one client address may make within the window.
pub const SNAPSHOTS_PER_ADDRESS: usize = 30;

/// When each address made its snapshots within the window, oldest first. Times come from the caller,
/// so tests run it on a fixed clock.
#[derive(Default)]
pub struct SnapshotLimiter {
    creations_by_address: Mutex<HashMap<IpAddr, Vec<OffsetDateTime>>>,
}

impl SnapshotLimiter {
    /// When this address may make a snapshot again, `None` when it may now. Counts nothing.
    pub fn locked_until(
        &self,
        client_address: IpAddr,
        now: OffsetDateTime,
    ) -> Option<OffsetDateTime> {
        let mut creations_by_address = self.lock_creations();
        let creations = creations_by_address.get_mut(&client_address)?;
        forget_old_creations(creations, now);
        unlock_time(creations)
    }

    /// Counts a snapshot from this address, or answers when it may make one again and counts
    /// nothing. Checked and counted under one lock, so requests at the same time cannot pass the
    /// limit together.
    pub fn count_creation(
        &self,
        client_address: IpAddr,
        now: OffsetDateTime,
    ) -> Result<(), OffsetDateTime> {
        let mut creations_by_address = self.lock_creations();
        creations_by_address.retain(|_, creations| {
            forget_old_creations(creations, now);
            !creations.is_empty()
        });
        let creations = creations_by_address.entry(client_address).or_default();
        if let Some(locked_until) = unlock_time(creations) {
            return Err(locked_until);
        }
        creations.push(now);
        Ok(())
    }

    /// The counts, even after a panic while they were held: a list of times cannot be left half
    /// written.
    fn lock_creations(&self) -> MutexGuard<'_, HashMap<IpAddr, Vec<OffsetDateTime>>> {
        self.creations_by_address
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

fn forget_old_creations(creations: &mut Vec<OffsetDateTime>, now: OffsetDateTime) {
    creations.retain(|created_at| *created_at > now - SNAPSHOT_LIMIT_WINDOW);
}

/// When the creation that keeps the list at the limit leaves the window, `None` below the limit.
fn unlock_time(creations: &[OffsetDateTime]) -> Option<OffsetDateTime> {
    let oldest_counted = creations.len().checked_sub(SNAPSHOTS_PER_ADDRESS)?;
    Some(creations[oldest_counted] + SNAPSHOT_LIMIT_WINDOW)
}
