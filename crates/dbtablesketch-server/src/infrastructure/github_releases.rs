//! The release source the binary runs with: GitHub's Releases API (SV-08.3). One unauthenticated
//! `GET` of the project's release list per check, over HTTPS with the operating system's CA roots
//! and `ring` as the TLS provider, inside [`REQUEST_TIMEOUT`], never retried (SV-08.7).

use std::time::Duration;

use async_trait::async_trait;
use http_body_util::{BodyExt, Empty, Limited};
use hyper::Request;
use hyper::body::Bytes;
use hyper::header::{ACCEPT, HeaderName, USER_AGENT};
use hyper_rustls::{HttpsConnector, HttpsConnectorBuilder};
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::TokioExecutor;
use serde::Deserialize;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::features::update_check::offer::PublishedRelease;
use crate::features::update_check::source::{
    RELEASES_PATH, REQUEST_TIMEOUT, ReleaseSource, ReleaseSourceProblem,
};

/// GitHub's API, the base URL `main` gives the adapter.
pub const GITHUB_API_URL: &str = "https://api.github.com";

/// The media type GitHub asks API clients to accept.
const GITHUB_MEDIA_TYPE: &str = "application/vnd.github+json";

/// The API version header and the version the adapter is written against.
const API_VERSION_HEADER: HeaderName = HeaderName::from_static("x-github-api-version");
const API_VERSION: &str = "2022-11-28";

/// The largest release list the adapter reads. One page of 30 releases with their notes is far
/// below it; a bigger answer is not a release list this project makes.
const MAX_ANSWER_BYTES: usize = 4 * 1024 * 1024;

/// The HTTP client: HTTPS for GitHub, and plain HTTP so tests can answer from a local listener.
type HttpsClient = Client<HttpsConnector<HttpConnector>, Empty<Bytes>>;

/// GitHub's Releases API as a [`ReleaseSource`].
pub struct GithubReleases {
    /// The client, `None` when the operating system has no CA roots to trust (logged once, and
    /// every check is then [`ReleaseSourceProblem::Unreachable`]).
    client: Option<HttpsClient>,
    /// The API's base URL without a trailing slash: [`GITHUB_API_URL`] in `main`, a local
    /// listener in tests. Code, never a setting (decision D3 of the update-check plan).
    base_url: String,
    /// The `User-Agent` header, `dbtablesketch/<version>`.
    user_agent: String,
    /// How long one request may take.
    request_timeout: Duration,
}

impl GithubReleases {
    /// The adapter for `base_url`, with [`REQUEST_TIMEOUT`].
    pub fn new(base_url: String, user_agent: String) -> Self {
        Self::with_request_timeout(base_url, user_agent, REQUEST_TIMEOUT)
    }

    /// The adapter with another request timeout, so a test of the timeout does not wait 10
    /// seconds.
    pub fn with_request_timeout(
        base_url: String,
        user_agent: String,
        request_timeout: Duration,
    ) -> Self {
        // rustls marks its ring provider deprecated (no post-quantum key exchange), but the other
        // provider, aws-lc-rs, carries an OpenSSL license the allow list does not take. The check
        // reads public release data, so classical key exchange is enough.
        #[allow(deprecated)]
        let tls_provider = rustls::crypto::ring::default_provider();
        let client = match HttpsConnectorBuilder::new().with_provider_and_native_roots(tls_provider)
        {
            Ok(connector_builder) => {
                let connector = connector_builder.https_or_http().enable_http1().build();
                Some(Client::builder(TokioExecutor::new()).build(connector))
            }
            Err(error) => {
                tracing::warn!(%error, "no CA roots found; the update check cannot reach GitHub");
                None
            }
        };
        Self {
            client,
            base_url,
            user_agent,
            request_timeout,
        }
    }

    /// The one request and its answer, without the timeout.
    async fn request_releases(
        &self,
        client: &HttpsClient,
    ) -> Result<Vec<PublishedRelease>, ReleaseSourceProblem> {
        let request = Request::get(format!("{}{RELEASES_PATH}", self.base_url))
            .header(USER_AGENT, &self.user_agent)
            .header(ACCEPT, GITHUB_MEDIA_TYPE)
            .header(API_VERSION_HEADER, API_VERSION)
            .body(Empty::new())
            .map_err(|error| {
                tracing::warn!(%error, "the release list request could not be built");
                ReleaseSourceProblem::Unreachable
            })?;
        let response = client
            .request(request)
            .await
            .map_err(|_| ReleaseSourceProblem::Unreachable)?;
        let status = response.status();
        if status != hyper::StatusCode::OK {
            return Err(ReleaseSourceProblem::Status(status.as_u16()));
        }
        let answer = Limited::new(response.into_body(), MAX_ANSWER_BYTES)
            .collect()
            .await
            .map_err(|error| {
                if error.is::<http_body_util::LengthLimitError>() {
                    ReleaseSourceProblem::InvalidAnswer
                } else {
                    ReleaseSourceProblem::Unreachable
                }
            })?
            .to_bytes();
        published_releases(&answer)
    }
}

#[async_trait]
impl ReleaseSource for GithubReleases {
    async fn fetch_releases(&self) -> Result<Vec<PublishedRelease>, ReleaseSourceProblem> {
        let Some(client) = &self.client else {
            return Err(ReleaseSourceProblem::Unreachable);
        };
        tokio::time::timeout(self.request_timeout, self.request_releases(client))
            .await
            .map_err(|_| ReleaseSourceProblem::TimedOut)?
    }
}

/// One release as GitHub's API answers it, with only the fields the check reads.
#[derive(Deserialize)]
struct GithubRelease {
    tag_name: Option<String>,
    draft: Option<bool>,
    published_at: Option<String>,
    body: Option<String>,
    html_url: Option<String>,
}

/// The release list in a 200 answer, in GitHub's order (newest first). A body that is not a JSON
/// array of releases is [`ReleaseSourceProblem::InvalidAnswer`]. A release without `tag_name` or
/// `html_url`, or with a `published_at` that is not RFC 3339, is skipped. A draft's `published_at`
/// is `null`, read as the Unix epoch: the offer rules never offer a draft.
fn published_releases(answer: &[u8]) -> Result<Vec<PublishedRelease>, ReleaseSourceProblem> {
    let github_releases: Vec<GithubRelease> =
        serde_json::from_slice(answer).map_err(|_| ReleaseSourceProblem::InvalidAnswer)?;
    Ok(github_releases
        .into_iter()
        .filter_map(published_release)
        .collect())
}

/// One GitHub release as a [`PublishedRelease`], `None` when it lacks what the check needs.
fn published_release(github_release: GithubRelease) -> Option<PublishedRelease> {
    let published_at = match github_release.published_at {
        Some(published_text) => OffsetDateTime::parse(&published_text, &Rfc3339).ok()?,
        None => OffsetDateTime::UNIX_EPOCH,
    };
    Some(PublishedRelease {
        version_tag: github_release.tag_name?,
        is_draft: github_release.draft.unwrap_or(false),
        published_at,
        notes: github_release.body.unwrap_or_default(),
        url: github_release.html_url?,
    })
}
