//! Answers with an `ETag`, which a page that stays open sends back to ask whether there is something
//! newer (SH-03.6, DC-01.4).

use axum::http::header::{CACHE_CONTROL, ETAG, IF_NONE_MATCH};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use crate::error::AppError;

/// 200 with the body and its entity tag, or 304 without a body when `If-None-Match` holds the tag.
/// Browsers ask again before they reuse a copy.
pub(crate) fn answer_unless_held<Body: IntoResponse>(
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
