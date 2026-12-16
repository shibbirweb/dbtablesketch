//! The source link the server answers in `GET /api/instance/public` (SV-09.3, D1), run on the
//! real router with the fixture state: the `DBTABLESKETCH_SOURCE_URL` setting when it is set, else
//! the running build's own source (SV-09.1).

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::update_check::build::RunningBuild;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;

use common::{fixture_state, stable_build};

/// The public instance answer's path.
const PUBLIC_PATH: &str = "/api/instance/public";

/// A full commit hash, as a build made in git takes it.
const BUILD_COMMIT: &str = "0123456789abcdef0123456789abcdef01234567";

/// `GET /api/instance/public`, signed out, and its `source_url`.
async fn answered_source_url(state: AppState) -> String {
    let request = Request::builder()
        .uri(PUBLIC_PATH)
        .body(Body::empty())
        .expect("the request is valid");
    let response = build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers");
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is read")
        .to_bytes();
    let body: Value = serde_json::from_slice(&bytes).expect("the body is JSON");
    body["source_url"]
        .as_str()
        .expect("the answer has source_url as text")
        .to_owned()
}

fn state_with_build(running_build: RunningBuild) -> AppState {
    AppState {
        running_build,
        ..fixture_state()
    }
}

// AC: SV-09.3
#[tokio::test]
async fn the_public_answer_gives_the_source_url_setting() {
    let release_build = RunningBuild {
        commit: Some(BUILD_COMMIT.to_owned()),
        release_tag: Some("v0.2.0".to_owned()),
        ..stable_build("0.2.0")
    };
    let state = state_with_build(release_build)
        .with_source_url(Some("https://git.example.com/fork".into()));
    assert_eq!(
        answered_source_url(state).await,
        "https://git.example.com/fork",
        "the setting wins over the build's own source"
    );
}

// AC: SV-09.3
#[tokio::test]
async fn without_the_setting_the_public_answer_gives_the_build_link() {
    let release_build = RunningBuild {
        commit: Some(BUILD_COMMIT.to_owned()),
        release_tag: Some("v0.2.0".to_owned()),
        ..stable_build("0.2.0")
    };
    assert_eq!(
        answered_source_url(state_with_build(release_build)).await,
        "https://github.com/shibbirweb/dbtablesketch/tree/v0.2.0",
        "a release build links its release tag"
    );

    let commit_build = RunningBuild {
        commit: Some(BUILD_COMMIT.to_owned()),
        ..stable_build("0.2.0")
    };
    assert_eq!(
        answered_source_url(state_with_build(commit_build)).await,
        format!("https://github.com/shibbirweb/dbtablesketch/tree/{BUILD_COMMIT}"),
        "a build with only a commit links that commit"
    );
}
