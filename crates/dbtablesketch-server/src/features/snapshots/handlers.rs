//! The snapshot endpoints: parse, call the service, answer. Neither needs a session or looks for one.

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::header::CACHE_CONTROL;
use axum::http::{HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::{CreatedSnapshotBody, SnapshotBody};
use super::service::SnapshotService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::diagrams::handlers::document_rejection_error;

/// `POST /api/snapshots` (PG-07.3): 201 with `snapshot_id`; checked in this order: 403
/// `playground_closed`, 429 `too_many_snapshots` with `Retry-After`, 413 `diagram_too_large`, 422
/// `invalid_document` or `format_too_new`, 422 `table_cap`.
pub async fn create_snapshot(
    State(snapshot_service): State<SnapshotService>,
    ClientAddress(client_address): ClientAddress,
    document: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<CreatedSnapshotBody>), AppError> {
    let snapshot_id = snapshot_service
        .create(client_address, document.map_err(document_rejection_error))
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(CreatedSnapshotBody {
            snapshot_id: snapshot_id.as_str().to_owned(),
        }),
    ))
}

/// `GET /api/snapshots/{snapshot_id}` (PG-07.4): 200 with `created_at` and the document as it was
/// sent; 410 `snapshot_expired` (PG-05.3); the same 404 `not_found` for every other id, one that is
/// not even text included. Never kept by the browser without asking, since each opening moves the
/// expiry.
pub async fn read_snapshot(
    State(snapshot_service): State<SnapshotService>,
    snapshot_id: Result<Path<String>, PathRejection>,
) -> Result<Response, AppError> {
    let snapshot_id = snapshot_id.ok().map(|Path(snapshot_id)| snapshot_id);
    let snapshot = snapshot_service.open(snapshot_id.as_deref()).await?;
    let cache_control = HeaderValue::from_static("no-cache");
    Ok((
        [(CACHE_CONTROL, cache_control)],
        Json(SnapshotBody::from_stored(snapshot)?),
    )
        .into_response())
}
