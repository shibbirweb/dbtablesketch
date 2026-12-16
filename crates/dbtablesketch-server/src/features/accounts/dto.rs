//! The bodies the account endpoints take. They answer with the auth endpoints' `UserBody`.

use serde::Deserialize;

/// `PATCH /api/account`'s body (AC-01.5): a field left out keeps its stored value. Not `Debug`, so
/// the password never reaches a log line.
#[derive(Deserialize)]
pub struct UpdateAccountRequest {
    /// The new name.
    #[serde(default)]
    pub name: Option<String>,
    /// The new email address.
    #[serde(default)]
    pub email: Option<String>,
    /// The current password, needed only for a new email.
    #[serde(default)]
    pub current_password: Option<String>,
}

/// `POST /api/account/password`'s body (AC-01.6). A missing field counts as empty. Not `Debug`,
/// so neither password reaches a log line.
#[derive(Deserialize)]
pub struct ChangePasswordRequest {
    /// The current password.
    #[serde(default)]
    pub current_password: String,
    /// The new password.
    #[serde(default)]
    pub new_password: String,
}

/// `DELETE /api/account`'s body (AC-02.2). A missing field counts as empty. Not `Debug`, so the
/// password never reaches a log line.
#[derive(Deserialize)]
pub struct DeleteAccountRequest {
    /// The current password.
    #[serde(default)]
    pub password: String,
    /// The user's email typed out.
    #[serde(default)]
    pub confirmation: String,
}
