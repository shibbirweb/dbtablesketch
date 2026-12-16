//! The update check's wire format: what `GET` and `POST /api/instance/update-check` answer.

use serde::Serialize;

use super::offer::UpdateOffer;
use super::service::{UpdateCheckResult, UpdateCheckStatus};
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// The answer of both update check routes (SV-08.2, SV-08.3, SV-08.7).
#[derive(Debug, Serialize)]
pub struct UpdateCheckBody {
    /// `off`, `manual` or `daily`.
    pub mode: &'static str,
    /// The running version.
    pub running_version: String,
    /// `stable`, `beta` or `dev`.
    pub channel: &'static str,
    /// `docker` or `binary`, which picks the upgrade command (SV-08.6).
    pub install_method: &'static str,
    /// The result, `null` in `off` mode and before the first check.
    pub result: Option<UpdateCheckResultBody>,
}

/// One result, told apart by `kind`.
#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum UpdateCheckResultBody {
    /// A development build, which never asks (SV-08.5).
    DevelopmentBuild,
    /// No newer release.
    Latest {
        /// When the release list was read, RFC 3339.
        checked_at: String,
    },
    /// A newer release.
    NewerRelease {
        /// When the release list was read, RFC 3339.
        checked_at: String,
        /// The offered version.
        version: String,
        /// When it was published, RFC 3339.
        published_at: String,
        /// Its release notes, Markdown the page shows as text.
        notes: String,
        /// Its release page.
        url: String,
    },
    /// The release list could not be read (SV-08.7).
    Failed {
        /// When the attempt was made, RFC 3339.
        checked_at: String,
    },
}

impl UpdateCheckBody {
    /// The body for a status.
    pub fn from_status(status: UpdateCheckStatus) -> Result<Self, AppError> {
        let result = status
            .result
            .map(UpdateCheckResultBody::from_result)
            .transpose()?;
        Ok(Self {
            mode: status.mode.name(),
            running_version: status.running_build.version_text(),
            channel: status.running_build.channel.name(),
            install_method: status.install_method.name(),
            result,
        })
    }
}

impl UpdateCheckResultBody {
    fn from_result(result: UpdateCheckResult) -> Result<Self, AppError> {
        let UpdateCheckResult::Checked(outcome) = result else {
            return Ok(Self::DevelopmentBuild);
        };
        let checked_at = wire_time(outcome.checked_at)?;
        Ok(match outcome.answer {
            Err(_) => Self::Failed { checked_at },
            Ok(UpdateOffer::DevelopmentBuild) => Self::DevelopmentBuild,
            Ok(UpdateOffer::Latest) => Self::Latest { checked_at },
            Ok(UpdateOffer::NewerRelease(release)) => Self::NewerRelease {
                checked_at,
                version: release.version.to_string(),
                published_at: wire_time(release.published_at)?,
                notes: release.notes,
                url: release.url,
            },
        })
    }
}
