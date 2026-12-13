//! The password hasher (SV-04.6): argon2id at the `argon2` crate's defaults (`m=19456, t=2,
//! p=1`), with a random salt from the operating system, stored as a PHC string.

use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher as _, PasswordVerifier as _};

use crate::error::AppError;
use crate::features::auth::password::PasswordHasher;

/// argon2id with the crate's default parameters, which meet OWASP's minimum.
#[derive(Default)]
pub struct Argon2PasswordHasher {
    argon2: Argon2<'static>,
}

impl PasswordHasher for Argon2PasswordHasher {
    fn hash(&self, password: &str) -> Result<String, AppError> {
        self.argon2
            .hash_password(password.as_bytes())
            .map(|password_hash| password_hash.to_string())
            .map_err(|_| AppError::internal("the password could not be hashed"))
    }

    fn verify(&self, password: &str, stored: &str) -> bool {
        match PasswordHash::new(stored) {
            Ok(stored_hash) => self
                .argon2
                .verify_password(password.as_bytes(), &stored_hash)
                .is_ok(),
            Err(_) => false,
        }
    }
}
