//! The guards (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14): setup first, the setup token,
//! signed-out visitors sent to sign in, and no unsafe request from another site, over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set). The startup warning of SV-03.6 is in `binary.rs`, which starts
//! the binary. No assertion message prints a token.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, HOST, LOCATION, ORIGIN, SET_COOKIE};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::setup_service::SetupToken;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, INDEX_MARKER, TestDatabase, test_database,
    test_setup_token, valid_password,
};

/// The address the requests name in `Host`, as a browser on the same machine would.
const LOCAL_HOST: &str = "localhost:8080";

/// The origin of a page served from [`LOCAL_HOST`].
const LOCAL_ORIGIN: &str = "http://localhost:8080";

/// The public URL the tests that set one use.
const PUBLIC_URL: &str = "https://sketch.example.com";

/// Another site's origin.
const FOREIGN_ORIGIN: &str = "https://attacker.example.net";

/// The `Sec-Fetch-Site` header's name.
const SEC_FETCH_SITE: &str = "sec-fetch-site";

/// The API routes that need a signed-in user (SV-04.14). A new route that takes `CurrentUser`
/// joins this list.
const SIGNED_IN_API_ROUTES: [(&str, &str); 6] = [
    ("GET", "/api/auth/session"),
    ("POST", "/api/auth/sign-out-everywhere"),
    ("POST", "/api/diagrams/some-diagram/versions"),
    ("GET", "/api/diagrams/some-diagram/versions"),
    ("GET", "/api/diagrams/some-diagram/versions/some-version"),
    ("DELETE", "/api/diagrams/some-diagram/versions/some-version"),
];

/// A server over a fresh app database, with a fixed clock, the counting hasher, and the public URL
/// and setup token the test gives it.
struct TestServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
    public_url: Option<String>,
    setup_token: Option<String>,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        let database = test_database(&format!("guards-{test_name}")).await;
        Self {
            database,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            public_url: None,
            setup_token: None,
        }
    }

    fn with_public_url(self, public_url: &str) -> Self {
        Self {
            public_url: Some(public_url.to_owned()),
            ..self
        }
    }

    fn with_setup_token(self, setup_token: &str) -> Self {
        Self {
            setup_token: Some(setup_token.to_owned()),
            ..self
        }
    }

    /// The state over this server's database, as the binary builds it.
    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            ..self
                .database
                .state()
                .with_public_url(self.public_url.clone())
                .with_setup_token(self.setup_token.as_deref().map(SetupToken::new))
        }
    }

    /// Sends a request with the given headers and, when there is one, a JSON body.
    async fn send(
        &self,
        method: &str,
        path: &str,
        body: Option<Value>,
        headers: &[(&str, &str)],
    ) -> Response {
        let mut request = Request::builder().method(method).uri(path);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        let request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string())),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        build_router(self.state())
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    /// Sets the instance up with a valid admin and answers the session cookie's token.
    async fn set_up_admin(&self) -> String {
        let response = self
            .send(
                "POST",
                "/api/setup",
                Some(setup_body(self.setup_token.as_deref())),
                &[],
            )
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
        session_token(&response)
    }

    async fn user_count(&self) -> i64 {
        self.database.count("SELECT COUNT(*) FROM users", &[]).await
    }

    async fn session_count(&self) -> i64 {
        self.database
            .count("SELECT COUNT(*) FROM sessions", &[])
            .await
    }
}

/// A valid setup body, with the setup token when one is given.
fn setup_body(setup_token: Option<&str>) -> Value {
    let mut body = json!({
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "password": valid_password(),
    });
    if let Some(setup_token) = setup_token {
        body["setup_token"] = json!(setup_token);
    }
    body
}

fn sign_in_body() -> Value {
    json!({ "email": "ada@example.com", "password": valid_password() })
}

/// The token of the response's session cookie.
fn session_token(response: &Response) -> String {
    let set_cookie = response
        .headers()
        .get(SET_COOKIE)
        .expect("the answer sets the session cookie")
        .to_str()
        .expect("the cookie is text");
    set_cookie
        .split(';')
        .next()
        .and_then(|pair| pair.split_once('='))
        .map(|(_, token)| token.to_owned())
        .expect("the cookie has a value")
}

fn cookie_header(session_token: &str) -> String {
    format!("dbtablesketch_session={session_token}")
}

async fn body_text(response: Response) -> String {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    String::from_utf8(bytes.to_vec()).expect("the body is text")
}

async fn error_code(response: Response) -> String {
    let body: Value = serde_json::from_str(&body_text(response).await).expect("the body is JSON");
    body["error"]["code"]
        .as_str()
        .expect("the body has an error code")
        .to_owned()
}

async fn assert_error(response: Response, status: StatusCode, code: &str, what: &str) {
    assert_eq!(response.status(), status, "{what}");
    assert_eq!(error_code(response).await, code, "{what}");
}

fn location(response: &Response) -> &str {
    response.headers()[LOCATION]
        .to_str()
        .expect("the location is text")
}

// AC: SV-03.1
#[tokio::test]
async fn before_setup_every_api_path_but_health_and_setup_answers_setup_required() {
    let server = TestServer::start("setup-required").await;

    let waiting_requests = [
        ("GET", "/api/auth/session", None),
        ("POST", "/api/auth/sign-in", Some(sign_in_body())),
        ("POST", "/api/auth/sign-out", None),
        ("GET", "/api/missing", None),
        ("DELETE", "/api/missing", None),
    ];
    for (method, path, body) in waiting_requests {
        let response = server.send(method, path, body, &[]).await;
        assert_error(
            response,
            StatusCode::CONFLICT,
            "setup_required",
            &format!("{method} {path}"),
        )
        .await;
    }
    assert_eq!(server.session_count().await, 0);

    let health_response = server.send("GET", "/api/health", None, &[]).await;
    assert_eq!(health_response.status(), StatusCode::OK);
    let status_response = server.send("GET", "/api/setup", None, &[]).await;
    assert_eq!(status_response.status(), StatusCode::OK);
    server.set_up_admin().await;

    // Once set up, the same paths reach their handlers.
    let session_response = server.send("GET", "/api/auth/session", None, &[]).await;
    assert_error(
        session_response,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "after setup",
    )
    .await;
    let missing_response = server.send("GET", "/api/missing", None, &[]).await;
    assert_error(
        missing_response,
        StatusCode::NOT_FOUND,
        "not_found",
        "after setup",
    )
    .await;
}

// AC: SV-03.4
#[tokio::test]
async fn after_setup_setup_answers_already_set_up_and_its_page_redirects() {
    let server = TestServer::start("already-set-up").await;
    let session_token = server.set_up_admin().await;

    let second_setup = json!({
        "name": "Grace Hopper",
        "email": "grace@example.com",
        "password": valid_password(),
    });
    let setup_response = server
        .send("POST", "/api/setup", Some(second_setup), &[])
        .await;
    assert_error(
        setup_response,
        StatusCode::CONFLICT,
        "already_set_up",
        "a second setup",
    )
    .await;
    assert_eq!(
        server.user_count().await,
        1,
        "the second setup changed nothing"
    );
    let status_response = server.send("GET", "/api/setup", None, &[]).await;
    assert_error(
        status_response,
        StatusCode::CONFLICT,
        "already_set_up",
        "GET /api/setup",
    )
    .await;

    let signed_out_response = server.send("GET", "/setup", None, &[]).await;
    assert_eq!(signed_out_response.status(), StatusCode::SEE_OTHER);
    assert_eq!(location(&signed_out_response), "/login");

    let cookie = cookie_header(&session_token);
    let signed_in_response = server
        .send("GET", "/setup", None, &[(COOKIE.as_str(), &cookie)])
        .await;
    assert_eq!(signed_in_response.status(), StatusCode::SEE_OTHER);
    assert_eq!(location(&signed_in_response), "/");
}

// AC: SV-03.6
#[tokio::test]
async fn with_a_setup_token_setup_needs_the_same_token() {
    let setup_token = test_setup_token("setup-token-");
    let server = TestServer::start("setup-token")
        .await
        .with_setup_token(&setup_token);

    let status_response = server.send("GET", "/api/setup", None, &[]).await;
    assert_eq!(status_response.status(), StatusCode::OK);
    let status_body: Value =
        serde_json::from_str(&body_text(status_response).await).expect("the body is JSON");
    assert_eq!(status_body, json!({ "token_required": true }));

    let wrong_token = test_setup_token("wrong-token-");
    let shorter_token = setup_token[..setup_token.len() - 1].to_owned();
    for (what, given_token) in [
        ("no token", None),
        ("an empty token", Some(String::new())),
        ("a wrong token", Some(wrong_token)),
        ("the token less its last character", Some(shorter_token)),
    ] {
        let response = server
            .send(
                "POST",
                "/api/setup",
                Some(setup_body(given_token.as_deref())),
                &[],
            )
            .await;
        assert!(response.headers().get(SET_COOKIE).is_none(), "{what}");
        assert_eq!(response.status(), StatusCode::FORBIDDEN, "{what}");
        let body = body_text(response).await;
        assert!(body.contains("\"setup_token_invalid\""), "{what}");
        assert!(
            !body.contains(&setup_token),
            "{what}: the answer holds no token"
        );
        assert_eq!(server.user_count().await, 0, "{what}: no user is created");
    }

    let response = server
        .send(
            "POST",
            "/api/setup",
            Some(setup_body(Some(&setup_token))),
            &[],
        )
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
    assert!(!body_text(response).await.contains(&setup_token));
    assert_eq!(server.user_count().await, 1);
}

// AC: SV-03.6
#[tokio::test]
async fn without_a_setup_token_setup_needs_none() {
    let server = TestServer::start("no-setup-token").await;

    let status_response = server.send("GET", "/api/setup", None, &[]).await;
    let status_body: Value =
        serde_json::from_str(&body_text(status_response).await).expect("the body is JSON");
    assert_eq!(status_body, json!({ "token_required": false }));

    let response = server
        .send(
            "POST",
            "/api/setup",
            Some(setup_body(Some(&test_setup_token("anything-")))),
            &[],
        )
        .await;
    assert_eq!(response.status(), StatusCode::CREATED);
}

// AC: SV-04.13
#[tokio::test]
async fn unsafe_requests_from_another_origin_answer_cross_origin_and_change_nothing() {
    let server = TestServer::start("cross-origin").await;
    let foreign_headers = [
        (HOST.as_str(), LOCAL_HOST),
        (ORIGIN.as_str(), FOREIGN_ORIGIN),
    ];

    let setup_response = server
        .send(
            "POST",
            "/api/setup",
            Some(setup_body(None)),
            &foreign_headers,
        )
        .await;
    assert_error(
        setup_response,
        StatusCode::FORBIDDEN,
        "cross_origin",
        "setup",
    )
    .await;
    assert_eq!(server.user_count().await, 0, "setup created no user");

    let session_token = server.set_up_admin().await;
    let sign_in_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &foreign_headers,
        )
        .await;
    assert!(sign_in_response.headers().get(SET_COOKIE).is_none());
    assert_error(
        sign_in_response,
        StatusCode::FORBIDDEN,
        "cross_origin",
        "sign-in",
    )
    .await;
    assert_eq!(
        server.session_count().await,
        1,
        "sign-in started no session"
    );

    let cookie = cookie_header(&session_token);
    let mut sign_out_headers = foreign_headers.to_vec();
    sign_out_headers.push((COOKIE.as_str(), &cookie));
    let sign_out_response = server
        .send("POST", "/api/auth/sign-out", None, &sign_out_headers)
        .await;
    assert_error(
        sign_out_response,
        StatusCode::FORBIDDEN,
        "cross_origin",
        "sign-out",
    )
    .await;
    assert_eq!(server.session_count().await, 1, "sign-out ended no session");

    for method in ["PUT", "PATCH", "DELETE"] {
        let response = server
            .send(method, "/api/missing", None, &foreign_headers)
            .await;
        assert_error(response, StatusCode::FORBIDDEN, "cross_origin", method).await;
    }

    // `null` is the origin of a sandboxed page or a local file: another site too.
    let null_origin_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &[(HOST.as_str(), LOCAL_HOST), (ORIGIN.as_str(), "null")],
        )
        .await;
    assert_eq!(null_origin_response.status(), StatusCode::FORBIDDEN);

    // Reading is never refused.
    let health_response = server
        .send("GET", "/api/health", None, &foreign_headers)
        .await;
    assert_eq!(health_response.status(), StatusCode::OK);
}

// AC: SV-04.13
#[tokio::test]
async fn without_a_public_url_the_origin_must_match_the_host() {
    let server = TestServer::start("same-host").await;
    let same_origin_headers = [(HOST.as_str(), LOCAL_HOST), (ORIGIN.as_str(), LOCAL_ORIGIN)];
    let setup_response = server
        .send(
            "POST",
            "/api/setup",
            Some(setup_body(None)),
            &same_origin_headers,
        )
        .await;
    assert_eq!(setup_response.status(), StatusCode::CREATED);

    let sign_in_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &same_origin_headers,
        )
        .await;
    assert_eq!(sign_in_response.status(), StatusCode::OK);

    // The default port is the same origin whether it is written or not.
    let default_port_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &[
                (HOST.as_str(), "sketch.example.com:80"),
                (ORIGIN.as_str(), "http://Sketch.Example.com"),
            ],
        )
        .await;
    assert_eq!(default_port_response.status(), StatusCode::OK);

    // Another port on the same host is another origin.
    let other_port_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &[
                (HOST.as_str(), LOCAL_HOST),
                (ORIGIN.as_str(), "http://localhost:9090"),
            ],
        )
        .await;
    assert_eq!(other_port_response.status(), StatusCode::FORBIDDEN);
}

// AC: SV-04.13
#[tokio::test]
async fn with_a_public_url_the_origin_must_match_it() {
    let server = TestServer::start("public-url")
        .await
        .with_public_url(PUBLIC_URL);
    server.set_up_admin().await;

    for (origin, expected_status) in [
        (PUBLIC_URL, StatusCode::OK),
        ("https://sketch.example.com:443", StatusCode::OK),
        // The request's own host no longer counts once the public URL names the instance.
        (LOCAL_ORIGIN, StatusCode::FORBIDDEN),
        ("http://sketch.example.com", StatusCode::FORBIDDEN),
        (FOREIGN_ORIGIN, StatusCode::FORBIDDEN),
    ] {
        let response = server
            .send(
                "POST",
                "/api/auth/sign-in",
                Some(sign_in_body()),
                &[(HOST.as_str(), LOCAL_HOST), (ORIGIN.as_str(), origin)],
            )
            .await;
        assert_eq!(response.status(), expected_status, "{origin}");
    }
}

// AC: SV-04.13
#[tokio::test]
async fn without_an_origin_only_a_cross_site_fetch_is_refused() {
    let server = TestServer::start("sec-fetch-site").await;
    server.set_up_admin().await;

    let cross_site_response = server
        .send(
            "POST",
            "/api/auth/sign-in",
            Some(sign_in_body()),
            &[(SEC_FETCH_SITE, "cross-site")],
        )
        .await;
    assert_error(
        cross_site_response,
        StatusCode::FORBIDDEN,
        "cross_origin",
        "Sec-Fetch-Site: cross-site",
    )
    .await;

    for fetch_site in [Some("same-origin"), None] {
        let headers: Vec<(&str, &str)> = fetch_site
            .map(|fetch_site| (SEC_FETCH_SITE, fetch_site))
            .into_iter()
            .collect();
        let response = server
            .send("POST", "/api/auth/sign-in", Some(sign_in_body()), &headers)
            .await;
        assert_eq!(response.status(), StatusCode::OK, "{fetch_site:?}");
    }
}

// AC: SV-04.14
#[tokio::test]
async fn signed_out_api_routes_that_need_a_user_answer_unauthenticated() {
    let server = TestServer::start("signed-out-api").await;
    server.set_up_admin().await;

    for (method, path) in SIGNED_IN_API_ROUTES {
        let response = server.send(method, path, None, &[]).await;
        assert_error(
            response,
            StatusCode::UNAUTHORIZED,
            "unauthenticated",
            &format!("{method} {path}"),
        )
        .await;
        let unknown_session = cookie_header(&"0".repeat(64));
        let response = server
            .send(method, path, None, &[(COOKIE.as_str(), &unknown_session)])
            .await;
        assert_error(
            response,
            StatusCode::UNAUTHORIZED,
            "unauthenticated",
            &format!("{method} {path} with an unknown session"),
        )
        .await;
    }
}

// AC: SV-04.14
#[tokio::test]
async fn signed_out_visitors_to_a_page_are_sent_to_sign_in_with_the_page() {
    let server = TestServer::start("signed-out-pages").await;
    let session_token = server.set_up_admin().await;

    for (path, expected_location) in [
        ("/", "/login?next=%2F"),
        ("/d/some-id?x=1", "/login?next=%2Fd%2Fsome-id%3Fx%3D1"),
        (
            "/settings/account?tab=profile&view=full",
            "/login?next=%2Fsettings%2Faccount%3Ftab%3Dprofile%26view%3Dfull",
        ),
    ] {
        let response = server.send("GET", path, None, &[]).await;
        assert_eq!(response.status(), StatusCode::SEE_OTHER, "{path}");
        assert_eq!(location(&response), expected_location, "{path}");
    }

    // The sign-in and sign-up pages are open; `/setup` goes to `/login` without `next` (SV-03.4).
    for path in ["/login", "/login?next=%2F", "/sign-up"] {
        let response = server.send("GET", path, None, &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "{path}");
        assert!(body_text(response).await.contains(INDEX_MARKER), "{path}");
    }
    let setup_page_response = server.send("GET", "/setup", None, &[]).await;
    assert_eq!(location(&setup_page_response), "/login");

    // The app's files are never redirected.
    for path in ["/_app/immutable/entry/start.abc123.js", "/favicon.svg"] {
        let response = server.send("GET", path, None, &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "{path}");
    }
    let missing_file_response = server
        .send("GET", "/_app/immutable/missing.js", None, &[])
        .await;
    assert_eq!(missing_file_response.status(), StatusCode::NOT_FOUND);

    let cookie = cookie_header(&session_token);
    for path in ["/", "/d/some-id?x=1"] {
        let response = server
            .send("GET", path, None, &[(COOKIE.as_str(), &cookie)])
            .await;
        assert_eq!(response.status(), StatusCode::OK, "signed in: {path}");
        assert!(body_text(response).await.contains(INDEX_MARKER), "{path}");
    }
}

// AC: IM-12.1
#[tokio::test]
async fn the_tools_pages_open_signed_out_but_not_before_setup() {
    let server = TestServer::start("tools-pages").await;
    let tools_pages = ["/tools", "/tools/sql-to-diagram", "/tools/dbml-to-diagram"];

    for path in tools_pages {
        let response = server.send("GET", path, None, &[]).await;
        assert_eq!(response.status(), StatusCode::SEE_OTHER, "{path}");
        assert_eq!(location(&response), "/setup", "{path}");
    }

    // Sign-up is off on a new instance (SV-05.5).
    server.set_up_admin().await;
    for path in tools_pages {
        let response = server.send("GET", path, None, &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "{path}");
        assert!(body_text(response).await.contains(INDEX_MARKER), "{path}");
    }

    let other_page_response = server.send("GET", "/toolshed", None, &[]).await;
    assert_eq!(location(&other_page_response), "/login?next=%2Ftoolshed");
}
