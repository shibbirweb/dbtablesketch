//! The state every handler reads with `State`.

use std::sync::{Arc, LazyLock};

use crate::assets::{AppAssets, EmbeddedApp};
use crate::features::accounts::repository::UserRepository;
use crate::features::auth::clock::Clock;
use crate::features::auth::guards::RememberedSetupState;
use crate::features::auth::password::PasswordHasher;
use crate::features::auth::repository::{SessionRepository, SetupState};
use crate::features::auth::setup_service::SetupToken;
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use crate::features::health::HealthCheck;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::sharing::repository::SharingRepository;
use crate::features::snapshots::repository::SnapshotRepository;
use crate::features::snapshots::snapshot_limit::SnapshotLimiter;
use crate::features::update_check::build::{InstallMethod, RunningBuild, running_build};
use crate::features::update_check::service::UpdateCheckState;
use crate::features::update_check::source::{ReleaseSource, user_agent};
use crate::features::versions::repository::VersionRepository;
use crate::infrastructure::argon2_hasher::Argon2PasswordHasher;
use crate::infrastructure::db::AppDatabase;
use crate::infrastructure::github_releases::{GITHUB_API_URL, GithubReleases};
use crate::infrastructure::system_clock::SystemClock;

/// What the handlers share, cloned into each request. The ports are `Arc<dyn Trait + Send + Sync>`
/// fields, read through `FromRef` sub-states once a feature needs only one of them.
#[derive(Clone)]
pub struct AppState {
    /// The app's built files, served for every path outside `/api/`.
    pub assets: Arc<dyn AppAssets>,
    /// Whether the app database answers, for `GET /api/health`.
    pub health: Arc<dyn HealthCheck>,
    /// Whether the first user exists, for the redirect to `/setup` and the setup guard.
    pub setup: Arc<dyn SetupState>,
    /// Where users are stored.
    pub users: Arc<dyn UserRepository>,
    /// How passwords are hashed and checked (argon2id).
    pub password_hasher: Arc<dyn PasswordHasher>,
    /// Where the current time comes from.
    pub clock: Arc<dyn Clock>,
    /// Where sign-in sessions are stored.
    pub sessions: Arc<dyn SessionRepository>,
    /// Where diagrams are stored (SV-06).
    pub diagrams: Arc<dyn DiagramRepository>,
    /// Where tagged versions of the diagrams are stored (VH-01).
    pub versions: Arc<dyn VersionRepository>,
    /// Where the diagrams' visibility and share ids are stored (SH-01).
    pub sharing: Arc<dyn SharingRepository>,
    /// Where the playground's snapshots are stored (PG-07).
    pub snapshots: Arc<dyn SnapshotRepository>,
    /// Where the instance settings are stored (SV-05).
    pub instance_settings: Arc<dyn InstanceSettingsRepository>,
    /// The address people open the server at (`DBTABLESKETCH_PUBLIC_URL`), when it is set.
    pub public_url: Option<String>,
    /// Where a modified build's source code is (`DBTABLESKETCH_SOURCE_URL`), when it is set
    /// (SV-09.3).
    pub source_url: Option<String>,
    /// The secret setup asks for (`DBTABLESKETCH_SETUP_TOKEN`), when it is set (SV-03.6).
    pub setup_token: Option<SetupToken>,
    /// The failed sign-ins of the last 15 minutes, shared by every request (SV-04.11).
    pub sign_in_limiter: Arc<SignInLimiter>,
    /// The snapshots each client address made in the last hour, shared by every request (PG-07.3).
    pub snapshot_limiter: Arc<SnapshotLimiter>,
    /// Whether the client address comes from `X-Forwarded-For` (`DBTABLESKETCH_TRUST_PROXY`,
    /// SV-04.12).
    pub trust_proxy: bool,
    /// The largest diagram document the diagram and snapshot routes take, in bytes
    /// (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, SV-05.8).
    pub max_diagram_bytes: usize,
    /// Where published releases come from (SV-08.3): GitHub's Releases API.
    pub release_source: Arc<dyn ReleaseSource>,
    /// The build the server runs, its version and channel (SV-08.5).
    pub running_build: RunningBuild,
    /// How the server was installed (`DBTABLESKETCH_INSTALL_METHOD`, SV-08.6).
    pub install_method: InstallMethod,
    /// The last update check's outcome, kept in memory (SV-08.3, SV-08.7).
    pub update_check: Arc<UpdateCheckState>,
}

/// The GitHub adapter, built once per process: building it reads the system's CA roots, and the
/// state is built again for every request in some tests.
static GITHUB_RELEASES: LazyLock<Arc<GithubReleases>> = LazyLock::new(|| {
    Arc::new(GithubReleases::new(
        GITHUB_API_URL.to_owned(),
        user_agent(&running_build()),
    ))
});

impl AppState {
    /// The state over an open app database (SQLite or PostgreSQL, through the same ports), with the
    /// given app files, the argon2id hasher and the system clock.
    pub fn with_database(assets: Arc<dyn AppAssets>, database: impl Into<AppDatabase>) -> Self {
        let database = database.into();
        Self {
            assets,
            health: database.health,
            setup: Arc::new(RememberedSetupState::new(database.setup)),
            users: database.users,
            password_hasher: Arc::new(Argon2PasswordHasher::default()),
            clock: Arc::new(SystemClock),
            sessions: database.sessions,
            diagrams: database.diagrams,
            versions: database.versions,
            sharing: database.sharing,
            snapshots: database.snapshots,
            instance_settings: database.instance_settings,
            public_url: None,
            source_url: None,
            setup_token: None,
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            snapshot_limiter: Arc::new(SnapshotLimiter::default()),
            trust_proxy: false,
            max_diagram_bytes: DEFAULT_MAX_DIAGRAM_BYTES,
            release_source: GITHUB_RELEASES.clone(),
            running_build: running_build(),
            install_method: InstallMethod::Binary,
            update_check: Arc::new(UpdateCheckState::default()),
        }
    }

    /// The same state with the public URL setting (`DBTABLESKETCH_PUBLIC_URL`).
    pub fn with_public_url(self, public_url: Option<String>) -> Self {
        Self { public_url, ..self }
    }

    /// The same state with the source URL setting (`DBTABLESKETCH_SOURCE_URL`, SV-09.3).
    pub fn with_source_url(self, source_url: Option<String>) -> Self {
        Self { source_url, ..self }
    }

    /// The same state with the setup token setting (`DBTABLESKETCH_SETUP_TOKEN`).
    pub fn with_setup_token(self, setup_token: Option<SetupToken>) -> Self {
        Self {
            setup_token,
            ..self
        }
    }

    /// The same state with the trust proxy setting (`DBTABLESKETCH_TRUST_PROXY`).
    pub fn with_trust_proxy(self, trust_proxy: bool) -> Self {
        Self {
            trust_proxy,
            ..self
        }
    }

    /// The same state with the diagram size bound (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, SV-05.8).
    pub fn with_max_diagram_bytes(self, max_diagram_bytes: usize) -> Self {
        Self {
            max_diagram_bytes,
            ..self
        }
    }

    /// The same state with the install method (`DBTABLESKETCH_INSTALL_METHOD`, SV-08.6).
    pub fn with_install_method(self, install_method: InstallMethod) -> Self {
        Self {
            install_method,
            ..self
        }
    }

    /// Whether the session cookie has `Secure`: only when the public URL is `https://`, so a
    /// local instance over plain HTTP still signs in (SV-04.4).
    pub fn has_secure_cookies(&self) -> bool {
        self.public_url
            .as_deref()
            .is_some_and(|public_url| public_url.starts_with("https://"))
    }

    /// Where every source link in server mode points (SV-09.3, D1): the source URL setting when
    /// it is set, else the running build's own source (SV-09.1).
    pub fn source_link(&self) -> String {
        match &self.source_url {
            Some(source_url) => source_url.clone(),
            None => self.running_build.source_code_link(),
        }
    }

    /// The state the binary runs with: the open app database and the app's build embedded in it.
    pub fn with_embedded_app(database: impl Into<AppDatabase>) -> Self {
        Self::with_database(Arc::new(EmbeddedApp::new()), database)
    }
}
