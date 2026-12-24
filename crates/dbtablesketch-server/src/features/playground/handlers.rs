//! The playground's endpoint.

use axum::Json;
use axum::extract::State;

use super::dto::PlaygroundBody;
use crate::error::AppError;
use crate::features::instance::service::InstanceSettingsService;

/// `GET /api/playground` (PG-01.5): 200 with whether the playground is open and its table cap,
/// (PG-02.1), with or without a session.
pub async fn read_playground(
    State(instance_settings_service): State<InstanceSettingsService>,
) -> Result<Json<PlaygroundBody>, AppError> {
    let settings = instance_settings_service.read().await?;
    Ok(Json(PlaygroundBody {
        open: settings.playground_open,
        table_cap: settings.playground_table_cap,
    }))
}
