//! The ports first-run setup and sessions read and write.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::accounts::repository::User;

/// Whether the instance has been set up: until the first user exists, page paths lead to
/// `/setup` (SV-01.8, SV-03.1).
#[async_trait]
pub trait SetupState: Send + Sync {
    /// Whether at least one user exists.
    async fn has_any_user(&self) -> Result<bool, AppError>;
}

/// A session to store. Only the token's hash, never the token (SV-04.5).
pub struct NewSession {
    /// The SHA-256 of the cookie's token, as lowercase hex.
    pub token_hash: String,
    /// The signed-in user's id.
    pub user_id: String,
    /// When the session started; also its first `last_used_at`.
    pub created_at: OffsetDateTime,
    /// When the session stops working unless it is renewed.
    pub expires_at: OffsetDateTime,
}

/// A stored session with its user.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredSession {
    /// The signed-in user.
    pub user: User,
    /// When the session was last renewed (SV-04.8).
    pub last_used_at: OffsetDateTime,
    /// When the session stops working unless it is renewed.
    pub expires_at: OffsetDateTime,
}

/// Where sessions are stored, each found by its token's hash.
#[async_trait]
pub trait SessionRepository: Send + Sync {
    /// Stores a new session.
    async fn create_session(&self, new_session: NewSession) -> Result<(), AppError>;

    /// The session with this token hash and its user, expired or not.
    async fn find_session(&self, token_hash: &str) -> Result<Option<StoredSession>, AppError>;

    /// Moves the session's last use and expiry on (SV-04.8).
    async fn renew_session(
        &self,
        token_hash: &str,
        last_used_at: OffsetDateTime,
        expires_at: OffsetDateTime,
    ) -> Result<(), AppError>;

    /// Deletes one session; a session that is already gone is no error.
    async fn delete_session(&self, token_hash: &str) -> Result<(), AppError>;

    /// Deletes every session of the user (SV-04.9).
    async fn delete_user_sessions(&self, user_id: &str) -> Result<(), AppError>;

    /// Deletes every session of the user but the one with this token hash, after a password
    /// change (AC-01.6).
    async fn delete_other_user_sessions(
        &self,
        user_id: &str,
        kept_token_hash: &str,
    ) -> Result<(), AppError>;
}
