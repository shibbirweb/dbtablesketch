//! The offer rules (SV-08.5): which release, if any, a check offers the running build. Pure: they
//! take the build and the published releases and return the answer, with no I/O.
//!
//! Release versions are `x.y.z` (stable) and `x.y.z-beta.N` (beta), tagged `v<version>` on
//! GitHub, as `scripts/version.ts` and `scripts/release/` make them. The two forms are parsed by
//! hand rather than with a version crate. A tag in any other form is ignored, never an error.

use std::cmp::Ordering;
use std::fmt;
use std::str::FromStr;

use time::OffsetDateTime;

use super::build::{BuildChannel, RunningBuild};

/// A release version: `major.minor.patch`, with a beta number on a beta release.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct ReleaseVersion {
    /// The major number.
    pub major: u64,
    /// The minor number.
    pub minor: u64,
    /// The patch number.
    pub patch: u64,
    /// The beta number of `x.y.z-beta.N`, `None` on a stable release.
    pub beta: Option<u64>,
}

impl ReleaseVersion {
    /// Whether this is a stable release (no beta number).
    pub fn is_stable(&self) -> bool {
        self.beta.is_none()
    }
}

/// Semantic versioning order: a beta comes before the stable release of the same number, and beta
/// numbers compare as numbers (`beta.2 < beta.10`).
impl Ord for ReleaseVersion {
    fn cmp(&self, other: &Self) -> Ordering {
        (self.major, self.minor, self.patch)
            .cmp(&(other.major, other.minor, other.patch))
            .then_with(|| match (self.beta, other.beta) {
                (None, None) => Ordering::Equal,
                (None, Some(_)) => Ordering::Greater,
                (Some(_), None) => Ordering::Less,
                (Some(own_beta), Some(other_beta)) => own_beta.cmp(&other_beta),
            })
    }
}

impl PartialOrd for ReleaseVersion {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl fmt::Display for ReleaseVersion {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}.{}.{}", self.major, self.minor, self.patch)?;
        if let Some(beta) = self.beta {
            write!(formatter, "-beta.{beta}")?;
        }
        Ok(())
    }
}

/// A text that is not a release version (`x.y.z` or `x.y.z-beta.N`, with or without a leading
/// `v`).
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("not a release version")]
pub struct NotAReleaseVersion;

/// One number of a version: ASCII digits only, so `+1` or an empty part never parse.
fn version_number(text: &str) -> Result<u64, NotAReleaseVersion> {
    if text.is_empty() || !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err(NotAReleaseVersion);
    }
    text.parse().map_err(|_| NotAReleaseVersion)
}

impl FromStr for ReleaseVersion {
    type Err = NotAReleaseVersion;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let version_text = text.strip_prefix('v').unwrap_or(text);
        let (core_text, beta) = match version_text.split_once('-') {
            Some((core_text, prerelease_text)) => {
                let beta_text = prerelease_text
                    .strip_prefix("beta.")
                    .ok_or(NotAReleaseVersion)?;
                (core_text, Some(version_number(beta_text)?))
            }
            None => (version_text, None),
        };
        let mut numbers = core_text.split('.');
        let (Some(major), Some(minor), Some(patch), None) = (
            numbers.next(),
            numbers.next(),
            numbers.next(),
            numbers.next(),
        ) else {
            return Err(NotAReleaseVersion);
        };
        Ok(Self {
            major: version_number(major)?,
            minor: version_number(minor)?,
            patch: version_number(patch)?,
            beta,
        })
    }
}

/// A release as the release source lists it (part 2 maps GitHub's JSON into it).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PublishedRelease {
    /// The release's tag, `v<version>` for the project's own releases.
    pub version_tag: String,
    /// Whether the release is a draft, which is never offered.
    pub is_draft: bool,
    /// When the release was published.
    pub published_at: OffsetDateTime,
    /// The release notes, as Markdown text.
    pub notes: String,
    /// The release's page.
    pub url: String,
}

/// The release a check offers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OfferedRelease {
    /// The offered version.
    pub version: ReleaseVersion,
    /// When it was published.
    pub published_at: OffsetDateTime,
    /// Its release notes, as Markdown text.
    pub notes: String,
    /// Its release page.
    pub url: String,
}

/// What a check answers. The page words it (part 5); the server only answers the kind.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UpdateOffer {
    /// A newer release the build may move to.
    NewerRelease(OfferedRelease),
    /// No newer release: "You are on the latest version".
    Latest,
    /// A development build, which never asks: "Update check works on release builds".
    DevelopmentBuild,
}

/// Whether a check for this build asks GitHub at all: never for a development build, nor for a
/// build whose own version does not parse (it could not compare an answer).
pub fn should_ask_github(build: &RunningBuild) -> bool {
    build.channel != BuildChannel::Dev && build.version.is_some()
}

/// The offer for a build, given the published releases: drafts and tags that are not release
/// versions are skipped, a stable build considers only stable releases and a beta build both, and
/// the newest of them is offered when it is newer than the running version.
pub fn offer_for(build: &RunningBuild, releases: &[PublishedRelease]) -> UpdateOffer {
    let Some(running_version) = build.version.filter(|_| should_ask_github(build)) else {
        return UpdateOffer::DevelopmentBuild;
    };
    let newest_candidate = releases
        .iter()
        .filter(|release| !release.is_draft)
        .filter_map(|release| {
            let version = release.version_tag.parse::<ReleaseVersion>().ok()?;
            Some((version, release))
        })
        .filter(|(version, _)| build.channel == BuildChannel::Beta || version.is_stable())
        .max_by_key(|(version, _)| *version);
    match newest_candidate {
        Some((version, release)) if version > running_version => {
            UpdateOffer::NewerRelease(OfferedRelease {
                version,
                published_at: release.published_at,
                notes: release.notes.clone(),
                url: release.url.clone(),
            })
        }
        _ => UpdateOffer::Latest,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn version(text: &str) -> ReleaseVersion {
        text.parse().expect("a release version")
    }

    fn build_on(channel: BuildChannel, version_text: &str) -> RunningBuild {
        RunningBuild {
            version: Some(version(version_text)),
            channel,
            commit: None,
            release_tag: None,
        }
    }

    fn release(version_tag: &str) -> PublishedRelease {
        PublishedRelease {
            version_tag: version_tag.to_owned(),
            is_draft: false,
            published_at: OffsetDateTime::UNIX_EPOCH,
            notes: format!("Notes for {version_tag}"),
            url: format!("https://github.com/shibbirweb/dbtablesketch/releases/tag/{version_tag}"),
        }
    }

    fn draft(version_tag: &str) -> PublishedRelease {
        PublishedRelease {
            is_draft: true,
            ..release(version_tag)
        }
    }

    fn offered_version(offer: &UpdateOffer) -> Option<String> {
        match offer {
            UpdateOffer::NewerRelease(offered) => Some(offered.version.to_string()),
            UpdateOffer::Latest | UpdateOffer::DevelopmentBuild => None,
        }
    }

    // AC: SV-08.5
    #[test]
    fn a_stable_install_is_offered_the_newest_newer_stable_release() {
        let offer = offer_for(
            &build_on(BuildChannel::Stable, "0.2.0"),
            &[release("v0.3.0-beta.1"), release("v0.2.1")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.2.1"));
    }

    // AC: SV-08.5
    #[test]
    fn a_beta_install_is_offered_the_newest_newer_beta_or_stable_release() {
        let offer = offer_for(
            &build_on(BuildChannel::Beta, "0.3.0-beta.1"),
            &[release("v0.3.0-beta.2"), release("v0.2.1")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.3.0-beta.2"));
    }

    // AC: SV-08.5
    #[test]
    fn a_beta_install_is_offered_the_stable_release_of_its_number() {
        let offer = offer_for(
            &build_on(BuildChannel::Beta, "0.3.0-beta.2"),
            &[release("v0.3.0")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.3.0"));
    }

    // AC: SV-08.5
    #[test]
    fn the_newest_version_is_offered_nothing() {
        let releases = [
            release("v0.3.0"),
            release("v0.3.0-beta.2"),
            release("v0.2.1"),
        ];
        assert_eq!(
            offer_for(&build_on(BuildChannel::Stable, "0.3.0"), &releases),
            UpdateOffer::Latest
        );
        assert_eq!(
            offer_for(&build_on(BuildChannel::Beta, "0.3.0"), &releases),
            UpdateOffer::Latest
        );
    }

    // AC: SV-08.5
    #[test]
    fn the_offer_carries_the_release_date_notes_and_link() {
        let published_at =
            OffsetDateTime::from_unix_timestamp(1_800_000_000).expect("a valid timestamp");
        let newer_release = PublishedRelease {
            published_at,
            ..release("v0.2.1")
        };
        let offer = offer_for(
            &build_on(BuildChannel::Stable, "0.2.0"),
            std::slice::from_ref(&newer_release),
        );
        assert_eq!(
            offer,
            UpdateOffer::NewerRelease(OfferedRelease {
                version: version("0.2.1"),
                published_at,
                notes: newer_release.notes,
                url: newer_release.url,
            })
        );
    }

    // AC: SV-08.5
    #[test]
    fn a_draft_is_never_offered() {
        let offer = offer_for(
            &build_on(BuildChannel::Beta, "0.2.0"),
            &[draft("v9.0.0"), release("v0.2.1")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.2.1"));
        assert_eq!(
            offer_for(&build_on(BuildChannel::Stable, "0.2.0"), &[draft("v9.0.0")]),
            UpdateOffer::Latest
        );
    }

    // AC: SV-08.5
    #[test]
    fn a_stable_install_with_only_a_newer_beta_is_on_the_latest_version() {
        let offer = offer_for(
            &build_on(BuildChannel::Stable, "0.2.0"),
            &[release("v0.3.0-beta.1"), release("v0.2.0")],
        );
        assert_eq!(offer, UpdateOffer::Latest);
    }

    // AC: SV-08.5
    #[test]
    fn beta_numbers_compare_as_numbers() {
        assert!(version("0.3.0-beta.2") < version("0.3.0-beta.10"));
        assert!(version("0.3.0-beta.10") < version("0.3.0"));
        assert!(version("0.2.9") < version("0.3.0-beta.1"));
        let offer = offer_for(
            &build_on(BuildChannel::Beta, "0.3.0-beta.2"),
            &[release("v0.3.0-beta.10"), release("v0.3.0-beta.9")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.3.0-beta.10"));
    }

    // AC: SV-08.5
    #[test]
    fn a_tag_that_is_not_a_release_version_is_ignored() {
        for tag in [
            "nightly",
            "v1.0",
            "v1.0.0.0",
            "v1.0.0-rc.1",
            "v1.0.0-beta",
            "v1.0.0-beta.x",
            "v+1.0.0",
            "",
        ] {
            assert_eq!(
                tag.parse::<ReleaseVersion>(),
                Err(NotAReleaseVersion),
                "{tag}"
            );
        }
        let offer = offer_for(
            &build_on(BuildChannel::Stable, "0.2.0"),
            &[release("nightly"), release("v9.0.0-rc.1"), release("0.2.1")],
        );
        assert_eq!(offered_version(&offer).as_deref(), Some("0.2.1"));
    }

    // AC: SV-08.5
    #[test]
    fn a_development_build_never_asks_and_gets_no_offer() {
        let development_build = build_on(BuildChannel::Dev, "0.2.0");
        assert!(!should_ask_github(&development_build));
        assert_eq!(
            offer_for(&development_build, &[release("v9.0.0")]),
            UpdateOffer::DevelopmentBuild
        );
        assert!(should_ask_github(&build_on(BuildChannel::Stable, "0.2.0")));
        assert!(should_ask_github(&build_on(
            BuildChannel::Beta,
            "0.2.0-beta.1"
        )));
    }

    // AC: SV-08.5
    #[test]
    fn a_build_without_a_release_version_never_asks() {
        let unversioned_build = RunningBuild {
            version: None,
            channel: BuildChannel::Stable,
            commit: None,
            release_tag: None,
        };
        assert!(!should_ask_github(&unversioned_build));
        assert_eq!(
            offer_for(&unversioned_build, &[release("v9.0.0")]),
            UpdateOffer::DevelopmentBuild
        );
    }

    #[test]
    fn a_version_prints_as_it_is_tagged_without_the_v() {
        assert_eq!(version("v0.3.0-beta.2").to_string(), "0.3.0-beta.2");
        assert_eq!(version("1.2.3").to_string(), "1.2.3");
    }
}
