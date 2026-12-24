//! The diagrams repository (SV-06) on a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): create, find, save from a base revision, delete,
//! list and the thumbnails, each scoped to the owner. These back SV-06.1 to SV-06.6, SV-06.13 and
//! SV-06.14, whose API tests name them.

mod common;

use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListFields, DiagramRepository, NewDiagram, SaveOutcome,
    StoredDiagram, ThumbnailOutcome,
};
use dbtablesketch_server::features::sharing::repository::DiagramAccess;
use time::{Duration, OffsetDateTime};

use common::{TestDatabase, fixed_now, test_database};

/// The user every test stores diagrams for.
const OWNER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

/// A second user, whose diagrams the owner never sees.
const OTHER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// The diagram most tests store.
const DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000d1";

/// A database with the owner and the other user stored.
async fn database_with_two_users(test_name: &str) -> TestDatabase {
    let database = test_database(&format!("diagram-repository-{test_name}")).await;
    for (user_id, name, email) in [
        (OWNER_USER_ID, "Ada Lovelace", "ada@example.com"),
        (OTHER_USER_ID, "Grace Hopper", "grace@example.com"),
    ] {
        database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, ?, ?, 'not-a-hash', 'member', ?, ?)",
                &[
                    user_id,
                    name,
                    email,
                    "2026-12-13T09:30:00Z",
                    "2026-12-13T09:30:00Z",
                ],
            )
            .await;
    }
    database
}

/// The repository the database's ports hold.
fn diagrams(database: &TestDatabase) -> &dyn DiagramRepository {
    database.database.diagrams.as_ref()
}

/// A document as the editor would send it, with the given name.
fn document_text(diagram_id: &str, name: &str) -> String {
    format!("{{\"format_version\":1,\"id\":\"{diagram_id}\",\"name\":\"{name}\",\"tables\":[]}}")
}

/// List fields with the given name and table count.
fn list_fields(name: &str, table_count: i64) -> DiagramListFields {
    DiagramListFields {
        name: name.to_owned(),
        description: format!("About {name}"),
        dialect: "postgresql".to_owned(),
        table_count,
    }
}

/// A new diagram of `owner_user_id` created at `created_at`.
fn new_diagram(
    owner_user_id: &str,
    diagram_id: &str,
    name: &str,
    created_at: OffsetDateTime,
) -> NewDiagram {
    NewDiagram {
        id: diagram_id.to_owned(),
        owner_user_id: owner_user_id.to_owned(),
        document: document_text(diagram_id, name),
        list_fields: list_fields(name, 1),
        created_at,
    }
}

/// A change to the diagram that renames it, saved at `updated_at`.
fn renaming_change(name: &str, updated_at: OffsetDateTime) -> DiagramChange {
    DiagramChange {
        document: document_text(DIAGRAM_ID, name),
        list_fields: list_fields(name, 2),
        updated_at,
    }
}

/// Stores the owner's diagram `DIAGRAM_ID` named `Online shop` at the fixed time.
async fn create_owner_diagram(database: &TestDatabase) {
    let outcome = diagrams(database)
        .create(new_diagram(
            OWNER_USER_ID,
            DIAGRAM_ID,
            "Online shop",
            fixed_now(),
        ))
        .await
        .expect("the diagram is stored");
    assert_eq!(
        outcome,
        CreateOutcome::Created {
            revision: 1,
            updated_at: fixed_now(),
        }
    );
}

/// The owner's diagram `DIAGRAM_ID` as stored now.
async fn find_owner_diagram(database: &TestDatabase) -> Option<StoredDiagram> {
    diagrams(database)
        .find(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the diagram is read")
}

#[tokio::test]
async fn a_created_diagram_is_found_at_revision_1_with_its_document_byte_for_byte() {
    let database = database_with_two_users("created-diagram").await;
    let long_note = "Orders, payments and shipments. ".repeat(4_000);
    let document = format!(
        "{{\"format_version\":1,\"id\":\"{DIAGRAM_ID}\",\"name\":\"Bücher und Café 🛒 注文\",\
         \"note\":\"{long_note}\",  \"tables\" : [ ]}}\n"
    );

    let outcome = diagrams(&database)
        .create(NewDiagram {
            document: document.clone(),
            ..new_diagram(OWNER_USER_ID, DIAGRAM_ID, "Bücher und Café", fixed_now())
        })
        .await
        .expect("the diagram is stored");

    assert_eq!(
        outcome,
        CreateOutcome::Created {
            revision: 1,
            updated_at: fixed_now(),
        }
    );
    assert_eq!(
        find_owner_diagram(&database).await,
        Some(StoredDiagram {
            id: DIAGRAM_ID.to_owned(),
            revision: 1,
            document,
            updated_at: fixed_now(),
            access: DiagramAccess::private(),
        })
    );
}

#[tokio::test]
async fn creating_a_diagram_with_an_id_any_user_has_answers_already_exists_and_keeps_the_first() {
    let database = database_with_two_users("existing-id").await;
    create_owner_diagram(&database).await;

    for (owner_user_id, owner_label) in [
        (OWNER_USER_ID, "the same owner"),
        (OTHER_USER_ID, "another user"),
    ] {
        let outcome = diagrams(&database)
            .create(new_diagram(
                owner_user_id,
                DIAGRAM_ID,
                "Another shop",
                fixed_now() + Duration::seconds(1),
            ))
            .await
            .expect("the create runs");
        assert_eq!(outcome, CreateOutcome::AlreadyExists, "{owner_label}");
    }

    let stored = find_owner_diagram(&database)
        .await
        .expect("the first diagram is kept");
    assert_eq!(stored.revision, 1);
    assert_eq!(stored.document, document_text(DIAGRAM_ID, "Online shop"));
    assert_eq!(stored.updated_at, fixed_now());
    let other_user_find = diagrams(&database)
        .find(OTHER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the find runs");
    assert_eq!(other_user_find, None);
}

#[tokio::test]
async fn saving_from_the_stored_revision_stores_revision_2_and_the_new_document() {
    let database = database_with_two_users("save-stored-revision").await;
    create_owner_diagram(&database).await;
    let saved_at = fixed_now() + Duration::minutes(5);

    let outcome = diagrams(&database)
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Online shop v2", saved_at),
        )
        .await
        .expect("the save runs");

    assert_eq!(
        outcome,
        SaveOutcome::Saved {
            revision: 2,
            updated_at: saved_at,
            access: DiagramAccess::private(),
        }
    );
    assert_eq!(
        find_owner_diagram(&database).await,
        Some(StoredDiagram {
            id: DIAGRAM_ID.to_owned(),
            revision: 2,
            document: document_text(DIAGRAM_ID, "Online shop v2"),
            updated_at: saved_at,
            access: DiagramAccess::private(),
        })
    );
    let listed = diagrams(&database)
        .list(OWNER_USER_ID)
        .await
        .expect("the list is read");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].list_fields, list_fields("Online shop v2", 2));
    assert_eq!(listed[0].created_at, fixed_now());
}

#[tokio::test]
async fn saving_from_an_old_revision_answers_the_stored_revision_and_changes_nothing() {
    let database = database_with_two_users("save-old-revision").await;
    create_owner_diagram(&database).await;
    let first_saved_at = fixed_now() + Duration::minutes(1);
    diagrams(&database)
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Saved first", first_saved_at),
        )
        .await
        .expect("the first save runs");

    let outcome = diagrams(&database)
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change(
                "Saved from an old revision",
                fixed_now() + Duration::minutes(2),
            ),
        )
        .await
        .expect("the second save runs");

    assert_eq!(
        outcome,
        SaveOutcome::RevisionConflict { stored_revision: 2 }
    );
    assert_eq!(
        find_owner_diagram(&database).await,
        Some(StoredDiagram {
            id: DIAGRAM_ID.to_owned(),
            revision: 2,
            document: document_text(DIAGRAM_ID, "Saved first"),
            updated_at: first_saved_at,
            access: DiagramAccess::private(),
        })
    );
}

#[tokio::test]
async fn two_saves_started_together_from_the_same_revision_give_one_saved_and_one_conflict() {
    let database = database_with_two_users("saves-together").await;
    create_owner_diagram(&database).await;
    let repository = diagrams(&database);

    let (first_outcome, second_outcome) = tokio::join!(
        repository.save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("First tab", fixed_now() + Duration::seconds(1)),
        ),
        repository.save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Second tab", fixed_now() + Duration::seconds(2)),
        ),
    );
    let outcomes = [
        first_outcome.expect("the first save runs"),
        second_outcome.expect("the second save runs"),
    ];

    let saved_count = outcomes
        .iter()
        .filter(|outcome| matches!(outcome, SaveOutcome::Saved { revision: 2, .. }))
        .count();
    let conflict_count = outcomes
        .iter()
        .filter(|outcome| **outcome == SaveOutcome::RevisionConflict { stored_revision: 2 })
        .count();
    assert_eq!((saved_count, conflict_count), (1, 1), "{outcomes:?}");
    let stored = find_owner_diagram(&database)
        .await
        .expect("the diagram is kept");
    assert_eq!(stored.revision, 2);
}

#[tokio::test]
async fn another_users_diagram_is_missing_to_save_find_and_delete() {
    let database = database_with_two_users("other-user").await;
    create_owner_diagram(&database).await;
    let repository = diagrams(&database);

    let save_outcome = repository
        .save(
            OTHER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Not mine", fixed_now() + Duration::minutes(1)),
        )
        .await
        .expect("the save runs");
    let found = repository
        .find(OTHER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the find runs");
    let is_deleted = repository
        .delete(OTHER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the delete runs");
    let listed = repository
        .list(OTHER_USER_ID)
        .await
        .expect("the list is read");

    assert_eq!(save_outcome, SaveOutcome::NotFound);
    assert_eq!(found, None);
    assert!(!is_deleted);
    assert!(listed.is_empty());
    let stored = find_owner_diagram(&database)
        .await
        .expect("the owner's diagram is kept");
    assert_eq!(stored.revision, 1);
    assert_eq!(stored.document, document_text(DIAGRAM_ID, "Online shop"));
}

#[tokio::test]
async fn a_missing_diagram_is_not_found_to_save() {
    let database = database_with_two_users("missing-save").await;

    let outcome = diagrams(&database)
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Never created", fixed_now()),
        )
        .await
        .expect("the save runs");

    assert_eq!(outcome, SaveOutcome::NotFound);
}

#[tokio::test]
async fn a_deleted_diagram_is_no_longer_found() {
    let database = database_with_two_users("deleted").await;
    create_owner_diagram(&database).await;
    let repository = diagrams(&database);

    let is_deleted = repository
        .delete(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the delete runs");
    let is_deleted_again = repository
        .delete(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the second delete runs");

    assert!(is_deleted);
    assert!(!is_deleted_again);
    assert_eq!(find_owner_diagram(&database).await, None);
    assert_eq!(
        database.count("SELECT COUNT(*) FROM diagrams", &[]).await,
        0
    );
}

#[tokio::test]
async fn the_list_holds_only_the_owners_diagrams_newest_first() {
    let database = database_with_two_users("list").await;
    let repository = diagrams(&database);
    let diagram_ids = [
        "0193b8a0-0000-7000-8000-0000000000a1",
        "0193b8a0-0000-7000-8000-0000000000a2",
        "0193b8a0-0000-7000-8000-0000000000a3",
    ];
    for (index, diagram_id) in diagram_ids.iter().enumerate() {
        let created_at = fixed_now() + Duration::seconds(index as i64);
        repository
            .create(new_diagram(
                OWNER_USER_ID,
                diagram_id,
                &format!("Diagram {index}"),
                created_at,
            ))
            .await
            .expect("the diagram is stored");
    }
    repository
        .create(new_diagram(
            OTHER_USER_ID,
            "0193b8a0-0000-7000-8000-0000000000b1",
            "Not the owner's",
            fixed_now() + Duration::minutes(1),
        ))
        .await
        .expect("the other user's diagram is stored");

    let listed = repository
        .list(OWNER_USER_ID)
        .await
        .expect("the list is read");

    let listed_ids: Vec<&str> = listed.iter().map(|entry| entry.id.as_str()).collect();
    assert_eq!(listed_ids, [diagram_ids[2], diagram_ids[1], diagram_ids[0]]);
    assert_eq!(listed[0].revision, 1);
    assert_eq!(listed[0].list_fields, list_fields("Diagram 2", 1));
    assert_eq!(listed[0].created_at, fixed_now() + Duration::seconds(2));
    assert_eq!(listed[0].updated_at, fixed_now() + Duration::seconds(2));
    assert_eq!(listed[0].thumbnail_revision, None);
    assert!(listed.iter().all(|entry| !entry.is_favorite));
}

#[tokio::test]
async fn the_list_marks_only_the_owners_own_favorites() {
    let database = database_with_two_users("list-favorites").await;
    create_owner_diagram(&database).await;
    let favorite_id = "0193b8a0-0000-7000-8000-0000000000d2";
    diagrams(&database)
        .create(new_diagram(
            OWNER_USER_ID,
            favorite_id,
            "Favorite",
            fixed_now() + Duration::minutes(1),
        ))
        .await
        .expect("the second diagram is stored");
    // The other user's favorite row on the first diagram does not mark it for the owner.
    for (diagram_id, user_id) in [(favorite_id, OWNER_USER_ID), (DIAGRAM_ID, OTHER_USER_ID)] {
        database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) VALUES (?, ?, ?)",
                &[diagram_id, user_id, "2026-12-16T10:00:00Z"],
            )
            .await;
    }

    let listed = diagrams(&database)
        .list(OWNER_USER_ID)
        .await
        .expect("the list is read");

    let favorites: Vec<(&str, bool)> = listed
        .iter()
        .map(|entry| (entry.id.as_str(), entry.is_favorite))
        .collect();
    assert_eq!(favorites, [(favorite_id, true), (DIAGRAM_ID, false)]);
}

#[tokio::test]
async fn the_list_orders_times_with_fractions_of_a_second_by_time() {
    let database = database_with_two_users("list-fractions").await;
    let repository = diagrams(&database);
    // As RFC 3339 text these sort out of time order: `...00.5Z` and `...00.55Z` before `...00Z`.
    let created_times = [
        ("0193b8a0-0000-7000-8000-0000000000c1", fixed_now()),
        (
            "0193b8a0-0000-7000-8000-0000000000c2",
            fixed_now() + Duration::milliseconds(500),
        ),
        (
            "0193b8a0-0000-7000-8000-0000000000c3",
            fixed_now() + Duration::milliseconds(550),
        ),
    ];
    for (diagram_id, created_at) in created_times {
        repository
            .create(new_diagram(OWNER_USER_ID, diagram_id, "Timed", created_at))
            .await
            .expect("the diagram is stored");
    }

    let listed = repository
        .list(OWNER_USER_ID)
        .await
        .expect("the list is read");

    let listed_ids: Vec<&str> = listed.iter().map(|entry| entry.id.as_str()).collect();
    assert_eq!(
        listed_ids,
        [
            "0193b8a0-0000-7000-8000-0000000000c3",
            "0193b8a0-0000-7000-8000-0000000000c2",
            "0193b8a0-0000-7000-8000-0000000000c1",
        ]
    );
}

#[tokio::test]
async fn deleting_a_user_deletes_their_diagrams() {
    let database = database_with_two_users("user-deleted").await;
    create_owner_diagram(&database).await;
    diagrams(&database)
        .create(new_diagram(
            OTHER_USER_ID,
            "0193b8a0-0000-7000-8000-0000000000b1",
            "Grace's diagram",
            fixed_now(),
        ))
        .await
        .expect("the other user's diagram is stored");

    database
        .execute("DELETE FROM users WHERE id = ?", &[OWNER_USER_ID])
        .await;

    assert_eq!(find_owner_diagram(&database).await, None);
    assert_eq!(
        database
            .count(
                "SELECT COUNT(*) FROM diagrams WHERE owner_user_id = ?",
                &[OWNER_USER_ID]
            )
            .await,
        0
    );
    assert_eq!(
        database.count("SELECT COUNT(*) FROM diagrams", &[]).await,
        1
    );
}

/// Stores `image` as the owner's diagram's thumbnail of `revision`, `seconds` after the fixed time.
async fn save_owner_thumbnail(
    database: &TestDatabase,
    revision: i64,
    image: &[u8],
    seconds: i64,
) -> ThumbnailOutcome {
    diagrams(database)
        .save_thumbnail(
            OWNER_USER_ID,
            DIAGRAM_ID,
            revision,
            image.to_vec(),
            fixed_now() + Duration::seconds(seconds),
        )
        .await
        .expect("the thumbnail statement runs")
}

/// The owner's diagram's stored thumbnail.
async fn find_owner_thumbnail(database: &TestDatabase) -> Option<Vec<u8>> {
    diagrams(database)
        .find_thumbnail(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the thumbnail is read")
}

/// The owner's diagram's thumbnail revision as the list gives it.
async fn listed_thumbnail_revision(database: &TestDatabase) -> Option<i64> {
    diagrams(database)
        .list(OWNER_USER_ID)
        .await
        .expect("the list is read")[0]
        .thumbnail_revision
}

#[tokio::test]
async fn a_thumbnail_is_replaced_by_its_own_revision_or_a_newer_one_and_never_by_an_older_one() {
    let database = database_with_two_users("thumbnail-revisions").await;
    create_owner_diagram(&database).await;
    diagrams(&database)
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            1,
            renaming_change("Renamed", fixed_now()),
        )
        .await
        .expect("the diagram is saved");
    assert_eq!(find_owner_thumbnail(&database).await, None);
    assert_eq!(listed_thumbnail_revision(&database).await, None);

    assert_eq!(
        save_owner_thumbnail(&database, 1, b"first", 1).await,
        ThumbnailOutcome::Saved
    );
    assert_eq!(
        find_owner_thumbnail(&database).await.as_deref(),
        Some(&b"first"[..])
    );
    assert_eq!(listed_thumbnail_revision(&database).await, Some(1));

    assert_eq!(
        save_owner_thumbnail(&database, 2, b"second", 2).await,
        ThumbnailOutcome::Saved
    );
    assert_eq!(
        save_owner_thumbnail(&database, 1, b"late first", 3).await,
        ThumbnailOutcome::Outdated { stored_revision: 2 }
    );
    assert_eq!(
        find_owner_thumbnail(&database).await.as_deref(),
        Some(&b"second"[..])
    );

    // The same revision rendered again replaces the stored one.
    assert_eq!(
        save_owner_thumbnail(&database, 2, b"second again", 4).await,
        ThumbnailOutcome::Saved
    );
    assert_eq!(
        find_owner_thumbnail(&database).await.as_deref(),
        Some(&b"second again"[..])
    );
    assert_eq!(listed_thumbnail_revision(&database).await, Some(2));
    assert_eq!(
        database
            .count("SELECT COUNT(*) FROM diagram_thumbnails", &[])
            .await,
        1
    );
}

#[tokio::test]
async fn another_users_or_a_missing_diagram_has_no_thumbnail_to_save_or_find() {
    let database = database_with_two_users("thumbnail-owner").await;
    create_owner_diagram(&database).await;
    assert_eq!(
        save_owner_thumbnail(&database, 1, b"owner", 0).await,
        ThumbnailOutcome::Saved
    );

    for (case, user_id, diagram_id) in [
        ("another user", OTHER_USER_ID, DIAGRAM_ID),
        (
            "a missing diagram",
            OWNER_USER_ID,
            "0193b8a0-0000-7000-8000-0000000000ff",
        ),
    ] {
        let outcome = diagrams(&database)
            .save_thumbnail(user_id, diagram_id, 1, b"not theirs".to_vec(), fixed_now())
            .await
            .expect("the thumbnail statement runs");
        assert_eq!(outcome, ThumbnailOutcome::NotFound, "{case}");
        let found = diagrams(&database)
            .find_thumbnail(user_id, diagram_id)
            .await
            .expect("the thumbnail is read");
        assert_eq!(found, None, "{case}");
    }
    assert_eq!(
        find_owner_thumbnail(&database).await.as_deref(),
        Some(&b"owner"[..])
    );
}

#[tokio::test]
async fn deleting_a_diagram_deletes_its_thumbnail() {
    let database = database_with_two_users("thumbnail-delete").await;
    create_owner_diagram(&database).await;
    save_owner_thumbnail(&database, 1, b"image", 0).await;

    let deleted = diagrams(&database)
        .delete(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the diagram is deleted");

    assert!(deleted);
    assert_eq!(
        database
            .count("SELECT COUNT(*) FROM diagram_thumbnails", &[])
            .await,
        0
    );
}
