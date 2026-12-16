//! The password rule (SV-04.10) and the port that hashes and verifies passwords (SV-04.6).

use std::borrow::Cow;

use crate::error::{AppError, FieldError};

/// The fewest characters a password may have (SV-04.10).
pub const PASSWORD_MIN_CHARACTERS: usize = 12;

/// The most characters a password may have (SV-04.10).
pub const PASSWORD_MAX_CHARACTERS: usize = 128;

/// The field error code for a password outside 12 to 128 characters (SV-04.10).
pub const PASSWORD_LENGTH_CODE: &str = "password_length";

/// Hashes passwords for storage and checks a password against a stored hash. Hashing is slow on
/// purpose (tens of milliseconds), so callers run it with `tokio::task::spawn_blocking`.
pub trait PasswordHasher: Send + Sync {
    /// The password's hash as a PHC string, with a fresh random salt.
    fn hash(&self, password: &str) -> Result<String, AppError>;

    /// Whether the password matches the stored hash; a stored value that is not a valid hash is
    /// no match.
    fn verify(&self, password: &str, stored: &str) -> bool;

    /// A hash of a random password nobody knows, made once. Sign-in verifies against it when the
    /// email is unknown, so an unknown email takes as long as a wrong password (SV-04.3).
    fn dummy_hash(&self) -> String;
}

/// The password rule every place that sets a password applies (SV-04.10): 12 to 128 characters,
/// counted as Unicode characters, and nothing else.
pub fn password_field_error(password: &str) -> Option<FieldError> {
    let character_count = password.chars().count();
    if (PASSWORD_MIN_CHARACTERS..=PASSWORD_MAX_CHARACTERS).contains(&character_count) {
        None
    } else {
        Some(FieldError {
            field: Cow::Borrowed("password"),
            code: PASSWORD_LENGTH_CODE,
            message: "Use 12 to 128 characters.",
        })
    }
}
