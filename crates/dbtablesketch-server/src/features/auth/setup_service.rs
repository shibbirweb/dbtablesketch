//! First-run setup (SV-03.3 to SV-03.6): checks the setup token and the fields, hashes the
//! password and stores the instance admin as the first user.

use std::sync::Arc;

use axum::extract::FromRef;
use sha2::{Digest, Sha256};
use uuid::{NoContext, Timestamp, Uuid};

use super::clock::Clock;
use super::password::{PasswordHasher, password_field_error};
use super::repository::SetupState;
use crate::error::AppError;
use crate::features::accounts::repository::{ADMIN_ROLE, NewUser, User, UserRepository};
use crate::features::accounts::{email_field_error, name_field_error};
use crate::state::AppState;

/// The server's setup token (`DBTABLESKETCH_SETUP_TOKEN`, SV-03.6), kept only as its SHA-256, so
/// a check compares two digests of the same length in constant time. Not `Debug`.
#[derive(Clone)]
pub struct SetupToken {
    digest: [u8; 32],
}

impl SetupToken {
    /// The token as the setting holds it.
    pub fn new(token: &str) -> Self {
        Self {
            digest: Sha256::digest(token.as_bytes()).into(),
        }
    }

    /// Whether the given token is this one. Every byte of the two digests is compared, with no
    /// early exit, so the time taken does not tell how much of a guess was right.
    pub fn matches(&self, token: &str) -> bool {
        let given_digest: [u8; 32] = Sha256::digest(token.as_bytes()).into();
        let differing_bits = self.digest.iter().zip(given_digest.iter()).fold(
            0_u8,
            |differing_bits, (expected_byte, given_byte)| {
                differing_bits | (expected_byte ^ given_byte)
            },
        );
        std::hint::black_box(differing_bits) == 0
    }
}

/// What `GET /api/setup` tells the setup page before the first user exists.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SetupStatus {
    /// Whether the server has a setup token, so the page asks for it (SV-03.6).
    pub is_token_required: bool,
}

/// What the person enters on `/setup`. Not `Debug`, so the password never reaches a log line.
pub struct SetupInput {
    /// The setup token, when the page asked for one (SV-03.6).
    pub setup_token: Option<String>,
    /// The admin's name.
    pub name: String,
    /// The admin's email address.
    pub email: String,
    /// The admin's password, dropped once hashed.
    pub password: String,
}

/// Creates the instance admin, with the ports it needs.
#[derive(Clone)]
pub struct SetupService {
    setup: Arc<dyn SetupState>,
    setup_token: Option<SetupToken>,
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for SetupService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            setup: state.setup.clone(),
            setup_token: state.setup_token.clone(),
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl SetupService {
    /// Whether setup asks for the token, while no user exists; `already_set_up` after.
    pub async fn status(&self) -> Result<SetupStatus, AppError> {
        self.ensure_not_set_up().await?;
        Ok(SetupStatus {
            is_token_required: self.setup_token.is_some(),
        })
    }

    /// Stores the first user as `admin`. In order: `already_set_up` once a user exists (SV-03.4),
    /// `setup_token_invalid` when the server has a setup token and the input's is missing or
    /// different (SV-03.6), then every field that breaks its rule at once (`invalid_fields`).
    /// Nothing is stored on any of them.
    pub async fn create_instance_admin(&self, input: SetupInput) -> Result<User, AppError> {
        self.ensure_not_set_up().await?;
        if let Some(setup_token) = &self.setup_token {
            let given_token = input.setup_token.as_deref().unwrap_or_default();
            if !setup_token.matches(given_token) {
                return Err(AppError::SetupTokenInvalid);
            }
        }

        let field_errors: Vec<_> = [
            name_field_error(&input.name),
            email_field_error(&input.email),
            password_field_error(&input.password),
        ]
        .into_iter()
        .flatten()
        .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }

        let password_hash = self.hash_password(input.password).await?;
        let created_at = self.clock.now();
        let new_user = NewUser {
            id: user_id_at(created_at),
            name: input.name.trim().to_owned(),
            email: input.email.trim().to_owned(),
            password_hash,
            role: ADMIN_ROLE.to_owned(),
            created_at,
        };
        self.users
            .create_first_user(new_user)
            .await?
            .ok_or(AppError::AlreadySetUp)
    }

    /// `already_set_up` once a user exists. Storing the first user checks again in the same
    /// statement, so two setups at once still store one.
    async fn ensure_not_set_up(&self) -> Result<(), AppError> {
        if self.setup.has_any_user().await? {
            return Err(AppError::AlreadySetUp);
        }
        Ok(())
    }

    /// Hashes off the async threads, since argon2 takes tens of milliseconds.
    async fn hash_password(&self, password: String) -> Result<String, AppError> {
        let password_hasher = self.password_hasher.clone();
        tokio::task::spawn_blocking(move || password_hasher.hash(&password))
            .await
            .map_err(AppError::internal)?
    }
}

/// A UUID v7 whose time part is the clock's time, so ids sort by creation.
pub(crate) fn user_id_at(created_at: time::OffsetDateTime) -> String {
    let seconds = u64::try_from(created_at.unix_timestamp()).unwrap_or(0);
    let timestamp = Timestamp::from_unix(NoContext, seconds, created_at.nanosecond());
    Uuid::new_v7(timestamp).to_string()
}
