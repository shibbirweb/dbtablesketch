//! The update check endpoints: the admin check first, then the service, then the answer.

use axum::Json;
use axum::extract::State;

use super::dto::UpdateCheckBody;
use super::service::UpdateCheckService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;

/// `GET /api/instance/update-check`: 200 with the last result, never a request (SV-08.2); 403
/// `forbidden` for a user who is not the instance admin (SV-08.8).
pub async fn read_update_check(
    State(update_check_service): State<UpdateCheckService>,
    current_user: CurrentUser,
) -> Result<Json<UpdateCheckBody>, AppError> {
    require_admin(&current_user.user)?;
    let status = update_check_service.last_result().await?;
    Ok(Json(UpdateCheckBody::from_status(status)?))
}

/// `POST /api/instance/update-check` (Check for updates): 200 with the result, from one request
/// or the cache (SV-08.3, SV-08.7); 403 `forbidden` for a user who is not the instance admin, with
/// no request (SV-08.8).
pub async fn check_for_updates(
    State(update_check_service): State<UpdateCheckService>,
    current_user: CurrentUser,
) -> Result<Json<UpdateCheckBody>, AppError> {
    require_admin(&current_user.user)?;
    let status = update_check_service.check_now().await?;
    Ok(Json(UpdateCheckBody::from_status(status)?))
}
