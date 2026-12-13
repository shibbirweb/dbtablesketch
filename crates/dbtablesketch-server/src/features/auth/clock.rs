//! The port the server reads the time from, so tests can fix it.

use time::OffsetDateTime;

/// Where the current time comes from.
pub trait Clock: Send + Sync {
    /// The current time in UTC.
    fn now(&self) -> OffsetDateTime;
}
