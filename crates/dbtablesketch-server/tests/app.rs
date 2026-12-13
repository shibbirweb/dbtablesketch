//! The embedded app (SV-01.1 to SV-01.3), served by the real router from the fixture build.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{
    ACCEPT_ENCODING, CACHE_CONTROL, CONTENT_ENCODING, CONTENT_TYPE, COOKIE, HeaderName, VARY,
};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::assets::{AppAssets, AppFile};
use dbtablesketch_server::build_router;
use dbtablesketch_server::routes::APP_NOT_BUILT_MESSAGE;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;

use common::{FakeSetupState, INDEX_MARKER, fixture_session_cookie, fixture_state_with};

const SCRIPT_PATH: &str = "/_app/immutable/entry/start.abc123.js";
const MODULE_PATH: &str = "/_app/immutable/assets/core_bg.abc123.wasm";

/// A server built before the app: no files at all.
struct NoAppBuild;

impl AppAssets for NoAppBuild {
    fn file(&self, _path: &str) -> Option<AppFile> {
        None
    }
}

async fn send(
    state: AppState,
    method: Method,
    path: &str,
    accept_encoding: Option<&str>,
) -> Response {
    // Signed in, so page paths answer the app's page (SV-04.14 sends signed-out visitors away).
    let mut request = Request::builder()
        .method(method)
        .uri(path)
        .header(COOKIE, fixture_session_cookie());
    if let Some(encodings) = accept_encoding {
        request = request.header(ACCEPT_ENCODING, encodings);
    }
    build_router(state)
        .oneshot(request.body(Body::empty()).expect("the request is valid"))
        .await
        .expect("the router always answers")
}

async fn send_get(path: &str) -> Response {
    send(common::fixture_state(), Method::GET, path, None).await
}

async fn body_text(response: Response) -> String {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    String::from_utf8_lossy(&bytes).into_owned()
}

fn header_text<'response>(response: &'response Response, name: &HeaderName) -> &'response str {
    response
        .headers()
        .get(name)
        .unwrap_or_else(|| panic!("the response has {name}"))
        .to_str()
        .expect("the header is text")
}

// AC: SV-01.1
#[tokio::test]
async fn the_root_answers_the_app_page_as_html() {
    let response = send_get("/").await;

    assert_eq!(response.status(), StatusCode::OK);
    assert!(header_text(&response, &CONTENT_TYPE).starts_with("text/html"));
    assert!(body_text(response).await.contains(INDEX_MARKER));
}

// AC: SV-01.2
#[tokio::test]
async fn page_paths_answer_the_app_page_and_missing_app_files_answer_404() {
    for path in ["/d/some-id", "/settings/account"] {
        let response = send_get(path).await;
        assert_eq!(response.status(), StatusCode::OK, "{path}");
        assert!(header_text(&response, &CONTENT_TYPE).starts_with("text/html"));
        assert!(body_text(response).await.contains(INDEX_MARKER), "{path}");
    }

    for path in ["/_app/immutable/missing.js", "/_app/version.json"] {
        let response = send_get(path).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
        assert!(!body_text(response).await.contains(INDEX_MARKER), "{path}");
    }

    let api_response = send_get("/api/missing").await;
    assert_eq!(api_response.status(), StatusCode::NOT_FOUND);
    assert!(header_text(&api_response, &CONTENT_TYPE).starts_with("application/json"));
    let api_body: Value =
        serde_json::from_str(&body_text(api_response).await).expect("the body is JSON");
    assert_eq!(api_body["error"]["code"], "not_found");

    let favicon_response = send_get("/favicon.svg").await;
    assert_eq!(favicon_response.status(), StatusCode::OK);
    assert_eq!(
        header_text(&favicon_response, &CONTENT_TYPE),
        "image/svg+xml"
    );
}

#[tokio::test]
async fn page_paths_answer_only_get_and_head() {
    let head_response = send(common::fixture_state(), Method::HEAD, "/d/some-id", None).await;
    assert_eq!(head_response.status(), StatusCode::OK);
    assert!(body_text(head_response).await.is_empty());

    let post_response = send(common::fixture_state(), Method::POST, "/d/some-id", None).await;
    assert_eq!(post_response.status(), StatusCode::METHOD_NOT_ALLOWED);
}

// AC: SV-01.3
#[tokio::test]
async fn app_files_carry_their_content_type() {
    let module_response = send_get(MODULE_PATH).await;
    assert_eq!(module_response.status(), StatusCode::OK);
    assert_eq!(
        header_text(&module_response, &CONTENT_TYPE),
        "application/wasm"
    );

    let script_response = send_get(SCRIPT_PATH).await;
    assert_eq!(script_response.status(), StatusCode::OK);
    assert_eq!(
        header_text(&script_response, &CONTENT_TYPE),
        "text/javascript"
    );
}

// AC: SV-01.3
#[tokio::test]
async fn hashed_files_are_cached_for_a_year_and_the_page_is_always_checked() {
    for path in [SCRIPT_PATH, MODULE_PATH] {
        let response = send_get(path).await;
        assert_eq!(
            header_text(&response, &CACHE_CONTROL),
            "public, max-age=31536000, immutable",
            "{path}"
        );
    }

    for path in ["/", "/index.html", "/d/some-id", "/favicon.svg"] {
        let response = send_get(path).await;
        assert_eq!(header_text(&response, &CACHE_CONTROL), "no-cache", "{path}");
    }
}

// AC: SV-01.3
#[tokio::test]
async fn files_are_compressed_with_gzip_or_brotli_when_asked() {
    for path in [SCRIPT_PATH, MODULE_PATH] {
        for encoding in ["gzip", "br"] {
            let response = send(common::fixture_state(), Method::GET, path, Some(encoding)).await;
            assert_eq!(response.status(), StatusCode::OK, "{path} {encoding}");
            assert_eq!(
                header_text(&response, &CONTENT_ENCODING),
                encoding,
                "{path}"
            );
            assert!(
                header_text(&response, &VARY).contains("accept-encoding"),
                "{path} {encoding}"
            );
            let compressed_body = response
                .into_body()
                .collect()
                .await
                .expect("the body is readable")
                .to_bytes();
            assert!(compressed_body.len() < 1024, "{path} {encoding}");
        }

        let plain_response = send_get(path).await;
        assert!(plain_response.headers().get(CONTENT_ENCODING).is_none());
        assert!(body_text(plain_response).await.len() > 1024, "{path}");
    }
}

// Decision D8: a server built without the app answers page paths 503 and its API as usual.
#[tokio::test]
async fn a_server_built_without_the_app_answers_pages_503() {
    let no_app_state = || AppState {
        assets: Arc::new(NoAppBuild),
        ..fixture_state_with(true, FakeSetupState::WithUser)
    };

    for path in ["/", "/d/some-id"] {
        let response = send(no_app_state(), Method::GET, path, None).await;
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE, "{path}");
        assert_eq!(body_text(response).await, APP_NOT_BUILT_MESSAGE);
    }

    let api_response = send(no_app_state(), Method::GET, "/api/missing", None).await;
    assert_eq!(api_response.status(), StatusCode::NOT_FOUND);
}
