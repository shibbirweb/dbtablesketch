//! The signed-in user's own account (AC-01.5 to AC-01.7, AC-02): changing the name and email,
//! changing the password and deleting the account. A wrong current password counts as a failed
//! sign-in (SV-04.11).

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{ADMIN_ROLE, ProfileUpdate, User, UserRepository};
use super::{email_field_error, name_field_error};
use crate::error::{AppError, FieldError};
use crate::features::auth::clock::Clock;
use crate::features::auth::password::{PasswordHasher, password_field_error};
use crate::features::auth::repository::SessionRepository;
use crate::features::auth::session_service::seconds_until;
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::state::AppState;

/// What the account page sends to change the name or email. A field left out keeps its stored
/// value. Not `Debug`, so the password never reaches a log line.
pub struct ProfileChange {
    /// The new name.
    pub name: Option<String>,
    /// The new email address.
    pub email: Option<String>,
    /// The current password, needed only for a new email.
    pub current_password: Option<String>,
    /// Where the request came from, for the sign-in limit (AC-01.7).
    pub client_address: IpAddr,
}

/// What the account page sends to change the password. Not `Debug`, so neither password reaches
/// a log line.
pub struct PasswordChange {
    /// The current password.
    pub current_password: String,
    /// The new password, dropped once hashed.
    pub new_password: String,
    /// Where the request came from, for the sign-in limit (AC-01.7).
    pub client_address: IpAddr,
}

/// What the account page sends to delete the account. Not `Debug`, so the password never
/// reaches a log line.
pub struct AccountDeletion {
    /// The current password.
    pub password: String,
    /// The user's email typed out.
    pub confirmation: String,
    /// Where the request came from, for the sign-in limit (AC-01.7).
    pub client_address: IpAddr,
}

/// Changes the signed-in user's own account, with the ports it needs.
#[derive(Clone)]
pub struct AccountService {
    users: Arc<dyn UserRepository>,
    sessions: Arc<dyn SessionRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
}

impl FromRef<AppState> for AccountService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            users: state.users.clone(),
            sessions: state.sessions.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
        }
    }
}

impl AccountService {
    /// Stores a new name or email (AC-01.5). In order: every given field that breaks its rule at
    /// once (`invalid_fields`); for an email other than the stored one, compared without case,
    /// the sign-in limit's locks on the stored and the new email (`too_many_sign_ins`) and the
    /// current password (`wrong_password`, counted as a failed sign-in, AC-01.7); then
    /// `email_taken` when another account has the email, which counts as a failed sign-in for
    /// that email as sign-up's clash does, so the page cannot test many emails. Nothing is stored
    /// on any of them. The name alone needs no password.
    pub async fn update_profile(
        &self,
        user: &User,
        change: ProfileChange,
    ) -> Result<User, AppError> {
        let field_errors: Vec<_> = [
            change.name.as_deref().and_then(name_field_error),
            change.email.as_deref().and_then(email_field_error),
        ]
        .into_iter()
        .flatten()
        .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }

        let ProfileChange {
            name,
            email,
            current_password,
            client_address,
        } = change;
        let name = name.map_or_else(|| user.name.clone(), |name| name.trim().to_owned());
        let email = email.map_or_else(|| user.email.clone(), |email| email.trim().to_owned());
        let is_new_email = !email.eq_ignore_ascii_case(&user.email);
        if is_new_email {
            self.ensure_not_locked(client_address, &email)?;
            self.check_current_password(user, current_password, client_address)
                .await?;
        }

        match self
            .users
            .update_profile(&user.id, &name, &email, self.clock.now())
            .await?
        {
            ProfileUpdate::Updated(updated_user) => Ok(updated_user),
            ProfileUpdate::EmailTaken => {
                self.sign_in_limiter
                    .record_failure(client_address, &email, self.clock.now());
                Err(AppError::EmailTaken)
            }
            ProfileUpdate::NotFound => Err(AppError::Unauthenticated),
        }
    }

    /// Stores a new password (AC-01.6): the current password checked as for a new email
    /// (`too_many_sign_ins`, then `wrong_password`, counted), then the new one by SV-04.10's rule
    /// under `new_password` (`invalid_fields`). Every other session of the user is deleted; the
    /// session with `kept_session_token_hash`, the one that made the change, keeps working.
    pub async fn change_password(
        &self,
        user: &User,
        kept_session_token_hash: &str,
        change: PasswordChange,
    ) -> Result<(), AppError> {
        let PasswordChange {
            current_password,
            new_password,
            client_address,
        } = change;
        self.check_current_password(user, Some(current_password), client_address)
            .await?;
        if let Some(field_error) = password_field_error(&new_password) {
            return Err(AppError::InvalidFields(vec![FieldError {
                field: Cow::Borrowed("new_password"),
                ..field_error
            }]));
        }

        let password_hasher = self.password_hasher.clone();
        let password_hash =
            tokio::task::spawn_blocking(move || password_hasher.hash(&new_password))
                .await
                .map_err(AppError::internal)??;
        let was_stored = self
            .users
            .set_password_hash(&user.id, &password_hash, self.clock.now())
            .await?;
        if !was_stored {
            return Err(AppError::Unauthenticated);
        }
        self.sessions
            .delete_other_user_sessions(&user.id, kept_session_token_hash)
            .await
    }

    /// Deletes the signed-in user's account (AC-02.2, AC-02.5, D4): the admin is refused first
    /// (`last_admin`), then a confirmation other than the user's email, compared after trimming
    /// and without case (`confirmation_mismatch`), then the password as `change_password` checks
    /// it (`too_many_sign_ins`, then `wrong_password`, counted, AC-01.7); then the user, their
    /// diagrams and their sessions go in one transaction.
    pub async fn delete_account(
        &self,
        user: &User,
        deletion: AccountDeletion,
    ) -> Result<(), AppError> {
        let AccountDeletion {
            password,
            confirmation,
            client_address,
        } = deletion;
        if user.role == ADMIN_ROLE {
            return Err(AppError::LastAdmin);
        }
        if !confirmation.trim().eq_ignore_ascii_case(user.email.trim()) {
            return Err(AppError::ConfirmationMismatch);
        }
        self.check_current_password(user, Some(password), client_address)
            .await?;
        if !self.users.delete_account(&user.id).await? {
            return Err(AppError::Unauthenticated);
        }
        Ok(())
    }

    /// Checks the user's current password as sign-in does (SV-04.11, AC-01.7): a locked address
    /// or stored email answers `too_many_sign_ins` before the password is checked; a missing
    /// password answers `wrong_password` and is not counted; a wrong one answers
    /// `wrong_password` and counts as a failed sign-in; a right one clears that email's count.
    async fn check_current_password(
        &self,
        user: &User,
        current_password: Option<String>,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        self.ensure_not_locked(client_address, &user.email)?;
        let Some(current_password) = current_password.filter(|password| !password.is_empty())
        else {
            return Err(AppError::WrongPassword);
        };
        let stored_user = self
            .users
            .find_with_password_hash(&user.id)
            .await?
            .ok_or(AppError::Unauthenticated)?;
        let password_hasher = self.password_hasher.clone();
        let is_right_password = tokio::task::spawn_blocking(move || {
            password_hasher.verify(&current_password, &stored_user.password_hash)
        })
        .await
        .map_err(AppError::internal)?;
        if is_right_password {
            self.sign_in_limiter
                .record_success(client_address, &user.email);
            Ok(())
        } else {
            self.sign_in_limiter
                .record_failure(client_address, &user.email, self.clock.now());
            Err(AppError::WrongPassword)
        }
    }

    /// `too_many_sign_ins` while the sign-in limit locks this address or this email from it.
    fn ensure_not_locked(&self, client_address: IpAddr, email: &str) -> Result<(), AppError> {
        let now = self.clock.now();
        match self
            .sign_in_limiter
            .locked_until(client_address, email, now)
        {
            Some(locked_until) => Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            }),
            None => Ok(()),
        }
    }
}
