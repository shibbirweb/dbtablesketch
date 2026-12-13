//! What the router tests share: the app's fixture build and a state that serves it.

use std::sync::Arc;

use dbtablesketch_server::assets::EmbeddedFolder;
use dbtablesketch_server::state::AppState;
use rust_embed::RustEmbed;

/// A small stand-in for the `apps/web` build: `index.html`, a script and a module under
/// `_app/immutable/` and `favicon.svg`, each over 1 KiB so compression applies.
#[derive(RustEmbed)]
#[folder = "tests/fixtures/app-build"]
pub struct FixtureBuild;

/// The state the tests run the real router with: the fixture build as the app's files.
pub fn fixture_state() -> AppState {
    AppState {
        assets: Arc::new(EmbeddedFolder::<FixtureBuild>::new()),
    }
}
