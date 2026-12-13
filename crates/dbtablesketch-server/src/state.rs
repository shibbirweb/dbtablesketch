//! The state every handler reads with `State`.

use std::sync::Arc;

use crate::assets::{AppAssets, EmbeddedApp};

/// What the handlers share, cloned into each request. The ports are `Arc<dyn Trait + Send + Sync>`
/// fields (the app database comes next), read through `FromRef` sub-states once a feature needs
/// only one of them.
#[derive(Clone)]
pub struct AppState {
    /// The app's built files, served for every path outside `/api/`.
    pub assets: Arc<dyn AppAssets>,
}

impl AppState {
    /// The state the binary runs with: the app's build embedded in it.
    pub fn with_embedded_app() -> Self {
        Self {
            assets: Arc::new(EmbeddedApp::new()),
        }
    }
}
