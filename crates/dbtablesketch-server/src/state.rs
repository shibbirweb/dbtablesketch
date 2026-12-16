//! The state every handler reads with `State`.

use std::sync::Arc;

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
use crate::infrastructure::argon2_hasher::Argon2PasswordHasher;
use crate::infrastructure::db::AppDatabase;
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
    /// Where the instance settings are stored (SV-05).
    pub instance_settings: Arc<dyn InstanceSettingsRepository>,
    /// The address people open the server at (`DBTABLESKETCH_PUBLIC_URL`), when it is set.
    pub public_url: Option<String>,
    /// The secret setup asks for (`DBTABLESKETCH_SETUP_TOKEN`), when it is set (SV-03.6).
    pub setup_token: Option<SetupToken>,
    /// The failed sign-ins of the last 15 minutes, shared by every request (SV-04.11).
    pub sign_in_limiter: Arc<SignInLimiter>,
    /// Whether the client address comes from `X-Forwarded-For` (`DBTABLESKETCH_TRUST_PROXY`,
    /// SV-04.12).
    pub trust_proxy: bool,
    /// The largest diagram document the diagram routes take, in bytes
    /// (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, SV-05.8).
    pub max_diagram_bytes: usize,
}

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
            instance_settings: database.instance_settings,
            public_url: None,
            setup_token: None,
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            trust_proxy: false,
            max_diagram_bytes: DEFAULT_MAX_DIAGRAM_BYTES,
        }
    }

    /// The same state with the public URL setting (`DBTABLESKETCH_PUBLIC_URL`).
    pub fn with_public_url(self, public_url: Option<String>) -> Self {
        Self { public_url, ..self }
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

    /// Whether the session cookie has `Secure`: only when the public URL is `https://`, so a
    /// local instance over plain HTTP still signs in (SV-04.4).
    pub fn has_secure_cookies(&self) -> bool {
        self.public_url
            .as_deref()
            .is_some_and(|public_url| public_url.starts_with("https://"))
    }

    /// The state the binary runs with: the open app database and the app's build embedded in it.
    pub fn with_embedded_app(database: impl Into<AppDatabase>) -> Self {
        Self::with_database(Arc::new(EmbeddedApp::new()), database)
    }
}
