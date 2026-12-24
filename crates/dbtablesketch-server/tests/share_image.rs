//! The share image (SH-04.2, SH-04.3, SH-01.8) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The images are small fake PNG bytes,
//! which the server never decodes. No assertion message prints a token.

mod common;

use axum::http::header::{ACCEPT_ENCODING, CACHE_CONTROL, CONTENT_TYPE, ETAG, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::sharing::repository::{ShareImage, ShareImageOutcome};
use dbtablesketch_server::features::sharing::routes::SHARE_IMAGE_BODY_LIMIT_BYTES;
use serde_json::json;

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_EMAIL, SharingServer, UNKNOWN_SHARE_ID,
    diagram_path, fake_png, share_id_of,
};

fn image_path(share_id: &str) -> String {
    format!("/api/shared/{share_id}/image.png")
}

async fn read_image(server: &SharingServer, share_id: &str) -> Answer {
    server
        .send(Method::GET, &image_path(share_id), None, None)
        .await
}

async fn stored_image_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM diagram_share_images", &[])
        .await
}

// AC: SH-04.2
#[tokio::test]
async fn a_png_is_stored_for_its_revision_and_a_stranger_reads_the_same_bytes() {
    let server = SharingServer::start("image-upload").await;
    let share_id = server.make_public().await;
    let before = server.owner_diagram().await;

    let uploaded = server.upload_share_image(1, fake_png(2_000, 1)).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
    assert!(uploaded.body.is_empty());
    assert!(read_image(&server, &share_id).await.body == fake_png(2_000, 1));

    // A second image of the same revision replaces it; parameters and case do not matter.
    let uploaded = server
        .upload_share_image_with(
            "?revision=1",
            Some("Image/PNG; q=1"),
            fake_png(2_000, 2),
            &server.owner_token,
        )
        .await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
    assert!(read_image(&server, &share_id).await.body == fake_png(2_000, 2));
    assert_eq!(server.owner_diagram().await, before);
}

// AC: SH-04.2
#[tokio::test]
async fn a_share_image_that_is_not_png_answers_415_and_keeps_the_stored_one() {
    let server = SharingServer::start("image-type").await;
    let share_id = server.make_public().await;
    server.upload_share_image(1, fake_png(2_000, 1)).await;
    for content_type in [
        Some("image/svg+xml"),
        Some("image/webp"),
        Some("text/html"),
        None,
    ] {
        let answer = server
            .upload_share_image_with(
                "?revision=1",
                content_type,
                fake_png(2_000, 2),
                &server.owner_token,
            )
            .await;
        assert_eq!(
            answer.status,
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "{content_type:?}"
        );
        assert_eq!(
            answer.json(),
            json!({ "error": {
                "code": "unsupported_media_type",
                "message": "Share images must be PNG images.",
            }})
        );
    }
    assert!(read_image(&server, &share_id).await.body == fake_png(2_000, 1));
}

// AC: SH-04.2
#[tokio::test]
async fn a_share_image_of_5_mib_is_taken_and_one_byte_more_answers_413() {
    let server = SharingServer::start("image-size").await;
    let share_id = server.make_public().await;
    assert_eq!(SHARE_IMAGE_BODY_LIMIT_BYTES, 5 * 1024 * 1024);

    let largest = fake_png(SHARE_IMAGE_BODY_LIMIT_BYTES, 1);
    let uploaded = server.upload_share_image(1, largest.clone()).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);

    let refused = server
        .upload_share_image(1, fake_png(SHARE_IMAGE_BODY_LIMIT_BYTES + 1, 2))
        .await;
    assert_eq!(refused.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(refused.error_code(), "body_too_large");
    assert!(read_image(&server, &share_id).await.body == largest);
}

// AC: SH-04.2
#[tokio::test]
async fn an_image_of_an_older_revision_answers_409_and_keeps_the_newer_one() {
    let server = SharingServer::start("image-outdated").await;
    let share_id = server.make_public().await;
    server.save(1, LIBRARY_DOCUMENT).await;
    server.upload_share_image(2, fake_png(2_000, 2)).await;

    let outdated = server.upload_share_image(1, fake_png(2_000, 1)).await;

    assert_eq!(outdated.status, StatusCode::CONFLICT);
    assert_eq!(
        outdated.json(),
        json!({ "error": {
            "code": "share_image_outdated",
            "message": "A share image of a newer revision is already stored.",
            "revision": 2,
        }})
    );
    assert!(read_image(&server, &share_id).await.body == fake_png(2_000, 2));
}

// AC: SH-04.2
#[tokio::test]
async fn a_revision_the_diagram_has_not_had_answers_422() {
    let server = SharingServer::start("image-revision").await;
    server.make_public().await;
    for query in ["?revision=2", "?revision=0", "?revision=one", ""] {
        let answer = server
            .upload_share_image_with(
                query,
                Some("image/png"),
                fake_png(2_000, 1),
                &server.owner_token,
            )
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(
            answer.json()["error"]["fields"]["revision"]["code"],
            "share_image_revision_invalid",
            "{query}"
        );
    }
    assert_eq!(stored_image_count(&server).await, 0);
}

// AC: SH-04.2
#[tokio::test]
async fn only_the_owner_of_a_public_diagram_can_upload_its_image() {
    let server = SharingServer::start("image-owner").await;
    let while_private = server.upload_share_image(1, fake_png(2_000, 1)).await;
    assert_eq!(while_private.status, StatusCode::CONFLICT);
    assert_eq!(while_private.error_code(), "diagram_private");

    server.make_public().await;
    // The owner check comes first: another content type is still 404.
    for content_type in ["image/png", "image/webp"] {
        let other_user = server
            .upload_share_image_with(
                "?revision=1",
                Some(content_type),
                fake_png(2_000, 1),
                &server.member_token,
            )
            .await;
        assert_eq!(other_user.status, StatusCode::NOT_FOUND);
        assert_eq!(other_user.error_code(), "not_found");
    }
    assert_eq!(stored_image_count(&server).await, 0);
}

// AC: SH-04.2
#[tokio::test]
async fn an_upload_that_reaches_the_storage_after_going_private_stores_nothing() {
    let server = SharingServer::start("image-late-upload").await;
    server.make_public().await;
    server.set_visibility("private").await;
    let owner_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let share_image = ShareImage {
        image: fake_png(2_000, 1),
        content_hash: "hash".to_owned(),
    };
    let sharing = server.database.state().sharing;
    for (diagram_id, expected_outcome) in [
        (LIBRARY_ID, ShareImageOutcome::Private),
        ("no-such-diagram", ShareImageOutcome::NotFound),
    ] {
        let outcome = sharing
            .save_share_image(&owner_id, diagram_id, 1, share_image.clone())
            .await
            .expect("the storage answers");
        assert_eq!(outcome, expected_outcome);
    }
    assert_eq!(stored_image_count(&server).await, 0);
}

// AC: SH-04.2
#[tokio::test]
async fn uploads_running_while_the_diagram_goes_private_leave_no_image() {
    let server = SharingServer::start("image-at-once").await;
    for _ in 0..5 {
        server.make_public().await;
        tokio::join!(
            server.upload_share_image(1, fake_png(200_000, 1)),
            server.upload_share_image(1, fake_png(200_000, 2)),
            server.set_visibility("private"),
            server.upload_share_image(1, fake_png(200_000, 3)),
        );
        assert_eq!(stored_image_count(&server).await, 0);
    }
}

// AC: SH-04.3
#[tokio::test]
async fn the_image_is_answered_as_png_and_304_while_it_is_the_same() {
    let server = SharingServer::start("image-read").await;
    let share_id = server.make_public().await;
    server.upload_share_image(1, fake_png(3_000, 7)).await;

    // As a browser asks: a PNG is never compressed again, so its strong `ETag` is of these bytes.
    let request = Request::get(image_path(&share_id))
        .header(ACCEPT_ENCODING, "gzip, br")
        .body(axum::body::Body::empty())
        .expect("the request is valid");
    let answer = server.send_request(request).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(answer.header(CONTENT_TYPE), Some("image/png"));
    assert_eq!(answer.header(CACHE_CONTROL), Some("no-cache"));
    assert!(answer.header(SET_COOKIE).is_none());
    assert!(answer.body == fake_png(3_000, 7));
    let entity_tag = answer.header(ETAG).expect("an ETag").to_owned();

    let held = server
        .read_holding(&image_path(&share_id), &entity_tag)
        .await;
    assert_eq!(held.status, StatusCode::NOT_MODIFIED);
    assert!(held.body.is_empty());
    assert_eq!(held.header(ETAG), Some(entity_tag.as_str()));

    // Another image of the same revision is another `ETag`.
    server.upload_share_image(1, fake_png(3_000, 8)).await;
    let replaced = server
        .read_holding(&image_path(&share_id), &entity_tag)
        .await;
    assert_eq!(replaced.status, StatusCode::OK);
    assert!(replaced.body == fake_png(3_000, 8));
    assert_ne!(replaced.header(ETAG), Some(entity_tag.as_str()));
}

// AC: SH-04.3
#[tokio::test]
async fn a_diagram_without_an_image_answers_as_a_share_id_that_opens_nothing() {
    let server = SharingServer::start("image-none").await;
    let share_id = server.make_public().await;
    let not_shared = server.read_shared(UNKNOWN_SHARE_ID).await;
    assert_eq!(not_shared.error_code(), "not_found");
    for id in [
        share_id.as_str(),
        UNKNOWN_SHARE_ID,
        "abc",
        LIBRARY_ID,
        "%FF",
    ] {
        assert!(read_image(&server, id).await == not_shared, "{id}");
    }
}

// AC: SH-04.3
#[tokio::test]
async fn going_private_and_a_new_link_delete_the_image() {
    let server = SharingServer::start("image-gone").await;
    let first_share_id = server.make_public().await;
    server.upload_share_image(1, fake_png(2_000, 1)).await;
    let not_shared = server.read_shared(UNKNOWN_SHARE_ID).await;

    server.set_visibility("private").await;
    assert_eq!(stored_image_count(&server).await, 0);
    assert!(read_image(&server, &first_share_id).await == not_shared);

    let second_share_id = server.make_public().await;
    assert!(read_image(&server, &second_share_id).await == not_shared);
    server.upload_share_image(1, fake_png(2_000, 2)).await;
    // Making it public again changes nothing, the image included.
    server.make_public().await;
    assert_eq!(
        read_image(&server, &second_share_id).await.status,
        StatusCode::OK
    );

    let new_link = server.make_new_link().await;
    assert_eq!(stored_image_count(&server).await, 0);
    for share_id in [second_share_id, share_id_of(&new_link.json())] {
        assert!(read_image(&server, &share_id).await == not_shared);
    }
}

// AC: SH-01.8
// AC: SH-04.3
#[tokio::test]
async fn deleting_a_public_diagram_deletes_its_image() {
    let server = SharingServer::start("image-delete").await;
    let share_id = server.make_public().await;
    server.upload_share_image(1, fake_png(2_000, 1)).await;
    let deleted = server
        .send(
            Method::DELETE,
            &diagram_path(),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(stored_image_count(&server).await, 0);
    assert_eq!(
        read_image(&server, &share_id).await.status,
        StatusCode::NOT_FOUND
    );
}
