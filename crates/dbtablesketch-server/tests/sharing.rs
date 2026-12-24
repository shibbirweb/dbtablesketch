//! Public and private diagrams (SH-01.1 to SH-01.4, SH-01.8, SH-02.4) over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a
//! fixed clock and the counting hasher. No assertion message prints a token or a user id.

mod common;

use axum::body::Body;
use axum::http::header::{CACHE_CONTROL, COOKIE, ETAG, IF_NONE_MATCH, LOCATION, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use serde_json::{Value, json};
use time::Duration;

use common::fixed_now;
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_EMAIL, OWNER_NAME, SharingServer, UNKNOWN_SHARE_ID,
    diagram_path, respaced_library, share_id_of, share_link_path, visibility_path,
};

// AC: SH-01.1
// AC: DM-09.3
#[tokio::test]
async fn a_new_diagram_is_private_and_making_it_public_gives_one_share_id() {
    let server = SharingServer::start("visibility").await;
    for owner_view in [server.owner_diagram().await, server.owner_list_item().await] {
        assert_eq!(owner_view["visibility"], "private");
        assert_eq!(owner_view.get("share_id"), Some(&Value::Null));
    }
    let created = server.owner_diagram().await;

    // Later, so a changed `updated_at` would show.
    server.clock.set(fixed_now() + Duration::hours(1));
    let made_public = server.set_visibility("public").await;
    assert_eq!(made_public.status, StatusCode::OK);
    let share_id = share_id_of(&made_public.json());
    assert_eq!(
        made_public.json(),
        json!({ "visibility": "public", "share_id": share_id })
    );
    assert_eq!(share_id.len(), 22);
    assert!(
        share_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_'),
        "the share id is URL-safe"
    );

    let made_public_again = server.set_visibility("public").await;
    assert_eq!(made_public_again.json(), made_public.json());

    for owner_view in [server.owner_diagram().await, server.owner_list_item().await] {
        assert_eq!(owner_view["visibility"], "public");
        assert_eq!(owner_view["share_id"], share_id);
        assert_eq!(owner_view["revision"], created["revision"]);
        assert_eq!(owner_view["updated_at"], created["updated_at"]);
    }

    let made_private = server.set_visibility("private").await;
    assert_eq!(made_private.status, StatusCode::OK);
    assert_eq!(
        made_private.json(),
        json!({ "visibility": "private", "share_id": null })
    );
    assert_eq!(server.owner_diagram().await, created);
}

// AC: SH-04.2
#[tokio::test]
async fn a_save_answers_who_can_open_the_diagram_now() {
    let server = SharingServer::start("saved-access").await;
    let while_private = server.save(1, LIBRARY_DOCUMENT).await.json();
    assert_eq!(while_private["visibility"], "private");
    assert_eq!(while_private.get("share_id"), Some(&Value::Null));

    let share_id = server.make_public().await;
    let while_public = server.save(2, LIBRARY_DOCUMENT).await.json();
    assert_eq!(while_public["revision"], 3);
    assert_eq!(while_public["visibility"], "public");
    assert_eq!(while_public["share_id"], share_id);

    let new_share_id = share_id_of(&server.make_new_link().await.json());
    let after_new_link = server.save(3, LIBRARY_DOCUMENT).await.json();
    assert_eq!(after_new_link["share_id"], new_share_id);

    server.set_visibility("private").await;
    let private_again = server.save(4, LIBRARY_DOCUMENT).await.json();
    assert_eq!(private_again["visibility"], "private");
    assert_eq!(private_again.get("share_id"), Some(&Value::Null));
}

// AC: SH-01.1
#[tokio::test]
async fn any_other_visibility_is_refused_and_changes_nothing() {
    let server = SharingServer::start("invalid-visibility").await;
    for body in [
        r#"{"visibility":"Public"}"#,
        r#"{"visibility":"team"}"#,
        r#"{"visibility":""}"#,
        r#"{"visibility":null}"#,
        r#"{"visibility":true}"#,
        r#"{"visibility":["public"]}"#,
        "{}",
    ] {
        let answer = server
            .send(
                Method::PUT,
                &visibility_path(),
                Some(body),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_visibility", "{body}");
    }
    let not_json = server
        .send(
            Method::PUT,
            &visibility_path(),
            Some("public"),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(not_json.status, StatusCode::BAD_REQUEST);
    assert_eq!(not_json.error_code(), "invalid_json");
    assert_eq!(server.owner_diagram().await["visibility"], "private");
}

// AC: SH-01.1
#[tokio::test]
async fn two_requests_at_once_give_one_share_id() {
    let server = SharingServer::start("at-once").await;
    let (first, second, third) = tokio::join!(
        server.make_public(),
        server.make_public(),
        server.make_public()
    );
    assert!(first == second && second == third, "one share id");
    assert_eq!(server.owner_diagram().await["share_id"], first);
}

// AC: SH-01.2
#[tokio::test]
async fn a_share_id_answers_the_saved_document_to_a_stranger_and_nothing_about_the_owner() {
    let server = SharingServer::start("shared-document").await;
    let share_id = server.make_public().await;
    let document = respaced_library();
    server.clock.set(fixed_now() + Duration::hours(1));
    server.save(1, &document).await;

    let answer = server.read_shared(&share_id).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.header(SET_COOKIE).is_none());
    let owner_diagram = server.owner_diagram().await;
    // The whole answer, byte for byte: three fields, the last one the document as it was sent.
    let expected_body = format!(
        "{{\"revision\":2,\"updated_at\":{},\"document\":{}}}",
        owner_diagram["updated_at"],
        document.trim()
    );
    assert!(
        String::from_utf8_lossy(&answer.body) == expected_body,
        "the answer is the revision, the time and the stored document only"
    );

    let owner_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let whole_answer = format!(
        "{:?} {}",
        answer.headers,
        String::from_utf8_lossy(&answer.body)
    );
    for private_text in [
        owner_id.as_str(),
        OWNER_NAME,
        OWNER_EMAIL,
        "is_favorite",
        "thumbnail",
        "owner",
    ] {
        assert!(
            !whole_answer.contains(private_text),
            "the answer holds something about the owner"
        );
    }

    // The same to everyone: the owner's session changes nothing in it.
    let owner_answer = server
        .send(
            Method::GET,
            &format!("/api/shared/{share_id}"),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert!(owner_answer == answer, "the owner reads the same answer");
}

// AC: SH-01.2
#[tokio::test]
async fn a_held_revision_answers_304_until_the_next_save() {
    let server = SharingServer::start("entity-tag").await;
    let share_id = server.make_public().await;
    let first_answer = server.read_shared(&share_id).await;
    let entity_tag = first_answer
        .header(ETAG)
        .expect("the answer has an ETag")
        .to_owned();
    assert_eq!(first_answer.header(CACHE_CONTROL), Some("no-cache"));

    let read_holding = async |held_tags: &str| {
        let request = Request::get(format!("/api/shared/{share_id}"))
            .header(IF_NONE_MATCH, held_tags)
            .body(Body::empty())
            .expect("the request is valid");
        server.send_request(request).await
    };
    let strong_tag = entity_tag.trim_start_matches("W/").to_owned();
    for held_tags in [
        entity_tag.clone(),
        strong_tag,
        format!("\"other\", {entity_tag}"),
        "*".to_owned(),
    ] {
        let answer = read_holding(&held_tags).await;
        assert_eq!(answer.status, StatusCode::NOT_MODIFIED, "{held_tags}");
        assert!(answer.body.is_empty(), "{held_tags}");
        assert_eq!(answer.header(ETAG), Some(entity_tag.as_str()));
    }
    assert_eq!(read_holding("W/\"99\"").await.status, StatusCode::OK);

    server.save(1, &respaced_library()).await;
    let after_save = read_holding(&entity_tag).await;
    assert_eq!(after_save.status, StatusCode::OK);
    assert_eq!(after_save.json()["revision"], 2);
    assert_ne!(after_save.header(ETAG), Some(entity_tag.as_str()));

    // A held revision opens nothing once the diagram is private.
    server.set_visibility("private").await;
    assert_eq!(read_holding("*").await.status, StatusCode::NOT_FOUND);
}

// AC: SH-01.3
#[tokio::test]
async fn every_share_id_that_opens_nothing_answers_the_same_404() {
    let server = SharingServer::start("not-shared").await;
    let unknown = server.read_shared(UNKNOWN_SHARE_ID).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown.error_code(), "not_found");

    let old_share_id = server.make_public().await;
    assert_eq!(
        server.read_shared(&old_share_id).await.status,
        StatusCode::OK
    );
    server.set_visibility("private").await;
    let too_long = "a".repeat(200);
    let cases = [
        ("made private again", old_share_id.as_str()),
        ("too short", "abc"),
        ("200 characters", &too_long),
        ("the diagram's own id", LIBRARY_ID),
        ("a zero byte", "AAAAAAAAAAAAAAAAAAAAA%00"),
        ("not Unicode", "%FF"),
    ];
    for (case, share_id) in cases {
        assert!(
            server.read_shared(share_id).await == unknown,
            "{case}: the same status, headers and body"
        );
    }

    let new_share_id = server.make_public().await;
    assert!(new_share_id != old_share_id, "a new share id");
    assert_eq!(
        server.read_shared(&new_share_id).await.status,
        StatusCode::OK
    );
    assert!(server.read_shared(&old_share_id).await == unknown);
}

// AC: SH-01.4
#[tokio::test]
async fn a_public_diagram_opens_nothing_else_to_a_stranger_or_another_user() {
    let server = SharingServer::start("nothing-else").await;
    let share_id = server.make_public().await;
    let before = server.owner_diagram().await;

    let page = server
        .send(Method::GET, &format!("/d/{LIBRARY_ID}"), None, None)
        .await;
    assert_eq!(page.status, StatusCode::SEE_OTHER);
    assert_eq!(
        page.header(LOCATION),
        Some(format!("/login?next=%2Fd%2F{LIBRARY_ID}").as_str())
    );

    let thumbnail_path = format!("{}/thumbnail", diagram_path());
    let requests = [
        (Method::GET, diagram_path(), None),
        (
            Method::PUT,
            format!("{}?base_revision=1", diagram_path()),
            Some(LIBRARY_DOCUMENT),
        ),
        (Method::DELETE, diagram_path(), None),
        (Method::GET, thumbnail_path.clone(), None),
        (
            Method::PUT,
            format!("{thumbnail_path}?revision=1"),
            Some("image"),
        ),
        (
            Method::PUT,
            visibility_path(),
            Some(r#"{"visibility":"private"}"#),
        ),
        (
            Method::PUT,
            visibility_path(),
            Some(r#"{"visibility":"public"}"#),
        ),
        (Method::POST, share_link_path(), None),
        (
            Method::PUT,
            format!("{}/share-image?revision=1", diagram_path()),
            Some("image"),
        ),
    ];
    for (method, path, body) in requests {
        let signed_out = server.send(method.clone(), &path, body, None).await;
        assert_eq!(
            signed_out.status,
            StatusCode::UNAUTHORIZED,
            "{method} {path}"
        );
        assert_eq!(signed_out.error_code(), "unauthenticated");
        let other_user = server
            .send(method.clone(), &path, body, Some(&server.member_token))
            .await;
        assert_eq!(other_user.status, StatusCode::NOT_FOUND, "{method} {path}");
        assert_eq!(other_user.error_code(), "not_found");
    }

    for method in [Method::PUT, Method::POST, Method::PATCH, Method::DELETE] {
        for session_token in [None, Some(server.owner_token.as_str())] {
            let mut answers = Vec::new();
            for id in [share_id.as_str(), UNKNOWN_SHARE_ID] {
                let path = format!("/api/shared/{id}");
                answers.push(
                    server
                        .send(method.clone(), &path, Some("{}"), session_token)
                        .await,
                );
            }
            assert_eq!(answers[0].status, StatusCode::METHOD_NOT_ALLOWED);
            assert!(answers[0] == answers[1], "{method} tells no ids apart");
        }
    }
    assert_eq!(server.owner_diagram().await, before);
}

// AC: SH-01.8
#[tokio::test]
async fn deleting_a_public_diagram_deletes_its_share_id() {
    let server = SharingServer::start("delete").await;
    let share_id = server.make_public().await;
    let deleted = server
        .send(
            Method::DELETE,
            &diagram_path(),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(
        server.read_shared(&share_id).await == server.read_shared(UNKNOWN_SHARE_ID).await,
        "the same answer as an unknown share id"
    );
    let rows_with_the_share_id = server
        .database
        .count(
            "SELECT COUNT(*) FROM diagrams WHERE share_id = ?",
            &[&share_id],
        )
        .await;
    assert_eq!(rows_with_the_share_id, 0);
}

// AC: SH-02.4
#[tokio::test]
async fn a_new_link_replaces_the_share_id_of_a_public_diagram_only() {
    let server = SharingServer::start("new-link").await;
    let while_private = server.make_new_link().await;
    assert_eq!(while_private.status, StatusCode::CONFLICT);
    assert_eq!(while_private.error_code(), "diagram_private");

    let old_share_id = server.make_public().await;
    let before = server.owner_diagram().await;
    server.clock.set(fixed_now() + Duration::hours(1));
    let new_link = server.make_new_link().await;
    assert_eq!(new_link.status, StatusCode::OK);
    let new_share_id = share_id_of(&new_link.json());
    assert_eq!(
        new_link.json(),
        json!({ "visibility": "public", "share_id": new_share_id })
    );
    assert!(new_share_id != old_share_id, "a new share id");

    assert_eq!(
        server.read_shared(&old_share_id).await.status,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        server.read_shared(&new_share_id).await.status,
        StatusCode::OK
    );
    let after = server.owner_diagram().await;
    assert_eq!(after["share_id"], new_share_id);
    assert_eq!(after["revision"], before["revision"]);
    assert_eq!(after["updated_at"], before["updated_at"]);
}

// AC: DC-01.4
#[tokio::test]
async fn the_owner_asks_whether_there_is_a_newer_save() {
    let server = SharingServer::start("owner-entity-tag").await;
    let read_holding = async |held_tag: Option<&str>| {
        let mut request = Request::get(diagram_path()).header(
            COOKIE,
            format!("dbtablesketch_session={}", server.owner_token),
        );
        if let Some(held_tag) = held_tag {
            request = request.header(IF_NONE_MATCH, held_tag);
        }
        let request = request.body(Body::empty()).expect("the request is valid");
        server.send_request(request).await
    };
    let tag_of = |answer: &Answer| {
        answer
            .header(ETAG)
            .expect("the answer has an ETag")
            .to_owned()
    };

    let first_answer = read_holding(None).await;
    assert_eq!(first_answer.status, StatusCode::OK);
    assert_eq!(first_answer.header(CACHE_CONTROL), Some("no-cache"));
    let first_tag = tag_of(&first_answer);
    let held = read_holding(Some(&first_tag)).await;
    assert_eq!(held.status, StatusCode::NOT_MODIFIED);
    assert!(held.body.is_empty());

    // Who can look at it is in the answer too, and changes without a save.
    server.make_public().await;
    let public_answer = read_holding(Some(&first_tag)).await;
    assert_eq!(public_answer.status, StatusCode::OK);
    assert_eq!(public_answer.json()["visibility"], "public");
    assert_eq!(server.make_new_link().await.status, StatusCode::OK);
    let new_link_answer = read_holding(Some(&tag_of(&public_answer))).await;
    assert_eq!(new_link_answer.status, StatusCode::OK);

    server.save(1, LIBRARY_DOCUMENT).await;
    let saved_answer = read_holding(Some(&tag_of(&new_link_answer))).await;
    assert_eq!(saved_answer.status, StatusCode::OK);
    assert_eq!(saved_answer.json()["revision"], 2);
}
