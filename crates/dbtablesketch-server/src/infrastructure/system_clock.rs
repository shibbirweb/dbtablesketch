//! The clock the binary runs with.

use time::OffsetDateTime;

use crate::features::auth::clock::Clock;

/// The operating system's clock, in UTC.
pub struct SystemClock;

impl Clock for SystemClock {
    fn now(&self) -> OffsetDateTime {
        OffsetDateTime::now_utc()
    }
}
