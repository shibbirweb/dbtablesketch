//! The running build: its version and the channel it was built for (decision D2 of the
//! update-check plan). The channel comes from `DBTABLESKETCH_CHANNEL` at build time, the same
//! value as the app's `PUBLIC_APP_CHANNEL`, since pull requests and `develop` build with the
//! repository's version and the version alone cannot tell a release build from a development one.
//! The build's commit and release tag (`DBTABLESKETCH_COMMIT`, `DBTABLESKETCH_RELEASE_TAG`) give
//! the source link of the running version (SV-09.1, decision D2 of the source-code-link plan).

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

/// The repository the source links point into.
pub const REPOSITORY_URL: &str = "https://github.com/shibbirweb/dbtablesketch";

/// The build the server runs: its version (`None` when it does not parse as a release version),
/// its channel, and the commit and release tag it was built from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunningBuild {
    /// The running version, from `CARGO_PKG_VERSION`.
    pub version: Option<ReleaseVersion>,
    /// The channel the build was made for.
    pub channel: BuildChannel,
    /// The full commit hash the build was made from, `None` when unknown.
    pub commit: Option<String>,
    /// The release tag on the build's commit (`v<version>`), `None` for any other build.
    pub release_tag: Option<String>,
}

impl RunningBuild {
    /// The running version as the page shows it: the release version, or the crate's version as
    /// written when it does not parse as one.
    pub fn version_text(&self) -> String {
        match self.version {
            Some(version) => version.to_string(),
            None => env!("CARGO_PKG_VERSION").to_owned(),
        }
    }

    /// The source of the running version (SV-09.1, D2): the release tag's tree for a stable or
    /// beta build made from its own release tag, the commit's tree for any other build with a
    /// known commit, and the repository itself when the commit is unknown. The same three cases
    /// as the app's `sourceCodeLinkFor` (`apps/web/src/lib/source-code-link.ts`).
    pub fn source_code_link(&self) -> String {
        let version_tag = format!("v{}", self.version_text());
        let is_release_channel = matches!(self.channel, BuildChannel::Stable | BuildChannel::Beta);
        if is_release_channel && self.release_tag.as_deref() == Some(version_tag.as_str()) {
            return format!("{REPOSITORY_URL}/tree/{version_tag}");
        }
        match self
            .commit
            .as_deref()
            .filter(|commit| is_full_commit_hash(commit))
        {
            Some(commit) => format!("{REPOSITORY_URL}/tree/{commit}"),
            None => REPOSITORY_URL.to_owned(),
        }
    }
}

/// True for a full commit hash: 40 lowercase hexadecimal characters.
fn is_full_commit_hash(commit: &str) -> bool {
    commit.len() == 40
        && commit
            .chars()
            .all(|character| matches!(character, '0'..='9' | 'a'..='f'))
}

/// The build this binary is: `CARGO_PKG_VERSION`, `DBTABLESKETCH_CHANNEL`, `DBTABLESKETCH_COMMIT`
/// (kept only when it is a full commit hash) and `DBTABLESKETCH_RELEASE_TAG` (kept only when not
/// empty) as they were when it was compiled.
pub fn running_build() -> RunningBuild {
    RunningBuild {
        version: env!("CARGO_PKG_VERSION").parse().ok(),
        channel: BuildChannel::from_build_value(option_env!("DBTABLESKETCH_CHANNEL")),
        commit: option_env!("DBTABLESKETCH_COMMIT")
            .filter(|commit| is_full_commit_hash(commit))
            .map(str::to_owned),
        release_tag: option_env!("DBTABLESKETCH_RELEASE_TAG")
            .filter(|release_tag| !release_tag.is_empty())
            .map(str::to_owned),
    }
}

/// The environment variable the Docker image sets to `docker` (SV-08.6), read once at start.
pub const INSTALL_METHOD_VARIABLE: &str = "DBTABLESKETCH_INSTALL_METHOD";

/// How the server was installed, which picks the upgrade command the page shows (SV-08.6).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstallMethod {
    /// The Docker image: upgraded with `docker pull`.
    Docker,
    /// A binary from the release page, or a build from source.
    Binary,
}

impl InstallMethod {
    /// The install method `DBTABLESKETCH_INSTALL_METHOD` names: `docker`, or `Binary` for any
    /// other value and when it is not set.
    pub fn from_environment_value(install_method_value: Option<&str>) -> Self {
        match install_method_value {
            Some("docker") => Self::Docker,
            _ => Self::Binary,
        }
    }

    /// The install method's name in the API.
    pub fn name(self) -> &'static str {
        match self {
            Self::Docker => "docker",
            Self::Binary => "binary",
        }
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

    const BUILD_COMMIT: &str = "0123456789abcdef0123456789abcdef01234567";

    fn build_with(
        channel: BuildChannel,
        version_text: &str,
        commit: Option<&str>,
        release_tag: Option<&str>,
    ) -> RunningBuild {
        RunningBuild {
            version: version_text.parse().ok(),
            channel,
            commit: commit.map(str::to_owned),
            release_tag: release_tag.map(str::to_owned),
        }
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_stable_release_build_links_its_release_tag() {
        let build = build_with(
            BuildChannel::Stable,
            "1.2.0",
            Some(BUILD_COMMIT),
            Some("v1.2.0"),
        );
        assert_eq!(
            build.source_code_link(),
            "https://github.com/shibbirweb/dbtablesketch/tree/v1.2.0"
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_beta_release_build_links_its_release_tag() {
        let build = build_with(
            BuildChannel::Beta,
            "0.2.0-beta.1",
            Some(BUILD_COMMIT),
            Some("v0.2.0-beta.1"),
        );
        assert_eq!(
            build.source_code_link(),
            "https://github.com/shibbirweb/dbtablesketch/tree/v0.2.0-beta.1"
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_development_build_links_its_commit() {
        let build = build_with(BuildChannel::Dev, "0.2.0", Some(BUILD_COMMIT), None);
        assert_eq!(
            build.source_code_link(),
            format!("https://github.com/shibbirweb/dbtablesketch/tree/{BUILD_COMMIT}")
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_beta_build_without_its_release_tag_links_its_commit() {
        let build = build_with(BuildChannel::Beta, "0.2.0", Some(BUILD_COMMIT), None);
        assert_eq!(
            build.source_code_link(),
            format!("https://github.com/shibbirweb/dbtablesketch/tree/{BUILD_COMMIT}")
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_release_tag_for_another_version_links_the_commit() {
        let build = build_with(
            BuildChannel::Stable,
            "1.2.0",
            Some(BUILD_COMMIT),
            Some("v1.1.0"),
        );
        assert_eq!(
            build.source_code_link(),
            format!("https://github.com/shibbirweb/dbtablesketch/tree/{BUILD_COMMIT}")
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_a_build_without_a_known_commit_links_the_repository() {
        let without_commit = build_with(BuildChannel::Dev, "0.2.0", None, None);
        assert_eq!(
            without_commit.source_code_link(),
            "https://github.com/shibbirweb/dbtablesketch"
        );
        let unknown_commit = build_with(BuildChannel::Dev, "0.2.0", Some("unknown"), None);
        assert_eq!(
            unknown_commit.source_code_link(),
            "https://github.com/shibbirweb/dbtablesketch"
        );
    }

    // AC: SV-09.1
    #[test]
    fn sv_09_1_only_a_full_commit_hash_is_a_commit() {
        assert!(is_full_commit_hash(BUILD_COMMIT));
        assert!(!is_full_commit_hash("unknown"));
        assert!(!is_full_commit_hash("0123456"));
        assert!(!is_full_commit_hash(
            "0123456789ABCDEF0123456789ABCDEF01234567"
        ));
    }

    // AC: SV-08.6
    #[test]
    fn only_docker_names_the_docker_install() {
        assert_eq!(
            InstallMethod::from_environment_value(Some("docker")),
            InstallMethod::Docker
        );
        assert_eq!(
            InstallMethod::from_environment_value(Some("binary")),
            InstallMethod::Binary
        );
        assert_eq!(
            InstallMethod::from_environment_value(None),
            InstallMethod::Binary
        );
    }
}
