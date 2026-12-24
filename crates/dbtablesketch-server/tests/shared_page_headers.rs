//! Who may frame each page and what search engines may list (SH-03.3, SH-01.7), and that the shared
//! pages open signed out, over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::header::{CONTENT_SECURITY_POLICY, LOCATION, SET_COOKIE, X_FRAME_OPTIONS};
use axum::http::{Method, StatusCode};

use common::INDEX_MARKER;
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer, UNKNOWN_SHARE_ID, fake_png};

const ROBOTS_HEADER: &str = "x-robots-tag";

fn assert_only_this_server_frames(answer: &Answer, path: &str) {
    assert_eq!(
        answer.header(CONTENT_SECURITY_POLICY),
        Some("frame-ancestors 'self'"),
        "{path}"
    );
    assert_eq!(answer.header(X_FRAME_OPTIONS), Some("SAMEORIGIN"), "{path}");
}

// AC: SH-03.3
#[tokio::test]
async fn any_site_can_frame_the_embed_and_no_other_page() {
    let server = SharingServer::start("headers-framing").await;
    let share_id = server.make_public().await;
    let sessions = [None, Some(server.owner_token.as_str())];

    for path in [
        "/".to_owned(),
        format!("/d/{LIBRARY_ID}"),
        format!("/d/{LIBRARY_ID}/docs"),
        format!("/s/{share_id}"),
        format!("/s/{share_id}/docs"),
        format!("/s/{share_id}/docs/embed/orders"),
        format!("/d/{LIBRARY_ID}/docs/embed/orders"),
        "/login".to_owned(),
        "/settings/account".to_owned(),
        "/setup".to_owned(),
        "/no-such-page".to_owned(),
        "/embedded".to_owned(),
        "/embed".to_owned(),
        "/favicon.svg".to_owned(),
        "/_app/immutable/missing.js".to_owned(),
    ] {
        for session_token in sessions {
            let answer = server.send(Method::GET, &path, None, session_token).await;
            assert_only_this_server_frames(&answer, &path);
        }
    }
    // An error keeps them too: no page takes a `POST`.
    let refused = server.send(Method::POST, "/login", Some("{}"), None).await;
    assert_eq!(refused.status, StatusCode::METHOD_NOT_ALLOWED);
    assert_only_this_server_frames(&refused, "POST /login");

    for path in [
        format!("/embed/{share_id}"),
        format!("/embed/{share_id}/docs"),
        format!("/embed/{share_id}/docs/sales/orders%2Fold"),
        format!("/embed/{UNKNOWN_SHARE_ID}"),
        "/embed/abc".to_owned(),
    ] {
        for session_token in sessions {
            let answer = server.send(Method::GET, &path, None, session_token).await;
            assert_eq!(
                answer.header(CONTENT_SECURITY_POLICY),
                Some("frame-ancestors *"),
                "{path}"
            );
            assert!(answer.header(X_FRAME_OPTIONS).is_none(), "{path}");
        }
    }

    // The health check answers as before.
    let health = server.send(Method::GET, "/api/health", None, None).await;
    for header_name in ["content-security-policy", "x-frame-options", ROBOTS_HEADER] {
        assert!(health.header(header_name).is_none(), "{header_name}");
    }
}

// AC: SH-01.7
#[tokio::test]
async fn everything_read_through_a_share_id_asks_not_to_be_listed() {
    let server = SharingServer::start("headers-robots").await;
    let share_id = server.make_public().await;
    server.upload_share_image(1, fake_png(2_000, 1)).await;
    let version_id = server.tag_version("First", "", 1).await;

    for id in [share_id.as_str(), UNKNOWN_SHARE_ID, "abc"] {
        for path in [
            format!("/s/{id}"),
            format!("/s/{id}/docs"),
            format!("/s/{id}/versions/{version_id}"),
            format!("/embed/{id}"),
            format!("/s/{id}/docs/orders"),
            format!("/embed/{id}/docs"),
            format!("/embed/{id}/docs/orders"),
            format!("/api/shared/{id}"),
            format!("/api/shared/{id}/image.png"),
            format!("/api/shared/{id}/versions"),
            format!("/api/shared/{id}/versions/{version_id}"),
            format!("/api/shared/{id}/no-such-endpoint"),
        ] {
            let answer = server.send(Method::GET, &path, None, None).await;
            assert_eq!(answer.header(ROBOTS_HEADER), Some("noindex"), "{path}");
        }
        let refused = server
            .send(Method::DELETE, &format!("/api/shared/{id}"), None, None)
            .await;
        assert_eq!(refused.status, StatusCode::METHOD_NOT_ALLOWED);
        assert_eq!(refused.header(ROBOTS_HEADER), Some("noindex"));
    }
    let held = server
        .read_holding(&format!("/api/shared/{share_id}"), "*")
        .await;
    assert_eq!(held.status, StatusCode::NOT_MODIFIED);
    assert_eq!(held.header(ROBOTS_HEADER), Some("noindex"));

    for path in ["/", "/login", "/settings/account", "/api/diagrams"] {
        let answer = server.send(Method::GET, path, None, None).await;
        assert!(answer.header(ROBOTS_HEADER).is_none(), "{path}");
    }
}

// AC: SH-01.7
#[tokio::test]
async fn the_shared_pages_open_signed_out_alike_for_every_share_id() {
    let server = SharingServer::start("headers-open").await;
    let share_id = server.make_public().await;
    for prefix in ["/s", "/embed"] {
        let shared = server
            .send(Method::GET, &format!("{prefix}/{share_id}"), None, None)
            .await;
        assert_eq!(shared.status, StatusCode::OK, "{prefix}");
        assert!(shared.header(SET_COOKIE).is_none(), "{prefix}");
        assert!(String::from_utf8_lossy(&shared.body).contains(INDEX_MARKER));
        for id in [UNKNOWN_SHARE_ID, "abc", LIBRARY_ID, "%FF"] {
            let not_shared = server
                .send(Method::GET, &format!("{prefix}/{id}"), None, None)
                .await;
            assert!(not_shared == shared, "{prefix}/{id} tells nothing apart");
        }
    }
}

// AC: DC-06.1
// AC: DC-06.3
#[tokio::test]
async fn the_docs_of_a_public_diagram_open_signed_out_on_every_page() {
    let server = SharingServer::start("headers-docs").await;
    let share_id = server.make_public().await;
    for prefix in ["/s", "/embed"] {
        for page in ["docs", "docs/orders", "docs/sales/orders%2Fold"] {
            let path = format!("{prefix}/{share_id}/{page}");
            let answer = server.send(Method::GET, &path, None, None).await;
            assert_eq!(answer.status, StatusCode::OK, "{path}");
            assert!(answer.header(SET_COOKIE).is_none(), "{path}");
            assert!(
                String::from_utf8_lossy(&answer.body).contains(INDEX_MARKER),
                "{path}"
            );
        }
    }
}

// AC: DC-06.2
#[tokio::test]
async fn the_owners_docs_lead_to_sign_in_and_back_whoever_can_see_the_diagram() {
    let server = SharingServer::start("headers-owner-docs").await;
    for visibility in ["private", "public"] {
        let changed = server.set_visibility(visibility).await;
        assert_eq!(changed.status, StatusCode::OK);
        let path = format!("/d/{LIBRARY_ID}/docs/orders");
        let signed_out = server.send(Method::GET, &path, None, None).await;
        assert!(signed_out.status.is_redirection(), "{visibility}");
        let login = format!("/login?next=%2Fd%2F{LIBRARY_ID}%2Fdocs%2Forders");
        assert_eq!(signed_out.header(LOCATION), Some(login.as_str()));
        let signed_in = server
            .send(Method::GET, &path, None, Some(&server.owner_token))
            .await;
        assert_eq!(signed_in.status, StatusCode::OK, "{visibility}");
    }
}
