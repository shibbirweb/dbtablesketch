//! The bodies the auth endpoints take and answer.

use serde::{Deserialize, Serialize};

use crate::features::accounts::repository::User;

/// `POST /api/setup`'s body. A missing field counts as empty, so it gets its field error. Not
/// `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SetupRequest {
    /// The admin's name.
    #[serde(default)]
    pub name: String,
    /// The admin's email address.
    #[serde(default)]
    pub email: String,
    /// The admin's password.
    #[serde(default)]
    pub password: String,
}

/// A user as the API shows it: never the password or its hash.
#[derive(Debug, Serialize)]
pub struct UserResponse {
    /// A UUID v7.
    pub id: String,
    /// The name.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
}

impl From<User> for UserResponse {
    fn from(user: User) -> Self {
        Self {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
        }
    }
}

/// `POST /api/setup`'s 201 answer.
#[derive(Debug, Serialize)]
pub struct SetupResponse {
    /// The admin just created.
    pub user: UserResponse,
}
