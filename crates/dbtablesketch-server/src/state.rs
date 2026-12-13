//! The state every handler reads with `State`.

use std::sync::Arc;

use crate::assets::{AppAssets, EmbeddedApp};
use crate::features::auth::repository::SetupState;
use crate::features::health::HealthCheck;
use crate::infrastructure::db::SqliteDatabase;

/// What the handlers share, cloned into each request. The ports are `Arc<dyn Trait + Send + Sync>`
/// fields, read through `FromRef` sub-states once a feature needs only one of them.
#[derive(Clone)]
pub struct AppState {
    /// The app's built files, served for every path outside `/api/`.
    pub assets: Arc<dyn AppAssets>,
    /// Whether the app database answers, for `GET /api/health`.
    pub health: Arc<dyn HealthCheck>,
    /// Whether the first user exists, for the redirect to `/setup`.
    pub setup: Arc<dyn SetupState>,
}

impl AppState {
    /// The state over an open app database, with the given app files.
    pub fn with_database(assets: Arc<dyn AppAssets>, database: SqliteDatabase) -> Self {
        let database = Arc::new(database);
        Self {
            assets,
            health: database.clone(),
            setup: database,
        }
    }

    /// The state the binary runs with: the open app database and the app's build embedded in it.
    pub fn with_embedded_app(database: SqliteDatabase) -> Self {
        Self::with_database(Arc::new(EmbeddedApp::new()), database)
    }
}
