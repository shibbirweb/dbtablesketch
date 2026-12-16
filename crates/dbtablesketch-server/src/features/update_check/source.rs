//! The port the update check reads published releases from (SV-08.3). The adapter that asks
//! GitHub's Releases API lives in `infrastructure/github_releases.rs`; tests use a recording fake,
//! so no test ever reaches GitHub (decision D3 of the update-check plan).

use std::time::Duration;

use async_trait::async_trait;

use super::build::RunningBuild;
use super::offer::PublishedRelease;

/// The path of the project's release list on GitHub's API.
pub const RELEASES_PATH: &str = "/repos/shibbirweb/dbtablesketch/releases";

/// How long one request may take, connecting and reading the answer included (SV-08.3).
pub const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Why a release list could not be read. Every failure is one of these and the check is not
/// retried (SV-08.7).
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum ReleaseSourceProblem {
    /// The connection failed: no network, a name that does not resolve, a refused connection or a
    /// failed TLS handshake.
    #[error("the release source could not be reached")]
    Unreachable,
    /// No full answer came within [`REQUEST_TIMEOUT`].
    #[error("the release source did not answer in time")]
    TimedOut,
    /// The source answered a status other than 200 (403 and 429 included).
    #[error("the release source answered status {0}")]
    Status(u16),
    /// The source answered 200 with a body that is not a release list.
    #[error("the release source answered something other than a release list")]
    InvalidAnswer,
}

/// Where published releases come from.
#[async_trait]
pub trait ReleaseSource: Send + Sync {
    /// The published releases, newest first, from one request with no retry.
    async fn fetch_releases(&self) -> Result<Vec<PublishedRelease>, ReleaseSourceProblem>;
}

/// The `User-Agent` the server sends: `dbtablesketch/<version>` (SV-08.3), with the crate's version
/// as written when the running version does not parse as a release version.
pub fn user_agent(build: &RunningBuild) -> String {
    format!("dbtablesketch/{}", build.version_text())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::update_check::build::BuildChannel;
    use crate::features::update_check::offer::ReleaseVersion;

    // AC: SV-08.3
    #[test]
    fn user_agent_names_the_running_version() {
        let build = RunningBuild {
            version: Some("0.3.0-beta.2".parse::<ReleaseVersion>().expect("a version")),
            channel: BuildChannel::Beta,
            commit: None,
            release_tag: None,
        };

        assert_eq!(user_agent(&build), "dbtablesketch/0.3.0-beta.2");
    }

    // AC: SV-08.3
    #[test]
    fn user_agent_falls_back_to_the_crate_version() {
        let build = RunningBuild {
            version: None,
            channel: BuildChannel::Dev,
            commit: None,
            release_tag: None,
        };

        assert_eq!(
            user_agent(&build),
            format!("dbtablesketch/{}", env!("CARGO_PKG_VERSION"))
        );
    }
}
