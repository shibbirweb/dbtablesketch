//! The sign-in rate limit (SV-04.11) and the client address it counts by (SV-04.12), over the
//! real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set) on a fixed clock. Each test keeps one state, so its limiter
//! sees every request. The counting hasher stands in for argon2id, so the tests can tell whether
//! a password was checked. No assertion message prints a password or a token.

mod common;

use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream};
use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::header::{CONTENT_TYPE, RETRY_AFTER};
use axum::http::{HeaderMap, HeaderValue, Request, StatusCode};
use axum::response::Response;
use axum::routing::get;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::auth::client_address::{
    ClientAddress, FORWARDED_FOR_HEADER, client_address,
};
use dbtablesketch_server::features::auth::sign_in_limit::{
    FAILED_SIGN_INS_PER_ADDRESS, FAILED_SIGN_INS_PER_EMAIL,
};
use dbtablesketch_server::serve;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use tokio::net::TcpListener;
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, TestDatabase, fixed_now, fixture_state, test_database,
    test_password, valid_password,
};

/// The instance admin every test sets up.
const ADMIN_EMAIL: &str = "ada@example.com";

/// The connection address most requests come from.
const CONNECTION_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));

/// Another client's connection address.
const OTHER_CONNECTION_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 20));

/// Addresses a client or a proxy names in `X-Forwarded-For`.
const FORWARDED_ADDRESS: &str = "198.51.100.1";
const OTHER_FORWARDED_ADDRESS: &str = "198.51.100.2";

/// A server over a fresh app database with its admin set up, and the one state every request
/// shares, so the limiter counts across requests.
struct TestServer {
    /// Kept so the database lives as long as the server.
    #[expect(
        dead_code,
        reason = "only held, so the test's database is not dropped early"
    )]
    database: TestDatabase,
    state: AppState,
    clock: Arc<FixedClock>,
    password_hasher: Arc<CountingPasswordHasher>,
}

impl TestServer {
    async fn start(test_name: &str, trust_proxy: bool) -> Self {
        let database = test_database(&format!("sign-in-limit-{test_name}")).await;
        let clock = Arc::new(FixedClock::default());
        let password_hasher = Arc::new(CountingPasswordHasher::default());
        let state = AppState {
            clock: clock.clone(),
            password_hasher: password_hasher.clone(),
            ..database.state().with_trust_proxy(trust_proxy)
        };
        let server = Self {
            database,
            state,
            clock,
            password_hasher,
        };
        let setup_body =
            json!({ "name": "Ada Lovelace", "email": ADMIN_EMAIL, "password": valid_password() });
        let response = server
            .send_json("/api/setup", setup_body, CONNECTION_ADDRESS, None)
            .await;
        assert_eq!(response.status(), StatusCode::CREATED);
        server
    }

    /// Sends a JSON `POST` from the connection address, with `X-Forwarded-For` when given.
    async fn send_json(
        &self,
        path: &str,
        body: Value,
        connection_address: IpAddr,
        forwarded_for: Option<&str>,
    ) -> Response {
        let mut request = Request::post(path).header(CONTENT_TYPE, "application/json");
        if let Some(forwarded_for) = forwarded_for {
            request = request.header(FORWARDED_FOR_HEADER, forwarded_for);
        }
        let mut request = request
            .body(Body::from(body.to_string()))
            .expect("the request is valid");
        request
            .extensions_mut()
            .insert(ConnectInfo(SocketAddr::new(connection_address, 51_000)));
        build_router(self.state.clone())
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    async fn sign_in_from(
        &self,
        email: &str,
        password: &str,
        connection_address: IpAddr,
        forwarded_for: Option<&str>,
    ) -> Response {
        let body = json!({ "email": email, "password": password });
        self.send_json("/api/auth/sign-in", body, connection_address, forwarded_for)
            .await
    }

    /// Signs in with a wrong password and checks that it was refused as one.
    async fn fail_sign_in(
        &self,
        email: &str,
        connection_address: IpAddr,
        forwarded_for: Option<&str>,
    ) {
        let response = self
            .sign_in_from(email, &wrong_password(), connection_address, forwarded_for)
            .await;
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    /// Signs in as the admin with the right password.
    async fn sign_in_admin(
        &self,
        connection_address: IpAddr,
        forwarded_for: Option<&str>,
    ) -> Response {
        self.sign_in_from(
            ADMIN_EMAIL,
            &valid_password(),
            connection_address,
            forwarded_for,
        )
        .await
    }
}

fn wrong_password() -> String {
    test_password("wrong horse ", 2)
}

/// Checks a 429 `too_many_sign_ins` answer and returns its `Retry-After` in seconds.
async fn assert_too_many_sign_ins(response: Response) -> u64 {
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    let retry_after = response
        .headers()
        .get(RETRY_AFTER)
        .expect("the answer has Retry-After")
        .to_str()
        .expect("Retry-After is text")
        .parse::<u64>()
        .expect("Retry-After is whole seconds");
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    let body: Value = serde_json::from_slice(&bytes).expect("the body is JSON");
    assert_eq!(body["error"]["code"], "too_many_sign_ins");
    retry_after
}

// AC: SV-04.11
#[tokio::test]
async fn five_failures_for_one_email_lock_it_even_for_the_right_password_until_15_minutes_pass() {
    let server = TestServer::start("email-lock", false).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }
    let verifications_before = server.password_hasher.verify_count();

    let locked = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(assert_too_many_sign_ins(locked).await, 15 * 60);
    assert_eq!(
        server.password_hasher.verify_count(),
        verifications_before,
        "a locked sign-in does not check the password"
    );

    let differently_written_email = server
        .sign_in_from(
            " ADA@Example.com ",
            &valid_password(),
            CONNECTION_ADDRESS,
            None,
        )
        .await;
    assert_too_many_sign_ins(differently_written_email).await;

    server.clock.set(fixed_now() + Duration::minutes(10));
    let still_locked = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(assert_too_many_sign_ins(still_locked).await, 5 * 60);

    server
        .clock
        .set(fixed_now() + Duration::minutes(15) - Duration::milliseconds(500));
    let last_second = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(assert_too_many_sign_ins(last_second).await, 1);

    server.clock.set(fixed_now() + Duration::minutes(15));
    let response = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(response.status(), StatusCode::OK);
}

// AC: SV-04.11
#[tokio::test]
async fn an_email_locked_from_one_address_still_signs_in_from_another() {
    let server = TestServer::start("email-lock-other-address", false).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }
    let locked = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_too_many_sign_ins(locked).await;

    let response = server.sign_in_admin(OTHER_CONNECTION_ADDRESS, None).await;
    assert_eq!(response.status(), StatusCode::OK);
}

// AC: SV-04.11
#[tokio::test]
async fn twenty_failures_over_different_emails_lock_that_address_and_no_other() {
    let server = TestServer::start("address-lock", false).await;
    for guess in 0..FAILED_SIGN_INS_PER_ADDRESS {
        server
            .fail_sign_in(
                &format!("guess-{guess}@example.com"),
                CONNECTION_ADDRESS,
                None,
            )
            .await;
    }

    let locked = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(assert_too_many_sign_ins(locked).await, 15 * 60);
    let new_email = server
        .sign_in_from(
            "someone-new@example.com",
            &wrong_password(),
            CONNECTION_ADDRESS,
            None,
        )
        .await;
    assert_too_many_sign_ins(new_email).await;

    let other_address = server.sign_in_admin(OTHER_CONNECTION_ADDRESS, None).await;
    assert_eq!(other_address.status(), StatusCode::OK);

    server.clock.set(fixed_now() + Duration::minutes(15));
    let response = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(response.status(), StatusCode::OK);
}

// AC: SV-04.11
#[tokio::test]
async fn a_successful_sign_in_clears_that_emails_count_and_not_the_addresss() {
    let server = TestServer::start("success-clears", false).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL - 1 {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }
    let response = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(response.status(), StatusCode::OK);

    for _ in 0..FAILED_SIGN_INS_PER_EMAIL - 1 {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }
    let response = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(
        response.status(),
        StatusCode::OK,
        "the count started again after the success"
    );

    // Eight failures so far count for the address; twelve more for other emails lock it.
    for guess in 0..FAILED_SIGN_INS_PER_ADDRESS - 2 * (FAILED_SIGN_INS_PER_EMAIL - 1) {
        server
            .fail_sign_in(
                &format!("guess-{guess}@example.com"),
                CONNECTION_ADDRESS,
                None,
            )
            .await;
    }
    let locked = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_too_many_sign_ins(locked).await;
}

// AC: SV-04.11
#[tokio::test]
async fn failures_older_than_15_minutes_stop_counting() {
    let server = TestServer::start("window", false).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL - 1 {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }
    server.clock.set(fixed_now() + Duration::minutes(15));
    server
        .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
        .await;

    let response = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_eq!(response.status(), StatusCode::OK);
}

// AC: SV-04.12
#[tokio::test]
async fn without_trust_proxy_forwarded_for_does_not_change_the_client_address() {
    let server = TestServer::start("no-trust", false).await;
    for attempt in 0..FAILED_SIGN_INS_PER_EMAIL {
        let forwarded_for = if attempt % 2 == 0 {
            FORWARDED_ADDRESS
        } else {
            OTHER_FORWARDED_ADDRESS
        };
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, Some(forwarded_for))
            .await;
    }

    let locked = server
        .sign_in_admin(CONNECTION_ADDRESS, Some("203.0.113.99"))
        .await;
    assert_too_many_sign_ins(locked).await;
}

// AC: SV-04.12
#[tokio::test]
async fn with_trust_proxy_each_forwarded_address_counts_apart() {
    let server = TestServer::start("trust", true).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, Some(FORWARDED_ADDRESS))
            .await;
    }

    let locked = server
        .sign_in_admin(
            CONNECTION_ADDRESS,
            Some(&format!("10.0.0.1, {FORWARDED_ADDRESS}")),
        )
        .await;
    assert_too_many_sign_ins(locked).await;

    let other_client = server
        .sign_in_admin(CONNECTION_ADDRESS, Some(OTHER_FORWARDED_ADDRESS))
        .await;
    assert_eq!(other_client.status(), StatusCode::OK);
}

// AC: SV-04.12
#[tokio::test]
async fn with_trust_proxy_an_address_the_client_claims_does_not_change_its_own() {
    let server = TestServer::start("trust-claimed", true).await;
    for attempt in 0..FAILED_SIGN_INS_PER_EMAIL {
        let forwarded_for = format!("203.0.113.{attempt}, {FORWARDED_ADDRESS}");
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, Some(&forwarded_for))
            .await;
    }

    let locked = server
        .sign_in_admin(
            CONNECTION_ADDRESS,
            Some(&format!("203.0.113.99, {FORWARDED_ADDRESS}")),
        )
        .await;
    assert_too_many_sign_ins(locked).await;
}

// AC: SV-04.12
#[test]
fn with_trust_proxy_the_last_of_several_forwarded_lines_counts() {
    let mut headers = HeaderMap::new();
    headers.append(
        FORWARDED_FOR_HEADER,
        HeaderValue::from_static("203.0.113.99"),
    );
    headers.append(
        FORWARDED_FOR_HEADER,
        HeaderValue::from_static(FORWARDED_ADDRESS),
    );

    assert_eq!(
        client_address(CONNECTION_ADDRESS, &headers, true),
        parse_address(FORWARDED_ADDRESS)
    );
}

// AC: SV-04.12
#[test]
fn an_ipv6_address_counts_by_its_first_64_bits_and_a_mapped_one_as_ipv4() {
    let counted_addresses = [
        ("2001:db8:1:2:aaaa::1", "2001:db8:1:2::"),
        ("2001:db8:1:2:bbbb:cccc:dddd:eeee", "2001:db8:1:2::"),
        ("2001:db8:1:3:aaaa::1", "2001:db8:1:3::"),
        ("::ffff:198.51.100.1", FORWARDED_ADDRESS),
    ];
    for (address, counted_address) in counted_addresses {
        let expected = parse_address(counted_address);
        assert_eq!(
            client_address(parse_address(address), &HeaderMap::new(), false),
            expected,
            "the connection address {address}"
        );

        let mut headers = HeaderMap::new();
        headers.insert(FORWARDED_FOR_HEADER, HeaderValue::from_static(address));
        assert_eq!(
            client_address(CONNECTION_ADDRESS, &headers, true),
            expected,
            "the forwarded address {address}"
        );
    }
}

fn parse_address(address: &str) -> IpAddr {
    address.parse().expect("the address is valid")
}

// AC: SV-04.12
#[tokio::test]
async fn with_trust_proxy_and_no_usable_header_the_connection_address_counts() {
    let server = TestServer::start("trust-no-header", true).await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        server
            .fail_sign_in(ADMIN_EMAIL, CONNECTION_ADDRESS, None)
            .await;
    }

    let without_header = server.sign_in_admin(CONNECTION_ADDRESS, None).await;
    assert_too_many_sign_ins(without_header).await;
    let malformed_header = server
        .sign_in_admin(CONNECTION_ADDRESS, Some("not an address"))
        .await;
    assert_too_many_sign_ins(malformed_header).await;

    let forwarded_client = server
        .sign_in_admin(CONNECTION_ADDRESS, Some(FORWARDED_ADDRESS))
        .await;
    assert_eq!(forwarded_client.status(), StatusCode::OK);
}

// AC: SV-04.12
#[tokio::test]
async fn serve_gives_every_request_its_connection_address() {
    let router = Router::new()
        .route(
            "/client-address",
            get(|ClientAddress(client_address): ClientAddress| async move {
                client_address.to_string()
            }),
        )
        .with_state(fixture_state());
    let listener = TcpListener::bind(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 0))
        .await
        .expect("a free port");
    let address = listener.local_addr().expect("the listen address");
    let (stop_sender, stop_receiver) = tokio::sync::oneshot::channel::<()>();
    let server = tokio::spawn(serve(listener, router, async move {
        let _ = stop_receiver.await;
    }));

    let answer = tokio::task::spawn_blocking(move || {
        let mut stream = TcpStream::connect(address).expect("the server accepts the connection");
        write!(
            stream,
            "GET /client-address HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n"
        )
        .expect("the request is sent");
        let mut answer = String::new();
        stream
            .read_to_string(&mut answer)
            .expect("the answer is read");
        answer
    })
    .await
    .expect("the client task ends");
    let _ = stop_sender.send(());
    server
        .await
        .expect("the server task ends")
        .expect("the server stops cleanly");

    assert!(answer.starts_with("HTTP/1.1 200"), "answer: {answer}");
    assert!(
        answer.ends_with("\r\n\r\n127.0.0.1"),
        "the answer is the connection's address: {answer}"
    );
}
