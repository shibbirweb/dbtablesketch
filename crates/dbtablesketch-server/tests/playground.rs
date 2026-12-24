//! The playground's pages and endpoint (PG-01) over the real router and a real database (SQLite,
//! or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): `/draw` and the pages below it
//! open for everyone after setup, `playground_open` closes them, and `GET /api/playground`
//! answers without a session. No assertion message prints a token.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, LOCATION, SET_COOKIE};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{CountingPasswordHasher, FixedClock, TestDatabase, test_database, valid_password};

/// The playground's list, a diagram's editor and a version's page.
const PLAYGROUND_PAGES: [&str; 3] = [
    "/draw",
    "/draw/d/some-id",
    "/draw/d/some-id/versions/some-version",
];

/// A server over a fresh app database, not set up yet.
struct TestServer {
    database: TestDatabase,
}

impl TestServer {
    async fn start(test_name: &str) -> Self {
        Self {
            database: test_database(&format!("playground-{test_name}")).await,
        }
    }

    async fn send(
        &self,
        method: &str,
        path: &str,
        body: Option<Value>,
        session_token: Option<&str>,
    ) -> Response {
        let state = AppState {
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            ..self.database.state()
        };
        let mut request = Request::builder().method(method).uri(path);
        if let Some(session_token) = session_token {
            request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        let request = match body {
            Some(body) => request
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string())),
            None => request.body(Body::empty()),
        }
        .expect("the request is valid");
        build_router(state)
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    /// Sets the instance up and answers the admin's session token.
    async fn set_up_admin(&self) -> String {
        let body = json!({
            "name": "Ada Lovelace",
            "email": "ada@example.com",
            "password": valid_password(),
        });
        let response = self.send("POST", "/api/setup", Some(body), None).await;
        assert_eq!(response.status(), StatusCode::CREATED);
        response.headers()[SET_COOKIE]
            .to_str()
            .ok()
            .and_then(|cookie| cookie.strip_prefix("dbtablesketch_session="))
            .and_then(|rest| rest.split(';').next())
            .expect("the answer sets the session cookie")
            .to_owned()
    }

    async fn set_playground_open(&self, is_open: bool, admin_token: &str) {
        let response = self
            .send(
                "PUT",
                "/api/instance/settings",
                Some(json!({ "playground_open": is_open })),
                Some(admin_token),
            )
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(body_json(response).await["playground_open"], is_open);
    }

    /// `PUT /api/instance/settings` with this `playground_table_cap`.
    async fn save_table_cap(&self, table_cap: &Value, admin_token: &str) -> Response {
        self.send(
            "PUT",
            "/api/instance/settings",
            Some(json!({ "playground_table_cap": table_cap })),
            Some(admin_token),
        )
        .await
    }

    /// The body of `GET /api/playground`, checked to answer 200.
    async fn playground_answer(&self, session_token: Option<&str>) -> Value {
        let response = self
            .send("GET", "/api/playground", None, session_token)
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        body_json(response).await
    }

    async fn assert_page_opens(&self, path: &str, session_token: Option<&str>, case: &str) {
        let response = self.send("GET", path, None, session_token).await;
        assert_eq!(response.status(), StatusCode::OK, "{case}: {path}");
    }

    async fn assert_page_redirects(
        &self,
        path: &str,
        session_token: Option<&str>,
        expected_location: &str,
        case: &str,
    ) {
        let response = self.send("GET", path, None, session_token).await;
        assert_eq!(response.status(), StatusCode::SEE_OTHER, "{case}: {path}");
        assert_eq!(
            response.headers()[LOCATION],
            expected_location,
            "{case}: {path}"
        );
    }
}

async fn body_json(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

// AC: PG-01.1
#[tokio::test]
async fn pg_01_1_the_playgrounds_pages_open_signed_out_and_signed_in_but_not_before_setup() {
    let server = TestServer::start("open").await;
    for path in PLAYGROUND_PAGES {
        server
            .assert_page_redirects(path, None, "/setup", "before setup")
            .await;
    }
    let before_setup = server.send("GET", "/api/playground", None, None).await;
    assert_eq!(before_setup.status(), StatusCode::CONFLICT);
    assert_eq!(
        body_json(before_setup).await["error"]["code"],
        "setup_required"
    );

    let admin_token = server.set_up_admin().await;
    for path in PLAYGROUND_PAGES {
        server.assert_page_opens(path, None, "signed out").await;
        server
            .assert_page_opens(path, Some(&admin_token), "signed in")
            .await;
    }
    server
        .assert_page_redirects("/drawing", None, "/login?next=%2Fdrawing", "another page")
        .await;
}

// AC: PG-01.5
#[tokio::test]
async fn pg_01_5_a_closed_playground_redirects_as_every_other_page() {
    let server = TestServer::start("closed").await;
    let admin_token = server.set_up_admin().await;
    server.set_playground_open(false, &admin_token).await;

    for (path, expected_location) in [
        ("/draw", "/login?next=%2Fdraw"),
        (
            "/draw/d/some-id?x=1",
            "/login?next=%2Fdraw%2Fd%2Fsome-id%3Fx%3D1",
        ),
    ] {
        server
            .assert_page_redirects(path, None, expected_location, "signed out")
            .await;
        server
            .assert_page_redirects(path, Some(&admin_token), "/", "signed in")
            .await;
    }
    server
        .assert_page_opens("/d/some-id", Some(&admin_token), "the server's own editor")
        .await;

    server.set_playground_open(true, &admin_token).await;
    for path in PLAYGROUND_PAGES {
        server.assert_page_opens(path, None, "open again").await;
    }
}

// AC: PG-01.5
#[tokio::test]
async fn pg_01_5_the_playground_answer_needs_no_session_and_holds_only_open_and_the_cap() {
    let server = TestServer::start("answer").await;
    let admin_token = server.set_up_admin().await;
    let open = json!({ "open": true, "table_cap": null });
    assert_eq!(server.playground_answer(None).await, open, "a new instance");
    assert_eq!(
        server.playground_answer(Some(&admin_token)).await,
        open,
        "signed in, the same answer"
    );

    server.set_playground_open(false, &admin_token).await;
    assert_eq!(
        server.playground_answer(None).await,
        json!({ "open": false, "table_cap": null })
    );

    // SV-05.7: the other public answer keeps its keys.
    let public_answer =
        body_json(server.send("GET", "/api/instance/public", None, None).await).await;
    let public_keys: Vec<&String> = public_answer
        .as_object()
        .expect("the answer is an object")
        .keys()
        .collect();
    assert_eq!(public_keys, ["sign_up_open", "source_url"]);
}

// AC: PG-02.1
#[tokio::test]
async fn pg_02_1_the_table_cap_is_none_at_first_and_takes_a_whole_number_from_1_to_10000() {
    let server = TestServer::start("table-cap").await;
    let admin_token = server.set_up_admin().await;
    assert_eq!(
        server.playground_answer(None).await["table_cap"],
        Value::Null,
        "a new instance"
    );

    for table_cap in [json!(1), json!(3), json!(10_000), Value::Null] {
        let response = server.save_table_cap(&table_cap, &admin_token).await;
        assert_eq!(response.status(), StatusCode::OK, "{table_cap}");
        assert_eq!(
            body_json(response).await["playground_table_cap"],
            table_cap,
            "{table_cap}"
        );
        assert_eq!(
            server.playground_answer(None).await,
            json!({ "open": true, "table_cap": table_cap }),
            "{table_cap}"
        );
    }

    let saved = server.save_table_cap(&json!(25), &admin_token).await;
    assert_eq!(saved.status(), StatusCode::OK);
    for refused in [
        json!(0),
        json!(-1),
        json!(10_001),
        json!(4_294_967_297_u64),
        json!(2.5),
        json!("3"),
        json!(true),
        json!([3]),
    ] {
        let response = server.save_table_cap(&refused, &admin_token).await;
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "{refused}"
        );
        let answer = body_json(response).await;
        assert_eq!(answer["error"]["code"], "invalid_fields", "{refused}");
        assert_eq!(
            answer["error"]["fields"]["playground_table_cap"]["code"],
            "playground_table_cap_invalid",
            "{refused}"
        );
    }
    assert_eq!(
        server.playground_answer(None).await["table_cap"],
        25,
        "a refused value saves nothing"
    );
}
