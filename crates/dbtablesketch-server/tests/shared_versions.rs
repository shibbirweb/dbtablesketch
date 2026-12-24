//! A public diagram's versions, read through its share id (VH-06.2), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::header::{CACHE_CONTROL, ETAG};
use axum::http::{Method, StatusCode};
use serde_json::json;
use time::Duration;

use common::fixed_now;
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_EMAIL, OWNER_NAME, SharingServer, UNKNOWN_SHARE_ID,
    respaced_library, share_id_of,
};

/// A note no stranger's answer may hold.
const PRIVATE_NOTE: &str = "ask Grace before the audit";

fn versions_path(share_id: &str) -> String {
    format!("/api/shared/{share_id}/versions")
}

fn version_path(share_id: &str, version_id: &str) -> String {
    format!("/api/shared/{share_id}/versions/{version_id}")
}

async fn read(server: &SharingServer, path: &str) -> Answer {
    server.send(Method::GET, path, None, None).await
}

// AC: VH-06.2
#[tokio::test]
async fn a_stranger_reads_the_versions_names_dates_and_documents_and_nothing_else() {
    let server = SharingServer::start("versions-read").await;
    let share_id = server.make_public().await;
    let no_versions = read(&server, &versions_path(&share_id)).await;
    assert_eq!(no_versions.status, StatusCode::OK);
    assert_eq!(no_versions.json(), json!([]));

    let first_document = respaced_library();
    server.save(1, &first_document).await;
    let first_id = server.tag_version("First", PRIVATE_NOTE, 2).await;
    server.clock.set(fixed_now() + Duration::hours(1));
    server.save(2, LIBRARY_DOCUMENT).await;
    let second_id = server.tag_version("Second", PRIVATE_NOTE, 3).await;

    let list = read(&server, &versions_path(&share_id)).await;
    assert_eq!(list.status, StatusCode::OK);
    assert_eq!(list.header(CACHE_CONTROL), Some("no-cache"));
    let entries = list.json();
    // The whole answer: three fields each, newest first.
    assert_eq!(
        entries,
        json!([
            {
                "version_id": second_id,
                "name": "Second",
                "created_at": entries[0]["created_at"],
            },
            {
                "version_id": first_id,
                "name": "First",
                "created_at": entries[1]["created_at"],
            },
        ])
    );
    assert!(entries[0]["created_at"].is_string());

    let version = read(&server, &version_path(&share_id, &first_id)).await;
    assert_eq!(version.status, StatusCode::OK);
    let expected_body = format!(
        "{{\"version_id\":\"{first_id}\",\"name\":\"First\",\"created_at\":{},\"document\":{}}}",
        entries[1]["created_at"],
        first_document.trim()
    );
    assert!(
        String::from_utf8_lossy(&version.body) == expected_body,
        "the answer is the list's fields and the document as it was tagged"
    );

    let owner_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    for answer in [&list, &version] {
        let whole_answer = format!(
            "{:?} {}",
            answer.headers,
            String::from_utf8_lossy(&answer.body)
        );
        for private_text in [
            owner_id.as_str(),
            OWNER_NAME,
            OWNER_EMAIL,
            PRIVATE_NOTE,
            "\"author\"",
            "\"revision\"",
        ] {
            assert!(
                !whole_answer.contains(private_text),
                "the answer holds something private"
            );
        }
    }
}

// AC: VH-06.2
#[tokio::test]
async fn a_held_version_answers_304() {
    let server = SharingServer::start("versions-held").await;
    let share_id = server.make_public().await;
    let version_id = server.tag_version("First", "", 1).await;
    let path = version_path(&share_id, &version_id);
    let version = read(&server, &path).await;
    assert_eq!(version.header(CACHE_CONTROL), Some("no-cache"));
    let entity_tag = version.header(ETAG).expect("an ETag").to_owned();

    let held = server.read_holding(&path, &entity_tag).await;
    assert_eq!(held.status, StatusCode::NOT_MODIFIED);
    assert!(held.body.is_empty());

    server.set_visibility("private").await;
    assert_eq!(
        server.read_holding(&path, &entity_tag).await.status,
        StatusCode::NOT_FOUND
    );
}

// AC: VH-06.2
#[tokio::test]
async fn an_old_share_id_opens_no_versions() {
    let server = SharingServer::start("versions-old-link").await;
    let first_share_id = server.make_public().await;
    let version_id = server.tag_version("First", "", 1).await;
    let not_shared = server.read_shared(UNKNOWN_SHARE_ID).await;
    let assert_opens_nothing = async |share_id: &str| {
        for path in [versions_path(share_id), version_path(share_id, &version_id)] {
            assert!(read(&server, &path).await == not_shared, "the one 404");
        }
    };

    server.set_visibility("private").await;
    assert_opens_nothing(&first_share_id).await;

    let second_share_id = server.make_public().await;
    let new_link = server.make_new_link().await;
    assert_opens_nothing(&second_share_id).await;
    let current_share_id = share_id_of(&new_link.json());
    assert_eq!(
        read(&server, &version_path(&current_share_id, &version_id))
            .await
            .status,
        StatusCode::OK
    );

    for share_id in [UNKNOWN_SHARE_ID, "abc", LIBRARY_ID, "%FF"] {
        assert_opens_nothing(share_id).await;
    }
    for missing_version_id in ["no-such-version", "%00", "%FF", LIBRARY_ID] {
        let missing = read(
            &server,
            &version_path(&current_share_id, missing_version_id),
        )
        .await;
        assert!(missing == not_shared, "{missing_version_id}");
    }
}

// AC: VH-06.2
#[tokio::test]
async fn a_share_id_never_opens_a_version_of_another_diagram() {
    const OTHER_ID: &str = "0193b8a0-0000-7000-8000-000000000702";
    let server = SharingServer::start("versions-other-diagram").await;
    let private_version_id = server.tag_version("Private", "", 1).await;
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_ID)),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let made_public = server
        .send(
            Method::PUT,
            &format!("/api/diagrams/{OTHER_ID}/visibility"),
            Some(r#"{"visibility":"public"}"#),
            Some(&server.owner_token),
        )
        .await;
    let share_id = share_id_of(&made_public.json());

    assert_eq!(
        read(&server, &versions_path(&share_id)).await.json(),
        json!([])
    );
    assert_eq!(
        read(&server, &version_path(&share_id, &private_version_id))
            .await
            .status,
        StatusCode::NOT_FOUND
    );
}
