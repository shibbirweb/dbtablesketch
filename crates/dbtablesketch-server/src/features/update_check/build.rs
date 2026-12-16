//! The running build: its version and the channel it was built for (decision D2 of the
//! update-check plan). The channel comes from `DBTABLESKETCH_CHANNEL` at build time, the same
//! value as the app's `PUBLIC_APP_CHANNEL`, since pull requests and `develop` build with the
//! repository's version and the version alone cannot tell a release build from a development one.

use super::offer::ReleaseVersion;

/// The channel a build was made for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BuildChannel {
    /// A stable release build: offered only stable releases.
    Stable,
    /// A beta release build: offered beta and stable releases.
    Beta,
    /// A development build (`dev`, `edge` or no channel set): never asks GitHub (SV-08.5).
    Dev,
}

impl BuildChannel {
    /// The channel a build names: `stable` and `beta`; anything else, `edge` and none are `Dev`.
    pub fn from_build_value(channel_value: Option<&str>) -> Self {
        match channel_value {
            Some("stable") => Self::Stable,
            Some("beta") => Self::Beta,
            _ => Self::Dev,
        }
    }

    /// The channel's name, as the app's `PUBLIC_APP_CHANNEL` spells it.
    pub fn name(self) -> &'static str {
        match self {
            Self::Stable => "stable",
            Self::Beta => "beta",
            Self::Dev => "dev",
        }
    }
}

/// The build the server runs: its version (`None` when it does not parse as a release version)
/// and its channel.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunningBuild {
    /// The running version, from `CARGO_PKG_VERSION`.
    pub version: Option<ReleaseVersion>,
    /// The channel the build was made for.
    pub channel: BuildChannel,
}

/// The build this binary is: `CARGO_PKG_VERSION` and `DBTABLESKETCH_CHANNEL` as they were when it
/// was compiled.
pub fn running_build() -> RunningBuild {
    RunningBuild {
        version: env!("CARGO_PKG_VERSION").parse().ok(),
        channel: BuildChannel::from_build_value(option_env!("DBTABLESKETCH_CHANNEL")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: SV-08.5
    #[test]
    fn only_stable_and_beta_are_release_channels() {
        assert_eq!(
            BuildChannel::from_build_value(Some("stable")),
            BuildChannel::Stable
        );
        assert_eq!(
            BuildChannel::from_build_value(Some("beta")),
            BuildChannel::Beta
        );
        assert_eq!(
            BuildChannel::from_build_value(Some("edge")),
            BuildChannel::Dev
        );
        assert_eq!(
            BuildChannel::from_build_value(Some("dev")),
            BuildChannel::Dev
        );
        assert_eq!(BuildChannel::from_build_value(None), BuildChannel::Dev);
    }

    // AC: SV-08.5
    #[test]
    fn the_running_build_reads_the_package_version() {
        let build = running_build();
        assert_eq!(
            build.version,
            env!("CARGO_PKG_VERSION").parse::<ReleaseVersion>().ok()
        );
    }
}
