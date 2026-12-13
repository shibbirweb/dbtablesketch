//! First-run setup (SV-03.3, SV-03.5): checks the fields, hashes the password and stores the
//! instance admin as the first user.

use std::sync::Arc;

use axum::extract::FromRef;
use uuid::{NoContext, Timestamp, Uuid};

use super::clock::Clock;
use super::password::{PasswordHasher, password_field_error};
use crate::error::AppError;
use crate::features::accounts::repository::{ADMIN_ROLE, NewUser, User, UserRepository};
use crate::features::accounts::{email_field_error, name_field_error};
use crate::state::AppState;

/// What the person enters on `/setup`. Not `Debug`, so the password never reaches a log line.
pub struct SetupInput {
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
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for SetupService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl SetupService {
    /// Stores the first user as `admin`. Every field that breaks its rule is reported at once
    /// (`invalid_fields`) and nothing is stored; when a user already exists, `already_set_up`.
    pub async fn create_instance_admin(&self, input: SetupInput) -> Result<User, AppError> {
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

    /// Hashes off the async threads, since argon2 takes tens of milliseconds.
    async fn hash_password(&self, password: String) -> Result<String, AppError> {
        let password_hasher = self.password_hasher.clone();
        tokio::task::spawn_blocking(move || password_hasher.hash(&password))
            .await
            .map_err(AppError::internal)?
    }
}

/// A UUID v7 whose time part is the clock's time, so ids sort by creation.
fn user_id_at(created_at: time::OffsetDateTime) -> String {
    let seconds = u64::try_from(created_at.unix_timestamp()).unwrap_or(0);
    let timestamp = Timestamp::from_unix(NoContext, seconds, created_at.nanosecond());
    Uuid::new_v7(timestamp).to_string()
}
