//! What the router tests share: the app's fixture build, fakes of the database ports and a state
//! that serves them. Each test binary uses only some of these.
#![allow(dead_code)]

use std::path::PathBuf;
use std::sync::Arc;

use async_trait::async_trait;
use dbtablesketch_server::assets::EmbeddedFolder;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::auth::repository::SetupState;
use dbtablesketch_server::features::health::HealthCheck;
use dbtablesketch_server::state::AppState;
use rust_embed::RustEmbed;

/// A small stand-in for the `apps/web` build: `index.html`, a script and a module under
/// `_app/immutable/` and `favicon.svg`, each over 1 KiB so compression applies.
#[derive(RustEmbed)]
#[folder = "tests/fixtures/app-build"]
pub struct FixtureBuild;

/// Text only the fixture's `index.html` holds.
pub const INDEX_MARKER: &str = "<title>Fixture app page</title>";

/// A health check whose database answers or not, as the test says.
pub struct FakeHealthCheck {
    pub database_answers: bool,
}

#[async_trait]
impl HealthCheck for FakeHealthCheck {
    async fn database_answers(&self) -> bool {
        self.database_answers
    }
}

/// A setup state with or without a user, or one whose database fails.
pub enum FakeSetupState {
    WithUser,
    WithoutUser,
    Failing,
}

#[async_trait]
impl SetupState for FakeSetupState {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        match self {
            Self::WithUser => Ok(true),
            Self::WithoutUser => Ok(false),
            Self::Failing => Err(AppError::internal("the database is gone")),
        }
    }
}

/// The fixture build as the app's files.
pub fn fixture_assets() -> Arc<EmbeddedFolder<FixtureBuild>> {
    Arc::new(EmbeddedFolder::<FixtureBuild>::new())
}

/// The state the tests run the real router with: the fixture build, a database that answers and
/// a first user, so page paths serve the app.
pub fn fixture_state() -> AppState {
    fixture_state_with(true, FakeSetupState::WithUser)
}

/// The fixture build with the given health and setup fakes.
pub fn fixture_state_with(database_answers: bool, setup: FakeSetupState) -> AppState {
    AppState {
        assets: fixture_assets(),
        health: Arc::new(FakeHealthCheck { database_answers }),
        setup: Arc::new(setup),
    }
}

/// A folder under Cargo's temporary folder for tests that does not exist yet, unique to the test
/// and the run.
pub fn fresh_data_folder(test_name: &str) -> PathBuf {
    let folder = PathBuf::from(env!("CARGO_TARGET_TMPDIR"))
        .join(format!("{test_name}-{}", std::process::id()))
        .join("data");
    assert!(!folder.exists(), "{} already exists", folder.display());
    folder
}
