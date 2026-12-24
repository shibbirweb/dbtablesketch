//! The diagram endpoints: parse, call the service, answer.

use std::borrow::Cow;

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde_json::value::RawValue;

use super::dto::{
    CreatedDiagramBody, DiagramBody, DiagramListItemBody, SaveQuery, SavedDiagramBody,
    ThumbnailQuery, wire_time,
};
use super::repository::StoredDiagram;
use super::service::{DiagramService, THUMBNAIL_CONTENT_TYPE};
use crate::error::{AppError, FieldError};
use crate::features::auth::current_user::CurrentUser;
use crate::features::entity_tag::answer_unless_held;

/// The field error a missing or non-integer `base_revision` answers with.
const BASE_REVISION_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("base_revision"),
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
    let document = document.map_err(document_rejection_error)?;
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

/// `GET /api/diagrams/{diagram_id}` (SV-06.2): 200 with `revision`, `updated_at`, `visibility`,
/// `share_id` (SH-01.1) and the document as it was last saved, or 304 without a body when
/// `If-None-Match` holds the `ETag`, as the docs left open ask (DC-01.4); 404 `not_found`.
pub async fn read_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let stored = diagram_service
        .find(&current_user.user, &diagram_id)
        .await?;
    let entity_tag = stored_entity_tag(&stored);
    answer_unless_held(&headers, &entity_tag, || {
        Ok(Json(DiagramBody {
            revision: stored.revision,
            updated_at: wire_time(stored.updated_at)?,
            access: stored.access.into(),
            document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
        }))
    })
}

/// The entity tag of an owner's diagram: its revision, and its share id while it is public, since
/// the answer has that too and it changes without a save.
fn stored_entity_tag(stored: &StoredDiagram) -> String {
    let revision = stored.revision;
    match &stored.access.share_id {
        Some(share_id) => format!("W/\"{revision}-{}\"", share_id.as_str()),
        None => format!("W/\"{revision}\""),
    }
}

/// `PUT /api/diagrams/{diagram_id}?base_revision=<n>` (SV-06.3, SV-06.4): 200 with the next
/// `revision`, `updated_at`, `visibility` and `share_id`; 409 `revision_conflict` with the stored `revision`, 404
/// `not_found`, 422 `invalid_fields`, `invalid_document` or `format_too_new`, 413
/// `body_too_large`.
pub async fn save_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<SaveQuery>, QueryRejection>,
    document: Result<Bytes, BytesRejection>,
) -> Result<Json<SavedDiagramBody>, AppError> {
    let document = document.map_err(document_rejection_error)?;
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
        access: saved.access.into(),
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

/// `PUT /api/diagrams/{diagram_id}/favorite` (DM-10.1): 204, also when it is a favorite already;
/// 404 `not_found`.
pub async fn add_favorite(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .set_favorite(&current_user.user, &diagram_id, true)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/favorite` (DM-10.1): 204, also when it is not a favorite;
/// 404 `not_found`.
pub async fn remove_favorite(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .set_favorite(&current_user.user, &diagram_id, false)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/thumbnail?revision=<n>` (SV-06.13): 204; 404 `not_found`, 415
/// `unsupported_media_type`, 413 `body_too_large`, 422 `invalid_fields`, 409
/// `thumbnail_outdated` with the stored thumbnail's `revision`.
pub async fn upload_thumbnail(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<ThumbnailQuery>, QueryRejection>,
    headers: HeaderMap,
    image: Result<Bytes, BytesRejection>,
) -> Result<StatusCode, AppError> {
    let revision = query.ok().map(|Query(query)| query.revision);
    let content_type = headers
        .get(CONTENT_TYPE)
        .and_then(|content_type| content_type.to_str().ok());
    diagram_service
        .save_thumbnail(
            &current_user.user,
            &diagram_id,
            revision,
            content_type,
            image.map_err(image_rejection_error),
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/diagrams/{diagram_id}/thumbnail` (SV-06.14): 200 with the stored WebP image; 404
/// `not_found` when the diagram is not the user's or has no thumbnail. The dashboard adds the
/// revision to the address to load a newer one, so the browser checks before it reuses its copy.
pub async fn read_thumbnail(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<impl IntoResponse, AppError> {
    let image = diagram_service
        .find_thumbnail(&current_user.user, &diagram_id)
        .await?;
    Ok((
        [
            (
                CONTENT_TYPE,
                HeaderValue::from_static(THUMBNAIL_CONTENT_TYPE),
            ),
            (CACHE_CONTROL, HeaderValue::from_static("private, no-cache")),
        ],
        image,
    ))
}

/// An uploaded image over the route's limit answers 413 `body_too_large`; one whose body could not be
/// read at all is an unexpected failure.
pub(crate) fn image_rejection_error(rejection: BytesRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::internal(rejection)
    }
}

/// A document over `DBTABLESKETCH_MAX_DIAGRAM_BYTES` answers 413 `diagram_too_large` (SV-05.8);
/// one that could not be read is not a document.
pub(crate) fn document_rejection_error(rejection: BytesRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::DiagramTooLarge
    } else {
        AppError::InvalidDocument
    }
}
