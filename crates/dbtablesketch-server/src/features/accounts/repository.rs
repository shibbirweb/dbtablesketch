//! The port the users are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;

/// The role of the person who sets the instance up (SV-03.3).
pub const ADMIN_ROLE: &str = "admin";

/// The role of everyone who signs up (AC-01.2).
pub const MEMBER_ROLE: &str = "member";

/// A user to store: every value already checked, the password already hashed.
pub struct NewUser {
    /// A UUID v7.
    pub id: String,
    /// The name, trimmed.
    pub name: String,
    /// The email address, trimmed.
    pub email: String,
    /// The password's PHC string.
    pub password_hash: String,
    /// `admin` or `member`.
    pub role: String,
    /// When the user was created; also the first `updated_at`.
    pub created_at: OffsetDateTime,
}

/// A stored user, as the API may show it: never the password hash.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct User {
    /// A UUID v7.
    pub id: String,
    /// The name.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
}

/// A stored user with the hash sign-in checks the password against. Not `Debug`, so the hash
/// never reaches a log line by accident.
pub struct UserWithPasswordHash {
    /// The user.
    pub user: User,
    /// The password's PHC string.
    pub password_hash: String,
}

/// Where users are stored.
#[async_trait]
pub trait UserRepository: Send + Sync {
    /// Stores the first user of the instance in one step: `None` when a user already exists, so
    /// two setups at the same time store one user (SV-03.5).
    async fn create_first_user(&self, new_user: NewUser) -> Result<Option<User>, AppError>;

    /// Stores a member in one step: `None` when a user with this email already exists, compared
    /// without case, so two sign-ups with one email at the same time store one user (AC-01.3).
    async fn create_member(&self, new_user: NewUser) -> Result<Option<User>, AppError>;

    /// The user with this email address, compared without case after trimming.
    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError>;

    /// Stores a new password hash for the user and moves its `updated_at` on; `false` when no
    /// user has this id.
    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        updated_at: OffsetDateTime,
    ) -> Result<bool, AppError>;
}
