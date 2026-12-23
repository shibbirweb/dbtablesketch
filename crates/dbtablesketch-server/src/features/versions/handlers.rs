//! The version endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{TagVersionRequest, VersionBody, VersionWithDocumentBody};
use super::service::{VersionInput, VersionService};
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/diagrams/{diagram_id}/versions` (VH-01.3): 201 with the version; 400
/// `invalid_json`, 422 `invalid_version`, 409 `revision_conflict` with the stored `revision`, 404
/// `not_found`, 413 `body_too_large`.
pub async fn tag_version(
    State(version_service): State<VersionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<TagVersionRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<VersionBody>), AppError> {
    let Json(request) = request.map_err(tag_rejection_error)?;
    let tagged = version_service
        .tag(
            &current_user.user,
            &diagram_id,
            VersionInput {
                name: request.name,
                note: request.note.unwrap_or_default(),
                revision: request.revision,
            },
        )
        .await?;
    Ok((StatusCode::CREATED, Json(VersionBody::from_entry(tagged)?)))
}

/// `GET /api/diagrams/{diagram_id}/versions` (VH-02.2): 200 with the diagram's versions, newest
/// first, without their documents; 404 `not_found`.
pub async fn list_versions(
    State(version_service): State<VersionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<Vec<VersionBody>>, AppError> {
    let entries = version_service
        .list(&current_user.user, &diagram_id)
        .await?;
    let versions = entries
        .into_iter()
        .map(VersionBody::from_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    Ok(Json(versions))
}

/// `GET /api/diagrams/{diagram_id}/versions/{version_id}` (VH-03.3): 200 with the version and its
/// document as it was tagged; 404 `not_found`.
pub async fn read_version(
    State(version_service): State<VersionService>,
    current_user: CurrentUser,
    Path((diagram_id, version_id)): Path<(String, String)>,
) -> Result<Json<VersionWithDocumentBody>, AppError> {
    let stored = version_service
        .find(&current_user.user, &diagram_id, &version_id)
        .await?;
    Ok(Json(VersionWithDocumentBody::from_stored(stored)?))
}

/// `DELETE /api/diagrams/{diagram_id}/versions/{version_id}` (VH-02.3): 204; 404 `not_found`.
pub async fn delete_version(
    State(version_service): State<VersionService>,
    current_user: CurrentUser,
    Path((diagram_id, version_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    version_service
        .delete(&current_user.user, &diagram_id, &version_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// A body over the route's limit answers 413 `body_too_large`; any other that is not the object
/// the endpoint takes answers 400 `invalid_json`.
fn tag_rejection_error(rejection: JsonRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidJson
    }
}
