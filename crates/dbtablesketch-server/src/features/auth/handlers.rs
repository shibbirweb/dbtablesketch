//! The auth endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use super::dto::{SetupRequest, SetupResponse};
use super::setup_service::{SetupInput, SetupService};
use crate::error::AppError;

/// `POST /api/setup` (SV-03.3): 201 with the admin, 422 `invalid_fields`, 409 `already_set_up`.
pub async fn setup(
    State(setup_service): State<SetupService>,
    request: Result<Json<SetupRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let user = setup_service
        .create_instance_admin(SetupInput {
            name: request.name,
            email: request.email,
            password: request.password,
        })
        .await?;
    let body = SetupResponse { user: user.into() };
    Ok((StatusCode::CREATED, Json(body)).into_response())
}
