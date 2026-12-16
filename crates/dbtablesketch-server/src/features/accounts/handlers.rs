//! The account endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::Response;

use super::account_service::{AccountDeletion, AccountService, PasswordChange, ProfileChange};
use super::dto::{ChangePasswordRequest, DeleteAccountRequest, UpdateAccountRequest};
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::cookie::{SessionCookies, cleared_cookie_answer};
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::dto::UserBody;

/// `GET /api/account` (AC-01.5): 200 with the signed-in user.
pub async fn read_account(current_user: CurrentUser) -> Json<UserBody> {
    Json(current_user.user.into())
}

/// `PATCH /api/account` (AC-01.5, AC-01.7): 200 with the user as stored now; 400 `invalid_json`,
/// 422 `invalid_fields` or `wrong_password`, 409 `email_taken`, 429 `too_many_sign_ins`.
pub async fn update_account(
    State(account_service): State<AccountService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<UpdateAccountRequest>, JsonRejection>,
) -> Result<Json<UserBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let updated_user = account_service
        .update_profile(
            &current_user.user,
            ProfileChange {
                name: request.name,
                email: request.email,
                current_password: request.current_password,
                client_address,
            },
        )
        .await?;
    Ok(Json(updated_user.into()))
}

/// `POST /api/account/password` (AC-01.6, AC-01.7): 204, this session kept and every other one
/// ended; 400 `invalid_json`, 422 `wrong_password` or `invalid_fields`, 429 `too_many_sign_ins`.
pub async fn change_password(
    State(account_service): State<AccountService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<ChangePasswordRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    account_service
        .change_password(
            &current_user.user,
            &current_user.session_token_hash,
            PasswordChange {
                current_password: request.current_password,
                new_password: request.new_password,
                client_address,
            },
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/account` (AC-02.2, AC-02.5): 204 with the cookie cleared, the user, their
/// diagrams and sessions deleted; 400 `invalid_json`, 409 `last_admin`, 422
/// `confirmation_mismatch` or `wrong_password`, 429 `too_many_sign_ins`, each deleting nothing.
pub async fn delete_account(
    State(account_service): State<AccountService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<DeleteAccountRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    account_service
        .delete_account(
            &current_user.user,
            AccountDeletion {
                password: request.password,
                confirmation: request.confirmation,
                client_address,
            },
        )
        .await?;
    Ok(cleared_cookie_answer(session_cookies))
}
