//! The signed-in user of a request (SV-04.2, SV-04.14): an extractor that answers 401
//! `unauthenticated` without a working session, and the layer that sends a renewed session's
//! cookie again (SV-04.8).

use std::sync::{Arc, Mutex};

use axum::extract::{FromRef, FromRequestParts, Request};
use axum::http::HeaderValue;
use axum::http::header::SET_COOKIE;
use axum::http::request::Parts;
use axum::middleware::Next;
use axum::response::Response;

use super::cookie::{SESSION_COOKIE_NAME, SessionCookies, session_token_from_headers};
use super::session_service::{SessionService, session_token_hash};
use crate::error::AppError;
use crate::features::accounts::repository::User;

/// The user whose session cookie came with the request. A handler that takes it answers 401
/// `unauthenticated` when the cookie is missing, unknown or expired.
#[derive(Clone, PartialEq, Eq)]
pub struct CurrentUser {
    /// The signed-in user.
    pub user: User,
    /// The hash of this request's session token, so a password change keeps this session and
    /// ends the others (AC-01.6).
    pub session_token_hash: String,
}

/// Shows the user only: the session's token hash stays out of every log line.
impl std::fmt::Debug for CurrentUser {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("CurrentUser")
            .field("user", &self.user)
            .finish_non_exhaustive()
    }
}

impl<State> FromRequestParts<State> for CurrentUser
where
    SessionService: FromRef<State>,
    SessionCookies: FromRef<State>,
    State: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &State) -> Result<Self, AppError> {
        let token = session_token_from_headers(&parts.headers).ok_or(AppError::Unauthenticated)?;
        let session = SessionService::from_ref(state)
            .authenticate(&token)
            .await?
            .ok_or(AppError::Unauthenticated)?;
        if session.was_renewed
            && let Some(renewed_cookie) = parts.extensions.get::<RenewedSessionCookie>()
        {
            renewed_cookie.store(SessionCookies::from_ref(state).set(&token));
        }
        Ok(Self {
            user: session.user,
            session_token_hash: session_token_hash(&token),
        })
    }
}

/// Where [`CurrentUser`] leaves a renewed session's cookie for
/// [`send_renewed_session_cookie`] to add to the answer.
#[derive(Clone, Default)]
pub struct RenewedSessionCookie(Arc<Mutex<Option<HeaderValue>>>);

impl RenewedSessionCookie {
    fn store(&self, cookie: HeaderValue) {
        if let Ok(mut slot) = self.0.lock() {
            *slot = Some(cookie);
        }
    }

    fn take(&self) -> Option<HeaderValue> {
        self.0.lock().ok().and_then(|mut slot| slot.take())
    }
}

/// A layer for every path: when the request's session was renewed (SV-04.8), the answer sends
/// the cookie again with a fresh `Max-Age`, unless the handler set or cleared the cookie itself
/// (signing out wins).
pub async fn send_renewed_session_cookie(mut request: Request, next: Next) -> Response {
    let renewed_cookie = RenewedSessionCookie::default();
    request.extensions_mut().insert(renewed_cookie.clone());
    let mut response = next.run(request).await;
    let session_cookie_prefix = format!("{SESSION_COOKIE_NAME}=");
    let handler_set_the_cookie = response.headers().get_all(SET_COOKIE).iter().any(|cookie| {
        cookie
            .as_bytes()
            .starts_with(session_cookie_prefix.as_bytes())
    });
    if let Some(cookie) = renewed_cookie.take()
        && !handler_set_the_cookie
    {
        response.headers_mut().append(SET_COOKIE, cookie);
    }
    response
}
