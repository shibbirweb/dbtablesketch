//! The sign-in rate limit (SV-04.11, decision D3's Sign-in rate limit row): failed sign-ins are
//! counted in memory per client address, and per email address from each client address, over
//! the last 15 minutes. No crate: a per-route limiter cannot key by the email in the body.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;

use time::{Duration, OffsetDateTime};

/// How long a failed sign-in counts (SV-04.11).
pub const SIGN_IN_LIMIT_WINDOW: Duration = Duration::minutes(15);

/// How many failed sign-ins for one email from one client address lock that email there.
pub const FAILED_SIGN_INS_PER_EMAIL: usize = 5;

/// How many failed sign-ins from one client address, over every email, lock that address.
pub const FAILED_SIGN_INS_PER_ADDRESS: usize = 20;

/// The failed sign-ins of one client address within the window, oldest first.
#[derive(Default)]
struct AddressFailures {
    /// Every failure from the address, whatever the email.
    all_failures: Vec<OffsetDateTime>,
    /// The failures for each email (trimmed, lowercase) from the address.
    failures_by_email: HashMap<String, Vec<OffsetDateTime>>,
}

impl AddressFailures {
    /// Drops the failures older than the window and the emails left with none.
    fn forget_failures_before(&mut self, window_start: OffsetDateTime) {
        self.all_failures
            .retain(|failed_at| *failed_at > window_start);
        self.failures_by_email.retain(|_, failures| {
            failures.retain(|failed_at| *failed_at > window_start);
            !failures.is_empty()
        });
    }

    fn is_empty(&self) -> bool {
        self.all_failures.is_empty()
    }
}

/// Counts failed sign-ins and says when an address, or an email from it, is locked. Times come
/// from the caller (the auth service's `Clock`), so tests run it on a fixed clock. Old failures
/// are dropped as it goes, so its memory holds at most the last 15 minutes of failures.
#[derive(Default)]
pub struct SignInLimiter {
    failures_by_address: Mutex<HashMap<IpAddr, AddressFailures>>,
}

impl SignInLimiter {
    /// When sign-in for this email from this address opens again, `None` when it is open now: an
    /// address with [`FAILED_SIGN_INS_PER_ADDRESS`] failures in the window, or an email with
    /// [`FAILED_SIGN_INS_PER_EMAIL`] from it, stays locked until enough of them are older than
    /// [`SIGN_IN_LIMIT_WINDOW`].
    pub fn locked_until(
        &self,
        client_address: IpAddr,
        email: &str,
        now: OffsetDateTime,
    ) -> Option<OffsetDateTime> {
        let mut failures_by_address = self.lock_failures();
        let address_failures = failures_by_address.get_mut(&client_address)?;
        address_failures.forget_failures_before(now - SIGN_IN_LIMIT_WINDOW);
        let address_locked_until =
            unlock_time(&address_failures.all_failures, FAILED_SIGN_INS_PER_ADDRESS);
        let email_locked_until = address_failures
            .failures_by_email
            .get(&normalized_email(email))
            .and_then(|failures| unlock_time(failures, FAILED_SIGN_INS_PER_EMAIL));
        address_locked_until.max(email_locked_until)
    }

    /// When this address opens again over every email, `None` when it is open now: what sign-up
    /// checks before it reads the body (AC-01.3), since the email is in the body.
    pub fn address_locked_until(
        &self,
        client_address: IpAddr,
        now: OffsetDateTime,
    ) -> Option<OffsetDateTime> {
        let mut failures_by_address = self.lock_failures();
        let address_failures = failures_by_address.get_mut(&client_address)?;
        address_failures.forget_failures_before(now - SIGN_IN_LIMIT_WINDOW);
        unlock_time(&address_failures.all_failures, FAILED_SIGN_INS_PER_ADDRESS)
    }

    /// Counts a failed sign-in for this email from this address.
    pub fn record_failure(&self, client_address: IpAddr, email: &str, now: OffsetDateTime) {
        let window_start = now - SIGN_IN_LIMIT_WINDOW;
        let mut failures_by_address = self.lock_failures();
        failures_by_address.retain(|_, address_failures| {
            address_failures.forget_failures_before(window_start);
            !address_failures.is_empty()
        });
        let address_failures = failures_by_address.entry(client_address).or_default();
        address_failures.all_failures.push(now);
        address_failures
            .failures_by_email
            .entry(normalized_email(email))
            .or_default()
            .push(now);
    }

    /// Forgets the failures for this email from this address after a successful sign-in. The
    /// address's own count stays, so a known password does not reset guesses at other emails.
    pub fn record_success(&self, client_address: IpAddr, email: &str) {
        let mut failures_by_address = self.lock_failures();
        if let Some(address_failures) = failures_by_address.get_mut(&client_address) {
            address_failures
                .failures_by_email
                .remove(&normalized_email(email));
        }
    }

    /// The counts, even after a panic while they were held: a count is a list of times, which a
    /// panic cannot leave half written.
    fn lock_failures(&self) -> std::sync::MutexGuard<'_, HashMap<IpAddr, AddressFailures>> {
        self.failures_by_address
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

/// When a list of failures within the window falls below `limit` again, `None` when it already
/// is: the time the failure that keeps it at the limit leaves the window.
fn unlock_time(failures: &[OffsetDateTime], limit: usize) -> Option<OffsetDateTime> {
    let failure_count = failures.len();
    if failure_count < limit {
        return None;
    }
    Some(failures[failure_count - limit] + SIGN_IN_LIMIT_WINDOW)
}

/// The email as sign-in matches it: trimmed, without case.
fn normalized_email(email: &str) -> String {
    email.trim().to_lowercase()
}
