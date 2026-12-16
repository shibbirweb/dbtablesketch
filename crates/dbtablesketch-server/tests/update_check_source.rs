//! The GitHub release source (SV-08.3, SV-08.7) against a local listener that answers a canned
//! HTTP response, never GitHub: one unauthenticated `GET` of the release list with the server's
//! `User-Agent`, the answer mapped into releases, and every failure (no answer in time, a status
//! other than 200, a closed port, a body that is not a release list) as one problem with no retry.
//! The recording fake that later tests use in its place is checked here too.

mod common;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use common::{RecordingReleaseSource, published_release};
use dbtablesketch_server::features::update_check::build::running_build;
use dbtablesketch_server::features::update_check::offer::PublishedRelease;
use dbtablesketch_server::features::update_check::source::{
    RELEASES_PATH, ReleaseSource, ReleaseSourceProblem, user_agent,
};
use dbtablesketch_server::infrastructure::github_releases::GithubReleases;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::Mutex;

/// The timeout the tests give the adapter, so the timeout test does not wait 10 seconds.
const TEST_REQUEST_TIMEOUT: Duration = Duration::from_millis(300);

/// What the local listener saw: the requests it read, as text, and how many arrived.
#[derive(Default)]
struct ListenerRecord {
    requests: Mutex<Vec<String>>,
    request_count: AtomicUsize,
}

impl ListenerRecord {
    fn request_count(&self) -> usize {
        self.request_count.load(Ordering::SeqCst)
    }

    async fn only_request(&self) -> String {
        let requests = self.requests.lock().await;
        assert_eq!(requests.len(), 1, "exactly one request");
        requests[0].clone()
    }
}

/// How the local listener answers each request.
#[derive(Clone)]
enum ListenerAnswer {
    /// This status and body, then the connection closes.
    Response { status_line: String, body: String },
    /// Nothing: the connection stays open with no answer.
    Silence,
}

/// A status line and a JSON body.
fn response(status_line: &str, body: &str) -> ListenerAnswer {
    ListenerAnswer::Response {
        status_line: status_line.to_owned(),
        body: body.to_owned(),
    }
}

/// Reads one request's head (a `GET` has no body).
async fn read_request(stream: &mut TcpStream) -> String {
    let mut request = Vec::new();
    let mut buffer = [0_u8; 1024];
    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
        let read_count = stream
            .read(&mut buffer)
            .await
            .expect("the request can be read");
        if read_count == 0 {
            break;
        }
        request.extend_from_slice(&buffer[..read_count]);
    }
    String::from_utf8(request).expect("the request head is text")
}

/// A listener on a free loopback port that gives `answer` to every request. Returns the base URL
/// to point the adapter at and the record of what it saw.
async fn local_listener(answer: ListenerAnswer) -> (String, Arc<ListenerRecord>) {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("a loopback port");
    let base_url = format!("http://{}", listener.local_addr().expect("its address"));
    let record = Arc::new(ListenerRecord::default());
    let listener_record = Arc::clone(&record);
    tokio::spawn(async move {
        let mut silent_connections = Vec::new();
        loop {
            let Ok((mut stream, _)) = listener.accept().await else {
                return;
            };
            let request = read_request(&mut stream).await;
            listener_record.requests.lock().await.push(request);
            listener_record.request_count.fetch_add(1, Ordering::SeqCst);
            match &answer {
                ListenerAnswer::Response { status_line, body } => {
                    let response_text = format!(
                        "HTTP/1.1 {status_line}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                        body.len()
                    );
                    stream
                        .write_all(response_text.as_bytes())
                        .await
                        .expect("the response can be written");
                    stream.shutdown().await.ok();
                }
                ListenerAnswer::Silence => silent_connections.push(stream),
            }
        }
    });
    (base_url, record)
}

/// The adapter pointed at `base_url`, with the running build's `User-Agent`.
fn adapter(base_url: String) -> GithubReleases {
    GithubReleases::with_request_timeout(
        base_url,
        user_agent(&running_build()),
        TEST_REQUEST_TIMEOUT,
    )
}

/// The value of a header in a request head, matched without regard to case.
fn header_value(request: &str, header_name: &str) -> Option<String> {
    request.lines().skip(1).find_map(|line| {
        let (name, value) = line.split_once(':')?;
        name.trim()
            .eq_ignore_ascii_case(header_name)
            .then(|| value.trim().to_owned())
    })
}

/// A time written in RFC 3339.
fn utc(text: &str) -> OffsetDateTime {
    OffsetDateTime::parse(text, &Rfc3339).expect("an RFC 3339 time")
}

/// A release list as GitHub answers it: a stable release, a beta with no notes, a draft (no
/// publish date) and an entry without a page, which is skipped.
const RELEASE_LIST: &str = r###"[
  {
    "tag_name": "v0.3.0",
    "draft": false,
    "prerelease": false,
    "published_at": "2026-12-20T10:00:00Z",
    "body": "## Changes\n- Faster canvas",
    "html_url": "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.0"
  },
  {
    "tag_name": "v0.3.0-beta.2",
    "draft": false,
    "prerelease": true,
    "published_at": "2026-12-18T08:30:00Z",
    "body": null,
    "html_url": "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.0-beta.2"
  },
  {
    "tag_name": "v0.4.0",
    "draft": true,
    "prerelease": false,
    "published_at": null,
    "body": "Not out yet",
    "html_url": "https://github.com/shibbirweb/dbtablesketch/releases/tag/untagged-1"
  },
  {
    "tag_name": "v0.2.9",
    "draft": false,
    "prerelease": false,
    "published_at": "2026-12-01T00:00:00Z",
    "body": "No page"
  }
]"###;

// AC: SV-08.3
#[tokio::test]
async fn one_unauthenticated_get_of_the_release_list_with_the_server_user_agent() {
    let (base_url, record) = local_listener(response("200 OK", "[]")).await;

    let releases = adapter(base_url).fetch_releases().await;

    assert_eq!(releases, Ok(Vec::new()));
    let request = record.only_request().await;
    let request_line = request.lines().next().expect("a request line");
    assert_eq!(request_line, format!("GET {RELEASES_PATH} HTTP/1.1"));
    assert_eq!(RELEASES_PATH, "/repos/shibbirweb/dbtablesketch/releases");
    assert_eq!(
        header_value(&request, "user-agent"),
        Some(format!("dbtablesketch/{}", env!("CARGO_PKG_VERSION")))
    );
    assert_eq!(
        header_value(&request, "accept"),
        Some("application/vnd.github+json".to_owned())
    );
    assert_eq!(header_value(&request, "authorization"), None);
    assert_eq!(header_value(&request, "cookie"), None);
}

// AC: SV-08.3
#[tokio::test]
async fn a_release_list_maps_into_published_releases() {
    let (base_url, record) = local_listener(response("200 OK", RELEASE_LIST)).await;

    let releases = adapter(base_url).fetch_releases().await;

    assert_eq!(
        releases,
        Ok(vec![
            PublishedRelease {
                version_tag: "v0.3.0".to_owned(),
                is_draft: false,
                published_at: utc("2026-12-20T10:00:00Z"),
                notes: "## Changes\n- Faster canvas".to_owned(),
                url: "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.0".to_owned(),
            },
            PublishedRelease {
                version_tag: "v0.3.0-beta.2".to_owned(),
                is_draft: false,
                published_at: utc("2026-12-18T08:30:00Z"),
                notes: String::new(),
                url: "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.0-beta.2"
                    .to_owned(),
            },
            PublishedRelease {
                version_tag: "v0.4.0".to_owned(),
                is_draft: true,
                published_at: OffsetDateTime::UNIX_EPOCH,
                notes: "Not out yet".to_owned(),
                url: "https://github.com/shibbirweb/dbtablesketch/releases/tag/untagged-1"
                    .to_owned(),
            },
        ])
    );
    assert_eq!(record.request_count(), 1);
}

// AC: SV-08.3
#[tokio::test]
async fn no_answer_within_the_timeout_is_timed_out() {
    let (base_url, record) = local_listener(ListenerAnswer::Silence).await;

    let releases = adapter(base_url).fetch_releases().await;

    assert_eq!(releases, Err(ReleaseSourceProblem::TimedOut));
    assert_eq!(record.request_count(), 1);
}

// AC: SV-08.7
#[tokio::test]
async fn a_rate_limit_or_server_error_is_its_status_with_no_retry() {
    for (status_line, status_code) in [
        ("403 Forbidden", 403),
        ("429 Too Many Requests", 429),
        ("500 Internal Server Error", 500),
    ] {
        let (base_url, record) = local_listener(response(
            status_line,
            r#"{"message":"API rate limit exceeded"}"#,
        ))
        .await;

        let releases = adapter(base_url).fetch_releases().await;

        assert_eq!(
            releases,
            Err(ReleaseSourceProblem::Status(status_code)),
            "{status_line}"
        );
        assert_eq!(record.request_count(), 1, "{status_line}");
    }
}

// AC: SV-08.7
#[tokio::test]
async fn a_closed_port_is_unreachable() {
    let closed_listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("a loopback port");
    let base_url = format!(
        "http://{}",
        closed_listener.local_addr().expect("its address")
    );
    drop(closed_listener);
    // The real timeout: Windows retries a refused connection for about 2 seconds before it fails,
    // longer than the short timeout the other tests use.
    let release_source = GithubReleases::new(base_url, user_agent(&running_build()));

    let releases = release_source.fetch_releases().await;

    assert_eq!(releases, Err(ReleaseSourceProblem::Unreachable));
}

// AC: SV-08.7
#[tokio::test]
async fn a_body_that_is_not_a_release_list_is_an_invalid_answer() {
    for body in ["not json", "{}", r#"["v0.3.0"]"#] {
        let (base_url, record) = local_listener(response("200 OK", body)).await;

        let releases = adapter(base_url).fetch_releases().await;

        assert_eq!(releases, Err(ReleaseSourceProblem::InvalidAnswer), "{body}");
        assert_eq!(record.request_count(), 1, "{body}");
    }
}

// AC: SV-08.7
#[tokio::test]
async fn the_recording_fake_counts_requests_and_repeats_its_last_answer() {
    let release_source = RecordingReleaseSource::answering_in_order(vec![
        Err(ReleaseSourceProblem::Status(429)),
        Ok(vec![published_release("v0.2.1")]),
    ]);

    assert_eq!(
        release_source.fetch_releases().await,
        Err(ReleaseSourceProblem::Status(429))
    );
    assert_eq!(
        release_source.fetch_releases().await,
        Ok(vec![published_release("v0.2.1")])
    );
    assert_eq!(
        release_source.fetch_releases().await,
        Ok(vec![published_release("v0.2.1")])
    );
    assert_eq!(release_source.request_count(), 3);
}
