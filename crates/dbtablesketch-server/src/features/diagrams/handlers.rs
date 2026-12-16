//! The diagram endpoints: parse, call the service, answer.

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use serde_json::value::RawValue;

use super::dto::{
    CreatedDiagramBody, DiagramBody, DiagramListItemBody, SaveQuery, SavedDiagramBody, wire_time,
};
use super::service::DiagramService;
use crate::error::{AppError, FieldError};
use crate::features::auth::current_user::CurrentUser;

/// The field error a missing or non-integer `base_revision` answers with.
const BASE_REVISION_REQUIRED: FieldError = FieldError {
    field: "base_revision",
    code: "base_revision_required",
    message: "Give the revision this save started from as a whole number.",
};

/// `POST /api/diagrams` (SV-06.1): 201 with `id`, `revision` and `updated_at`; 409
/// `diagram_exists`, 422 `invalid_document` or `format_too_new`, 413 `body_too_large`.
pub async fn create_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    document: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<CreatedDiagramBody>), AppError> {
    let document = document.map_err(body_rejection_error)?;
    let created = diagram_service.create(&current_user.user, document).await?;
    Ok((
        StatusCode::CREATED,
        Json(CreatedDiagramBody {
            id: created.id,
            revision: created.revision,
            updated_at: wire_time(created.updated_at)?,
        }),
    ))
}

/// `GET /api/diagrams` (SV-06.6, SV-06.12): 200 with the signed-in user's diagrams, newest
/// `updated_at` first, without their documents.
pub async fn list_diagrams(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
) -> Result<Json<Vec<DiagramListItemBody>>, AppError> {
    let entries = diagram_service.list(&current_user.user).await?;
    let items = entries
        .into_iter()
        .map(DiagramListItemBody::from_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    Ok(Json(items))
}

/// `GET /api/diagrams/{diagram_id}` (SV-06.2): 200 with `revision`, `updated_at` and the
/// document as it was last saved; 404 `not_found`.
pub async fn read_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<DiagramBody>, AppError> {
    let stored = diagram_service
        .find(&current_user.user, &diagram_id)
        .await?;
    Ok(Json(DiagramBody {
        revision: stored.revision,
        updated_at: wire_time(stored.updated_at)?,
        document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
    }))
}

/// `PUT /api/diagrams/{diagram_id}?base_revision=<n>` (SV-06.3, SV-06.4): 200 with the next
/// `revision` and `updated_at`; 409 `revision_conflict` with the stored `revision`, 404
/// `not_found`, 422 `invalid_fields`, `invalid_document` or `format_too_new`, 413
/// `body_too_large`.
pub async fn save_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<SaveQuery>, QueryRejection>,
    document: Result<Bytes, BytesRejection>,
) -> Result<Json<SavedDiagramBody>, AppError> {
    let document = document.map_err(body_rejection_error)?;
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![BASE_REVISION_REQUIRED]))?;
    let saved = diagram_service
        .save(
            &current_user.user,
            &diagram_id,
            query.base_revision,
            document,
        )
        .await?;
    Ok(Json(SavedDiagramBody {
        revision: saved.revision,
        updated_at: wire_time(saved.updated_at)?,
    }))
}

/// `DELETE /api/diagrams/{diagram_id}` (SV-06.5): 204; 404 `not_found`.
pub async fn delete_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .delete(&current_user.user, &diagram_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// A body over the routes' limit answers 413 `body_too_large`; one that could not be read is not
/// a document.
fn body_rejection_error(rejection: BytesRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidDocument
    }
}
