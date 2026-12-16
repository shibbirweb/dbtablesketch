//! The session cookie (SV-04.4): its name and attributes, setting and clearing it, and reading
//! its token from a request.

use axum::extract::FromRef;
use axum::http::header::{COOKIE, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::session_service::SESSION_LIFETIME;
use crate::state::AppState;

/// The session cookie's name.
pub const SESSION_COOKIE_NAME: &str = "dbtablesketch_session";

/// The cookie's `Max-Age`: the session's lifetime, 30 days (2,592,000 seconds).
pub const SESSION_COOKIE_MAX_AGE_SECONDS: i64 = SESSION_LIFETIME.whole_seconds();

/// Builds the `Set-Cookie` values for the session cookie. `Secure` only when the public URL is
/// `https://`, so a local instance over plain HTTP still signs in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SessionCookies {
    is_secure: bool,
}

impl FromRef<AppState> for SessionCookies {
    fn from_ref(state: &AppState) -> Self {
        Self::new(state.has_secure_cookies())
    }
}

impl SessionCookies {
    /// Cookies with `Secure` or without.
    pub fn new(is_secure: bool) -> Self {
        Self { is_secure }
    }

    /// The cookie that holds the token for [`SESSION_COOKIE_MAX_AGE_SECONDS`].
    pub fn set(&self, token: &str) -> HeaderValue {
        self.header_value(token, SESSION_COOKIE_MAX_AGE_SECONDS)
    }

    /// The cookie with no value and `Max-Age=0`, which makes the browser drop it (SV-04.9).
    pub fn clear(&self) -> HeaderValue {
        self.header_value("", 0)
    }

    fn header_value(&self, value: &str, max_age_seconds: i64) -> HeaderValue {
        let secure = if self.is_secure { "; Secure" } else { "" };
        let cookie = format!(
            "{SESSION_COOKIE_NAME}={value}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age_seconds}{secure}"
        );
        // The token is hex and the attributes are fixed text, so the value is always valid.
        HeaderValue::from_str(&cookie).unwrap_or_else(|_| HeaderValue::from_static(""))
    }
}

/// 204 with the cookie cleared: sign-out, sign-out everywhere and a deleted account.
pub fn cleared_cookie_answer(session_cookies: SessionCookies) -> Response {
    (
        StatusCode::NO_CONTENT,
        [(SET_COOKIE, session_cookies.clear())],
    )
        .into_response()
}

/// The session cookie's token from the request's `Cookie` headers, `None` when there is none or
/// it is empty.
pub fn session_token_from_headers(headers: &HeaderMap) -> Option<String> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|header| header.to_str().ok())
        .flat_map(|header| header.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, value)| *name == SESSION_COOKIE_NAME && !value.is_empty())
        .map(|(_, value)| value.to_owned())
}
