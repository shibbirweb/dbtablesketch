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
    /// The server's setup token, when it has one (SV-03.6).
    #[serde(default)]
    pub setup_token: Option<String>,
}

/// `GET /api/setup`'s answer before the first user exists: whether the setup page asks for the
/// setup token (SV-03.6). Never the token.
#[derive(Debug, Serialize)]
pub struct SetupStatusBody {
    /// Whether the server has a setup token.
    pub token_required: bool,
}

/// `POST /api/auth/sign-in`'s body. A missing field counts as empty, so it gets its field
/// error. Not `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SignInRequest {
    /// The email address.
    #[serde(default)]
    pub email: String,
    /// The password.
    #[serde(default)]
    pub password: String,
}

/// `POST /api/auth/sign-up`'s body (AC-01.2). A missing field counts as empty, so it gets its
/// field error. Not `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SignUpRequest {
    /// The name.
    #[serde(default)]
    pub name: String,
    /// The email address.
    #[serde(default)]
    pub email: String,
    /// The password.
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

/// The answer of every endpoint that names a user: setup's 201 (the admin just created),
/// sign-up's 201 (the member just created), sign-in's 200 and the session endpoint's 200 (the signed-in user).
#[derive(Debug, Serialize)]
pub struct UserBody {
    /// The user.
    pub user: UserResponse,
}

impl From<User> for UserBody {
    fn from(user: User) -> Self {
        Self { user: user.into() }
    }
}
