//! The sharing endpoints: parse, call the service, answer. The owner's three need a session (401
//! `unauthenticated`); reading through a share id takes none and never looks for one.

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, JsonRejection, PathRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE, ETAG, IF_NONE_MATCH};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::{
    DiagramAccessBody, ShareImageQuery, SharedDiagramBody, SharedVersionBody,
    SharedVersionWithDocumentBody, VisibilityRequest,
};
use super::repository::Visibility;
use super::service::{SHARE_IMAGE_CONTENT_TYPE, SharingService};
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;
use crate::features::diagrams::handlers::image_rejection_error;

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
    answer_unless_held(&headers, &entity_tag, || {
        Ok(Json(SharedDiagramBody::from_shared(shared)?))
    })
}

/// `PUT /api/diagrams/{diagram_id}/share-image?revision=<n>` (SH-04.2): 204; 404 `not_found`, 409
/// `diagram_private`, 415 `unsupported_media_type`, 413 `body_too_large`, 422 `invalid_fields`, 409
/// `share_image_outdated` with the stored image's `revision`.
pub async fn upload_share_image(
    State(sharing_service): State<SharingService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<ShareImageQuery>, QueryRejection>,
    headers: HeaderMap,
    image: Result<Bytes, BytesRejection>,
) -> Result<StatusCode, AppError> {
    let revision = query.ok().map(|Query(query)| query.revision);
    let content_type = headers
        .get(CONTENT_TYPE)
        .and_then(|content_type| content_type.to_str().ok());
    sharing_service
        .save_share_image(
            &current_user.user,
            &diagram_id,
            revision,
            content_type,
            image.map_err(image_rejection_error),
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/shared/{share_id}/image.png` (SH-04.3): 200 with the stored PNG, or 304 to its `ETag`,
/// which is made from the image itself: a second upload of one revision may hold another image. The
/// 404 of [`read_shared_diagram`] without an image too.
pub async fn read_share_image(
    State(sharing_service): State<SharingService>,
    share_id: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let share_id = share_id.ok().map(|Path(share_id)| share_id);
    let share_image = sharing_service
        .find_share_image(share_id.as_deref())
        .await?;
    let entity_tag = format!("\"{}\"", share_image.content_hash);
    answer_unless_held(&headers, &entity_tag, || {
        let content_type = HeaderValue::from_static(SHARE_IMAGE_CONTENT_TYPE);
        Ok(([(CONTENT_TYPE, content_type)], share_image.image))
    })
}

/// `GET /api/shared/{share_id}/versions` (VH-06.2): 200 with each version's `version_id`, `name` and
/// `created_at`, newest first; the 404 of [`read_shared_diagram`].
pub async fn list_shared_versions(
    State(sharing_service): State<SharingService>,
    share_id: Result<Path<String>, PathRejection>,
) -> Result<Response, AppError> {
    let share_id = share_id.ok().map(|Path(share_id)| share_id);
    let versions = sharing_service
        .list_shared_versions(share_id.as_deref())
        .await?
        .into_iter()
        .map(SharedVersionBody::from_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    let cache_control = HeaderValue::from_static("no-cache");
    Ok(([(CACHE_CONTROL, cache_control)], Json(versions)).into_response())
}

/// `GET /api/shared/{share_id}/versions/{version_id}` (VH-06.2): 200 with the list's fields and the
/// version's document, or 304 to its `ETag`, the version's id, since a version never changes; the
/// 404 of [`read_shared_diagram`], for a missing version too.
pub async fn read_shared_version(
    State(sharing_service): State<SharingService>,
    share_and_version_ids: Result<Path<(String, String)>, PathRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let share_and_version_ids = share_and_version_ids.ok().map(|Path(ids)| ids);
    let shared = sharing_service
        .find_shared_version(
            share_and_version_ids
                .as_ref()
                .map(|(share_id, version_id)| (share_id.as_str(), version_id.as_str())),
        )
        .await?;
    let entity_tag = format!("W/\"{}\"", shared.entry.id);
    answer_unless_held(&headers, &entity_tag, || {
        Ok(Json(SharedVersionWithDocumentBody::from_shared(shared)?))
    })
}

/// 200 with the body and its entity tag, or 304 without a body when `If-None-Match` holds the tag.
/// Browsers ask again before they reuse a copy.
fn answer_unless_held<Body: IntoResponse>(
    request_headers: &HeaderMap,
    entity_tag: &str,
    make_body: impl FnOnce() -> Result<Body, AppError>,
) -> Result<Response, AppError> {
    let answer_headers = [
        (
            ETAG,
            HeaderValue::from_str(entity_tag).map_err(AppError::internal)?,
        ),
        (CACHE_CONTROL, HeaderValue::from_static("no-cache")),
    ];
    if holds_entity_tag(request_headers, entity_tag) {
        return Ok((StatusCode::NOT_MODIFIED, answer_headers).into_response());
    }
    Ok((answer_headers, make_body()?).into_response())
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
