//! Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9): signing in, finding the signed-in user from
//! a cookie's token, renewing and expiring sessions, and signing out.

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};

use super::clock::Clock;
use super::password::PasswordHasher;
use super::repository::{NewSession, SessionRepository};
use super::sign_in_limit::SignInLimiter;
use crate::error::{AppError, FieldError};
use crate::features::accounts::repository::{User, UserRepository};
use crate::state::AppState;

/// How long a session works after its last renewal (SV-04.8); also the cookie's `Max-Age`.
pub const SESSION_LIFETIME: Duration = Duration::days(30);

/// How long after its last renewal a used session is renewed again (SV-04.8), so an active
/// session writes to the database at most once a day.
pub const SESSION_RENEWAL_INTERVAL: Duration = Duration::days(1);

/// How many random bytes a session token holds (SV-04.5).
pub const SESSION_TOKEN_BYTES: usize = 32;

/// A session token as the cookie holds it: 32 random bytes from the operating system as 64
/// lowercase hex characters. Not `Debug`, so it never reaches a log line by accident.
pub struct SessionToken(String);

impl SessionToken {
    /// A new random token.
    fn generate() -> Result<Self, AppError> {
        let mut token = String::with_capacity(SESSION_TOKEN_BYTES * 2);
        for _ in 0..SESSION_TOKEN_BYTES / 8 {
            let random_number = getrandom::u64()
                .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
            token.push_str(&format!("{random_number:016x}"));
        }
        Ok(Self(token))
    }

    /// The token as the cookie holds it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// The SHA-256 of a token as 64 lowercase hex characters: what the `sessions` table stores
/// (SV-04.5).
pub fn session_token_hash(token: &str) -> String {
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// What the person enters on `/login`. Not `Debug`, so the password never reaches a log line.
pub struct SignInInput {
    /// The email address, matched without case after trimming.
    pub email: String,
    /// The password, dropped once verified.
    pub password: String,
    /// Where the request came from, for the rate limit (SV-04.11, SV-04.12).
    pub client_address: IpAddr,
}

/// A session just started: its user and the token for the cookie.
pub struct StartedSession {
    /// The signed-in user.
    pub user: User,
    /// The token the cookie holds.
    pub token: SessionToken,
}

/// The user a cookie's session belongs to.
pub struct AuthenticatedSession {
    /// The signed-in user.
    pub user: User,
    /// Whether this use renewed the session, so the answer sends the cookie again with a fresh
    /// `Max-Age` (SV-04.8).
    pub was_renewed: bool,
}

/// Starts, finds, renews and ends sessions, with the ports it needs.
#[derive(Clone)]
pub struct SessionService {
    sessions: Arc<dyn SessionRepository>,
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
}

impl FromRef<AppState> for SessionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            sessions: state.sessions.clone(),
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
        }
    }
}

impl SessionService {
    /// Checks the email and password and starts a session (SV-04.2). A wrong password and an
    /// unknown email both answer `invalid_credentials`, and an unknown email still verifies once,
    /// against the hasher's dummy hash, so neither answer nor timing tells them apart (SV-04.3).
    /// A locked address or email answers `too_many_sign_ins` before the password is checked, even
    /// a right one; a wrong password counts as a failure, a right one clears that email's count
    /// (SV-04.11).
    pub async fn sign_in(&self, input: SignInInput) -> Result<StartedSession, AppError> {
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
            sign_in_email_field_error(&input.email),
            sign_in_password_field_error(&input.password),
        ]
        .into_iter()
        .flatten()
        .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }

        let SignInInput {
            email,
            password,
            client_address,
        } = input;
        let found_user = self.users.find_by_email(&email).await?;
        let password_hasher = self.password_hasher.clone();
        let signed_in_user = tokio::task::spawn_blocking(move || match found_user {
            Some(found_user) => password_hasher
                .verify(&password, &found_user.password_hash)
                .then_some(found_user.user),
            None => {
                password_hasher.verify(&password, &password_hasher.dummy_hash());
                None
            }
        })
        .await
        .map_err(AppError::internal)?;

        match signed_in_user {
            Some(user) => {
                self.sign_in_limiter.record_success(client_address, &email);
                self.start_session(user).await
            }
            None => {
                self.sign_in_limiter
                    .record_failure(client_address, &email, self.clock.now());
                Err(AppError::InvalidCredentials)
            }
        }
    }

    /// Starts a session for the user: a new random token, stored only as its hash, that works
    /// for [`SESSION_LIFETIME`] (SV-04.5).
    pub async fn start_session(&self, user: User) -> Result<StartedSession, AppError> {
        let token = SessionToken::generate()?;
        let now = self.clock.now();
        self.sessions
            .create_session(NewSession {
                token_hash: session_token_hash(token.as_str()),
                user_id: user.id.clone(),
                created_at: now,
                expires_at: now + SESSION_LIFETIME,
            })
            .await?;
        Ok(StartedSession { user, token })
    }

    /// The session a cookie's token belongs to, `None` when there is none or it has expired. An
    /// expired session's row is deleted; a session used more than [`SESSION_RENEWAL_INTERVAL`]
    /// after its last renewal is renewed (SV-04.8).
    pub async fn authenticate(
        &self,
        token: &str,
    ) -> Result<Option<AuthenticatedSession>, AppError> {
        let token_hash = session_token_hash(token);
        let Some(session) = self.sessions.find_session(&token_hash).await? else {
            return Ok(None);
        };
        let now = self.clock.now();
        if now >= session.expires_at {
            self.sessions.delete_session(&token_hash).await?;
            return Ok(None);
        }
        let is_due_for_renewal = now - session.last_used_at > SESSION_RENEWAL_INTERVAL;
        if is_due_for_renewal {
            self.sessions
                .renew_session(&token_hash, now, now + SESSION_LIFETIME)
                .await?;
        }
        Ok(Some(AuthenticatedSession {
            user: session.user,
            was_renewed: is_due_for_renewal,
        }))
    }

    /// Ends the session this token belongs to, if there is one (SV-04.9).
    pub async fn sign_out(&self, token: &str) -> Result<(), AppError> {
        self.sessions
            .delete_session(&session_token_hash(token))
            .await
    }

    /// Ends every session of the user, in every browser (SV-04.9).
    pub async fn sign_out_everywhere(&self, user_id: &str) -> Result<(), AppError> {
        self.sessions.delete_user_sessions(user_id).await
    }
}

/// Whole seconds from `now` to `later`, rounded up and at least 1, for `Retry-After`.
pub(crate) fn seconds_until(now: OffsetDateTime, later: OffsetDateTime) -> u64 {
    let wait = later - now;
    let whole_seconds = wait.whole_seconds() + i64::from(wait.subsec_nanoseconds() > 0);
    u64::try_from(whole_seconds).unwrap_or(0).max(1)
}

/// Sign-in only asks for an email address; whether it is a known one is the password check's
/// answer, so its shape is not checked here.
fn sign_in_email_field_error(email: &str) -> Option<FieldError> {
    email.trim().is_empty().then_some(FieldError {
        field: Cow::Borrowed("email"),
        code: "email_required",
        message: "Enter your email address.",
    })
}

/// Sign-in only asks for a password; the length rule (SV-04.10) applies where passwords are set.
fn sign_in_password_field_error(password: &str) -> Option<FieldError> {
    password.is_empty().then_some(FieldError {
        field: Cow::Borrowed("password"),
        code: "password_required",
        message: "Enter your password.",
    })
}
