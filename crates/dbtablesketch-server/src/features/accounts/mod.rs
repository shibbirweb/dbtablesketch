//! The people who use the instance: the users repository, the rules for a user's fields and the
//! signed-in user's own account (AC-01.5 to AC-01.7).

pub mod account_service;
pub mod dto;
mod handlers;
pub mod repository;
pub mod reset_password;
mod routes;

pub use routes::account_routes;

use std::borrow::Cow;

use crate::error::FieldError;

/// The most characters a name may have, after trimming (decision D6 of the server-accounts
/// plan).
pub const NAME_MAX_CHARACTERS: usize = 100;

/// The most characters an email address may have (RFC 5321's path limit).
pub const EMAIL_MAX_CHARACTERS: usize = 254;

/// The name rule: not empty after trimming, at most 100 characters.
pub fn name_field_error(name: &str) -> Option<FieldError> {
    let name = name.trim();
    if name.is_empty() {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_required",
            message: "Enter a name.",
        });
    }
    if name.chars().count() > NAME_MAX_CHARACTERS {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_too_long",
            message: "Use at most 100 characters.",
        });
    }
    None
}

/// The email rule, after trimming: one `@` with text on both sides, no spaces, at most 254
/// characters. Whether the address receives mail is not checked.
pub fn email_field_error(email: &str) -> Option<FieldError> {
    let email = email.trim();
    let is_valid = email.chars().count() <= EMAIL_MAX_CHARACTERS
        && !email.chars().any(char::is_whitespace)
        && match email.split_once('@') {
            Some((local_part, domain)) => {
                !local_part.is_empty() && !domain.is_empty() && !domain.contains('@')
            }
            None => false,
        };
    if is_valid {
        None
    } else {
        Some(FieldError {
            field: Cow::Borrowed("email"),
            code: "email_invalid",
            message: "Enter an email address like name@example.com.",
        })
    }
}
