//! Sign-up (SV-05.6, AC-01.2, AC-01.3): while the instance admin has it on, a person creates their
//! own account as a `member`, one account per email.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::clock::Clock;
use super::password::{PasswordHasher, password_field_error};
use super::session_service::seconds_until;
use super::setup_service::user_id_at;
use super::sign_in_limit::SignInLimiter;
use crate::error::AppError;
use crate::features::accounts::repository::{MEMBER_ROLE, NewUser, User, UserRepository};
use crate::features::accounts::{email_field_error, name_field_error};
use crate::features::instance::service::InstanceSettingsService;
use crate::state::AppState;

/// What the person enters on `/sign-up`. Not `Debug`, so the password never reaches a log line.
pub struct SignUpInput {
    /// The name.
    pub name: String,
    /// The email address, stored trimmed.
    pub email: String,
    /// The password, dropped once hashed.
    pub password: String,
    /// Where the request came from, for the sign-in limit (SV-04.11, AC-01.3).
    pub client_address: IpAddr,
}

/// Creates members, with the ports it needs.
#[derive(Clone)]
pub struct SignUpService {
    instance_settings_service: InstanceSettingsService,
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
}

impl FromRef<AppState> for SignUpService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings_service: InstanceSettingsService::from_ref(state),
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
        }
    }
}

impl SignUpService {
    /// What sign-up checks before it reads the body: `sign_up_closed` while the instance admin
    /// has sign-up off (SV-05.6), then `too_many_sign_ins` while the client address is locked by
    /// the sign-in limit (SV-04.11).
    pub async fn ensure_sign_up_allowed(&self, client_address: IpAddr) -> Result<(), AppError> {
        if !self.instance_settings_service.read().await?.sign_up_open {
            return Err(AppError::SignUpClosed);
        }
        let now = self.clock.now();
        if let Some(locked_until) = self
            .sign_in_limiter
            .address_locked_until(client_address, now)
        {
            return Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            });
        }
        Ok(())
    }

    /// Stores a new member. In order: [`Self::ensure_sign_up_allowed`], the email's own lock,
    /// then every field that breaks its rule at once (`invalid_fields`, AC-01.2), then
    /// `email_taken` when an account has this email without regard to case (AC-01.3), which
    /// counts as a failed sign-in from the address, so sign-up cannot test many emails. Nothing is
    /// stored on any of them.
    pub async fn sign_up(&self, input: SignUpInput) -> Result<User, AppError> {
        self.ensure_sign_up_allowed(input.client_address).await?;
        let now = self.clock.now();
        if let Some(locked_until) =
            self.sign_in_limiter
                .locked_until(input.client_address, &input.email, now)
        {
            return Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            });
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

        let SignUpInput {
            name,
            email,
            password,
            client_address,
        } = input;
        let password_hasher = self.password_hasher.clone();
        let password_hash = tokio::task::spawn_blocking(move || password_hasher.hash(&password))
            .await
            .map_err(AppError::internal)??;
        let created_at = self.clock.now();
        let new_user = NewUser {
            id: user_id_at(created_at),
            name: name.trim().to_owned(),
            email: email.trim().to_owned(),
            password_hash,
            role: MEMBER_ROLE.to_owned(),
            created_at,
        };
        match self.users.create_member(new_user).await? {
            Some(user) => Ok(user),
            None => {
                self.sign_in_limiter
                    .record_failure(client_address, &email, self.clock.now());
                Err(AppError::EmailTaken)
            }
        }
    }
}
