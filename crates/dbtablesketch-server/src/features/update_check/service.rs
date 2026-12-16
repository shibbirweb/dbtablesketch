//! The rules of the update check (SV-08.2, SV-08.3, SV-08.7): `off` and a development build never
//! ask, a successful answer is kept for 24 hours, a failure is kept with its time and only the next
//! Check for updates click or the next daily check asks again. The last outcome lives in memory, so
//! a restart forgets it (decision D4 of the update-check plan).

use std::sync::Arc;

use axum::extract::FromRef;
use time::{Duration, OffsetDateTime};
use tokio::sync::Mutex;

use super::build::{InstallMethod, RunningBuild};
use super::offer::{UpdateOffer, offer_for, should_ask_github};
use super::source::{ReleaseSource, ReleaseSourceProblem};
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::instance::service::InstanceSettingsService;
use crate::features::instance::settings::UpdateCheckMode;
use crate::state::AppState;

/// How long an outcome is answered again without a new request: a successful answer to every
/// check, a failure to the daily check (SV-08.3, SV-08.7).
pub const CACHE_LENGTH: Duration = Duration::hours(24);

/// The outcome of the last request to the release source.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckOutcome {
    /// When the request was made.
    pub checked_at: OffsetDateTime,
    /// The offer, or why the release list could not be read.
    pub answer: Result<UpdateOffer, ReleaseSourceProblem>,
}

impl CheckOutcome {
    /// Whether the outcome is younger than [`CACHE_LENGTH`] at `now`.
    fn is_fresh_at(&self, now: OffsetDateTime) -> bool {
        now - self.checked_at < CACHE_LENGTH
    }
}

/// The last outcome, shared by every request through [`AppState`]. The lock is held during a
/// request, so two checks at once make one request and the second answers its outcome.
#[derive(Debug, Default)]
pub struct UpdateCheckState {
    last_outcome: Mutex<Option<CheckOutcome>>,
}

/// What a check answers about the latest release.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UpdateCheckResult {
    /// A development build, which never asks (SV-08.5).
    DevelopmentBuild,
    /// The outcome of the last request.
    Checked(CheckOutcome),
}

/// What both update check routes answer: the mode, the running build and the result, `None`
/// while the mode is `off` or before the first check.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdateCheckStatus {
    /// The `update_check` instance setting.
    pub mode: UpdateCheckMode,
    /// The build the server runs.
    pub running_build: RunningBuild,
    /// How the server was installed.
    pub install_method: InstallMethod,
    /// The result, `None` in `off` mode and before the first check.
    pub result: Option<UpdateCheckResult>,
}

/// Checks for a newer release, with the ports it needs.
#[derive(Clone)]
pub struct UpdateCheckService {
    instance_settings: InstanceSettingsService,
    release_source: Arc<dyn ReleaseSource>,
    clock: Arc<dyn Clock>,
    running_build: RunningBuild,
    install_method: InstallMethod,
    state: Arc<UpdateCheckState>,
}

impl FromRef<AppState> for UpdateCheckService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings: InstanceSettingsService::from_ref(state),
            release_source: state.release_source.clone(),
            clock: state.clock.clone(),
            running_build: state.running_build.clone(),
            install_method: state.install_method,
            state: state.update_check.clone(),
        }
    }
}

/// When a cached outcome is answered again instead of a new request.
#[derive(Clone, Copy, PartialEq, Eq)]
enum CachePolicy {
    /// A click: only a successful answer younger than [`CACHE_LENGTH`]; after a failure the admin
    /// asks again (SV-08.7).
    SuccessOnly,
    /// The daily check: any outcome younger than [`CACHE_LENGTH`], a failure too (SV-08.7).
    AnyOutcome,
}

impl UpdateCheckService {
    /// Check for updates (`POST /api/instance/update-check`): no request in `off` mode or on a
    /// development build, the last successful answer while it is younger than 24 hours, otherwise
    /// one request (SV-08.2, SV-08.3, SV-08.7).
    pub async fn check_now(&self) -> Result<UpdateCheckStatus, AppError> {
        self.check(CachePolicy::SuccessOnly).await
    }

    /// The last result (`GET /api/instance/update-check`), which never makes a request.
    pub async fn last_result(&self) -> Result<UpdateCheckStatus, AppError> {
        let mode = self.mode().await?;
        if !self.may_ask(mode) {
            return Ok(self.status(mode, self.result_without_asking(mode)));
        }
        let last_outcome = self.state.last_outcome.lock().await.clone();
        Ok(self.status(mode, last_outcome.map(UpdateCheckResult::Checked)))
    }

    /// The daily check (SV-08.4, SV-08.7): only in `daily` mode, and one request at most every 24
    /// hours, after a failure too.
    pub async fn check_if_due(&self) -> Result<UpdateCheckStatus, AppError> {
        let mode = self.mode().await?;
        if mode != UpdateCheckMode::Daily {
            return self.last_result().await;
        }
        self.check(CachePolicy::AnyOutcome).await
    }

    async fn check(&self, cache_policy: CachePolicy) -> Result<UpdateCheckStatus, AppError> {
        let mode = self.mode().await?;
        if !self.may_ask(mode) {
            return Ok(self.status(mode, self.result_without_asking(mode)));
        }
        let mut last_outcome = self.state.last_outcome.lock().await;
        let now = self.clock.now();
        let cached_outcome = last_outcome.as_ref().filter(|outcome| {
            outcome.is_fresh_at(now)
                && (cache_policy == CachePolicy::AnyOutcome || outcome.answer.is_ok())
        });
        if let Some(outcome) = cached_outcome {
            let result = UpdateCheckResult::Checked(outcome.clone());
            return Ok(self.status(mode, Some(result)));
        }
        let answer = match self.release_source.fetch_releases().await {
            Ok(releases) => Ok(offer_for(&self.running_build, &releases)),
            Err(problem) => {
                tracing::warn!(%problem, "the update check failed");
                Err(problem)
            }
        };
        let outcome = CheckOutcome {
            checked_at: now,
            answer,
        };
        *last_outcome = Some(outcome.clone());
        Ok(self.status(mode, Some(UpdateCheckResult::Checked(outcome))))
    }

    /// The `update_check` instance setting.
    async fn mode(&self) -> Result<UpdateCheckMode, AppError> {
        Ok(self.instance_settings.read().await?.update_check)
    }

    /// Whether a check may ask the release source: never in `off` mode (SV-08.2) nor on a
    /// development build (SV-08.5).
    fn may_ask(&self, mode: UpdateCheckMode) -> bool {
        mode != UpdateCheckMode::Off && should_ask_github(&self.running_build)
    }

    /// The result when no request may be made: nothing in `off` mode and
    /// [`UpdateCheckResult::DevelopmentBuild`] on a development build.
    fn result_without_asking(&self, mode: UpdateCheckMode) -> Option<UpdateCheckResult> {
        if mode == UpdateCheckMode::Off {
            return None;
        }
        Some(UpdateCheckResult::DevelopmentBuild)
    }

    fn status(
        &self,
        mode: UpdateCheckMode,
        result: Option<UpdateCheckResult>,
    ) -> UpdateCheckStatus {
        UpdateCheckStatus {
            mode,
            running_build: self.running_build.clone(),
            install_method: self.install_method,
            result,
        }
    }
}
