//! The sharing endpoints: parse, call the service, answer. The owner's two need a session (401
//! `unauthenticated`); reading a shared diagram takes none and never looks for one.

use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::header::{CACHE_CONTROL, ETAG, IF_NONE_MATCH};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::{DiagramAccessBody, SharedDiagramBody, VisibilityRequest};
use super::repository::Visibility;
use super::service::SharingService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `PUT /api/diagrams/{diagram_id}/visibility` (SH-01.1): 200 with `visibility` and `share_id`;
/// 400 `invalid_json`, 422 `invalid_visibility`, 404 `not_found`, 413 `body_too_large`.
pub async fn set_visibility(
    State(sharing_service): State<SharingService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<VisibilityRequest>, JsonRejection>,
) -> Result<Json<DiagramAccessBody>, AppError> {
    let Json(request) = request.map_err(visibility_rejection_error)?;
    let visibility = request
        .visibility
        .as_str()
        .and_then(Visibility::parse)
        .ok_or(AppError::InvalidVisibility)?;
    let access = sharing_service
        .set_visibility(&current_user.user, &diagram_id, visibility)
        .await?;
    Ok(Json(access.into()))
}

/// `POST /api/diagrams/{diagram_id}/share-link` (SH-02.4), without a body: 200 with `visibility`
/// and the new `share_id`; 409 `diagram_private`, 404 `not_found`.
pub async fn make_new_link(
    State(sharing_service): State<SharingService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<DiagramAccessBody>, AppError> {
    let access = sharing_service
        .make_new_link(&current_user.user, &diagram_id)
        .await?;
    Ok(Json(access.into()))
}

/// `GET /api/shared/{share_id}` (SH-01.2): 200 with `revision`, `updated_at` and the document as
/// it was last saved, or 304 without a body when `If-None-Match` holds the `ETag` of the stored
/// revision; the same 404 `not_found` for every share id that opens nothing (SH-01.3), one that is
/// not even text included. Browsers ask again before they reuse a copy, so a diagram made private
/// is gone at the next request.
pub async fn read_shared_diagram(
    State(sharing_service): State<SharingService>,
    share_id: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let share_id = share_id.ok().map(|Path(share_id)| share_id);
    let shared = sharing_service.find_shared(share_id.as_deref()).await?;
    let entity_tag = revision_entity_tag(shared.revision);
    let is_unchanged = holds_entity_tag(&headers, &entity_tag);
    let answer_headers = [
        (
            ETAG,
            HeaderValue::from_str(&entity_tag).map_err(AppError::internal)?,
        ),
        (CACHE_CONTROL, HeaderValue::from_static("no-cache")),
    ];
    if is_unchanged {
        return Ok((StatusCode::NOT_MODIFIED, answer_headers).into_response());
    }
    let body = SharedDiagramBody::from_shared(shared)?;
    Ok((answer_headers, Json(body)).into_response())
}

/// The entity tag of a revision. Weak, since the answer's bytes also depend on its compression.
fn revision_entity_tag(revision: i64) -> String {
    format!("W/\"{revision}\"")
}

/// Whether `If-None-Match` names this entity tag, or any with `*`. Compared weakly (RFC 9110,
/// section 13.1.2): `"7"` and `W/"7"` are the same.
fn holds_entity_tag(headers: &HeaderMap, entity_tag: &str) -> bool {
    let without_weak_mark = |tag: &str| tag.trim().trim_start_matches("W/").to_owned();
    let entity_tag = without_weak_mark(entity_tag);
    headers
        .get_all(IF_NONE_MATCH)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .any(|held_tag| held_tag.trim() == "*" || without_weak_mark(held_tag) == entity_tag)
}

/// A body over the route's limit answers 413 `body_too_large`; any other that is not the object
/// the endpoint takes answers 400 `invalid_json`.
fn visibility_rejection_error(rejection: JsonRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidJson
    }
}
