//! The operator's password reset (SV-04.15): `dbtablesketch reset-password` finds the user by
//! email, applies the password rule (SV-04.10), stores the new hash and signs the user out
//! everywhere. The terminal side (prompts, standard input) is in `main.rs`; this holds the rules.

use std::fmt;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{User, UserRepository};
use crate::error::{AppError, FieldError};
use crate::features::auth::clock::Clock;
use crate::features::auth::password::{PasswordHasher, password_field_error};
use crate::features::auth::repository::SessionRepository;
use crate::state::AppState;

/// Why a password could not be reset. Its `Display` is the message the command prints.
#[derive(Debug)]
pub enum PasswordResetError {
    /// No user has the email address (trimmed, as it was given).
    UnknownEmail(String),
    /// The new password breaks SV-04.10.
    InvalidPassword(FieldError),
    /// The database or the hasher failed.
    Failed(AppError),
}

impl fmt::Display for PasswordResetError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnknownEmail(email) => write!(formatter, "No user has the email {email}."),
            Self::InvalidPassword(field_error) => formatter.write_str(field_error.message),
            Self::Failed(error) => write!(formatter, "the password could not be reset: {error}"),
        }
    }
}

impl std::error::Error for PasswordResetError {}

impl From<AppError> for PasswordResetError {
    fn from(error: AppError) -> Self {
        Self::Failed(error)
    }
}

/// Resets a user's password, with the ports it needs.
#[derive(Clone)]
pub struct PasswordResetService {
    users: Arc<dyn UserRepository>,
    sessions: Arc<dyn SessionRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for PasswordResetService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            users: state.users.clone(),
            sessions: state.sessions.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl PasswordResetService {
    /// The user with this email, compared as sign-in compares it (trimmed, without case), so the
    /// command can stop before it asks for a password.
    pub async fn user_with_email(&self, email: &str) -> Result<User, PasswordResetError> {
        let found = self.users.find_by_email(email).await?;
        found
            .map(|user_with_hash| user_with_hash.user)
            .ok_or_else(|| PasswordResetError::UnknownEmail(email.trim().to_owned()))
    }

    /// Applies SV-04.10, stores the new password's hash and deletes every session of the user.
    /// Nothing changes when the password breaks the rule. The password is dropped once hashed.
    pub async fn reset_password(
        &self,
        user: &User,
        new_password: String,
    ) -> Result<(), PasswordResetError> {
        if let Some(field_error) = password_field_error(&new_password) {
            return Err(PasswordResetError::InvalidPassword(field_error));
        }
        let password_hasher = self.password_hasher.clone();
        let password_hash =
            tokio::task::spawn_blocking(move || password_hasher.hash(&new_password))
                .await
                .map_err(AppError::internal)??;
        let is_stored = self
            .users
            .set_password_hash(&user.id, &password_hash, self.clock.now())
            .await?;
        if !is_stored {
            return Err(PasswordResetError::UnknownEmail(user.email.clone()));
        }
        self.sessions.delete_user_sessions(&user.id).await?;
        Ok(())
    }
}
