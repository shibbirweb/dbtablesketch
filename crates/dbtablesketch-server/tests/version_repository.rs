//! The versions repository (VH-01 to VH-03) on a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): tag, list, read and delete, each scoped to the
//! diagram's owner.

mod common;

use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListFields, NewDiagram, SaveOutcome,
};
use dbtablesketch_server::features::versions::repository::{
    NewVersion, TagOutcome, VersionListEntry, VersionRepository,
};
use time::{Duration, OffsetDateTime};

use common::{TestDatabase, fixed_now, test_database};

/// The user every test tags versions for.
const OWNER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

/// A second user, who never sees the owner's versions.
const OTHER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// The diagram most tests tag.
const DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000d1";

/// A second diagram of the owner.
const SECOND_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000d2";

/// A database with both users and the owner's two diagrams, each at revision 1.
async fn database_with_diagrams(test_name: &str) -> TestDatabase {
    let database = test_database(&format!("version-repository-{test_name}")).await;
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
    for diagram_id in [DIAGRAM_ID, SECOND_DIAGRAM_ID] {
        let outcome = database
            .database
            .diagrams
            .create(NewDiagram {
                id: diagram_id.to_owned(),
                owner_user_id: OWNER_USER_ID.to_owned(),
                document: document_text(1),
                list_fields: list_fields(),
                created_at: fixed_now(),
            })
            .await
            .expect("the diagram is stored");
        assert!(matches!(outcome, CreateOutcome::Created { .. }));
    }
    database
}

/// The repository the database's ports hold.
fn versions(database: &TestDatabase) -> &dyn VersionRepository {
    database.database.versions.as_ref()
}

/// The document the tests save as `revision`: `\u` escapes, uneven spaces, a line end and text
/// outside ASCII, which a parse and a second serialization would change.
fn document_text(revision: i64) -> String {
    format!(
        "{{\"format_version\":1,  \"name\" : \"B\\u00fccher und Caf\u{e9} \u{1f6d2} \u{6ce8}\u{6587}\",\
         \"note\":\"revision {revision}\",\t\"tables\" : [ ]}}\n"
    )
}

fn list_fields() -> DiagramListFields {
    DiagramListFields {
        name: "Online shop".to_owned(),
        description: String::new(),
        dialect: "postgresql".to_owned(),
        table_count: 0,
    }
}

/// The id of the test's version `number`; a higher number has a higher id.
fn version_id(number: i64) -> String {
    format!("0193b8a0-0000-7000-8000-{number:012}")
}

/// Version `number` of the diagram at `revision`, tagged at `created_at`.
fn new_version(number: i64, revision: i64, created_at: OffsetDateTime) -> NewVersion {
    NewVersion {
        id: version_id(number),
        diagram_id: DIAGRAM_ID.to_owned(),
        revision,
        name: format!("Version {number}"),
        note: String::new(),
        created_at,
    }
}

/// Tags `new_version` for the owner, which must store it.
async fn tag_version(database: &TestDatabase, new_version: NewVersion) {
    let outcome = versions(database)
        .tag(OWNER_USER_ID, new_version)
        .await
        .expect("the tag runs");
    assert_eq!(outcome, TagOutcome::Tagged);
}

/// Saves the owner's diagram from `base_revision` with the document of the next revision.
async fn save_next_revision(database: &TestDatabase, base_revision: i64) {
    let outcome = database
        .database
        .diagrams
        .save(
            OWNER_USER_ID,
            DIAGRAM_ID,
            base_revision,
            DiagramChange {
                document: document_text(base_revision + 1),
                list_fields: list_fields(),
                updated_at: fixed_now() + Duration::seconds(base_revision),
            },
        )
        .await
        .expect("the save runs");
    assert!(matches!(outcome, SaveOutcome::Saved { .. }), "{outcome:?}");
}

/// The owner's list of the diagram's versions, which the owner must have.
async fn list_versions(database: &TestDatabase) -> Vec<VersionListEntry> {
    versions(database)
        .list(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the list is read")
        .expect("the owner has the diagram")
}

/// The ids of the listed versions, in the list's order.
async fn listed_version_ids(database: &TestDatabase) -> Vec<String> {
    list_versions(database)
        .await
        .into_iter()
        .map(|version| version.id)
        .collect()
}

/// The document of the owner's version `number`.
async fn find_version_document(database: &TestDatabase, number: i64) -> Option<String> {
    versions(database)
        .find(OWNER_USER_ID, DIAGRAM_ID, &version_id(number))
        .await
        .expect("the version is read")
        .map(|version| version.document)
}

/// How many versions are stored, of every diagram.
async fn stored_version_count(database: &TestDatabase) -> i64 {
    database
        .count("SELECT COUNT(*) FROM diagram_versions", &[])
        .await
}

// AC: VH-03.3
#[tokio::test]
async fn vh_03_3_a_version_keeps_the_document_byte_for_byte_after_the_diagram_is_saved() {
    let database = database_with_diagrams("byte-for-byte").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;

    save_next_revision(&database, 1).await;

    assert_eq!(
        find_version_document(&database, 1).await,
        Some(document_text(1))
    );
    assert_eq!(find_version_document(&database, 2).await, None);
}

// AC: VH-01.5
#[tokio::test]
async fn vh_01_5_after_20_versions_and_50_saves_every_version_is_as_it_was_tagged() {
    let database = database_with_diagrams("20-versions-50-saves").await;
    for revision in 1..=50 {
        if revision <= 20 {
            let tagged_at = fixed_now() + Duration::seconds(revision);
            tag_version(&database, new_version(revision, revision, tagged_at)).await;
        }
        save_next_revision(&database, revision).await;
    }

    let expected_ids: Vec<String> = (1..=20).rev().map(version_id).collect();
    assert_eq!(listed_version_ids(&database).await, expected_ids);
    for number in 1..=20 {
        assert_eq!(
            find_version_document(&database, number).await,
            Some(document_text(number)),
            "version {number}"
        );
    }
}

// AC: VH-01.3
#[tokio::test]
async fn vh_01_3_a_revision_other_than_the_stored_one_conflicts_and_stores_nothing() {
    let database = database_with_diagrams("revision-conflict").await;
    save_next_revision(&database, 1).await;

    for (revision, revision_label) in [(1, "an older revision"), (3, "a newer revision")] {
        let outcome = versions(&database)
            .tag(OWNER_USER_ID, new_version(1, revision, fixed_now()))
            .await
            .expect("the tag runs");
        assert_eq!(
            outcome,
            TagOutcome::RevisionConflict { stored_revision: 2 },
            "{revision_label}"
        );
    }
    assert_eq!(stored_version_count(&database).await, 0);
}

// AC: VH-02.2
#[tokio::test]
async fn vh_02_2_the_list_has_every_field_newest_first_and_the_higher_id_first_on_a_tie() {
    let database = database_with_diagrams("list-order").await;
    assert_eq!(list_versions(&database).await, Vec::new());
    let half_second_later = fixed_now() + Duration::milliseconds(500);
    // Tagged out of order; as text, the time with a fraction sorts before the one without.
    tag_version(&database, new_version(2, 1, half_second_later)).await;
    tag_version(&database, new_version(4, 1, fixed_now())).await;
    tag_version(&database, new_version(3, 1, fixed_now())).await;
    save_next_revision(&database, 1).await;
    tag_version(
        &database,
        NewVersion {
            name: "Before the split".to_owned(),
            note: "Orders and payments\nin one table".to_owned(),
            ..new_version(1, 2, fixed_now() + Duration::seconds(1))
        },
    )
    .await;

    assert_eq!(
        listed_version_ids(&database).await,
        [1, 2, 4, 3].map(version_id)
    );
    assert_eq!(
        list_versions(&database).await[0],
        VersionListEntry {
            id: version_id(1),
            name: "Before the split".to_owned(),
            note: "Orders and payments\nin one table".to_owned(),
            revision: 2,
            created_at: fixed_now() + Duration::seconds(1),
            author_name: Some("Ada Lovelace".to_owned()),
        }
    );

    // One version is found with the same fields, and its document.
    let found = versions(&database)
        .find(OWNER_USER_ID, DIAGRAM_ID, &version_id(1))
        .await
        .expect("the version is read")
        .expect("the version is stored");
    assert_eq!(found.entry, list_versions(&database).await[0]);
    assert_eq!(found.document, document_text(2));
}

#[tokio::test]
async fn the_list_has_the_authors_name_of_now_and_none_without_an_author() {
    let database = database_with_diagrams("author-name").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;

    database
        .execute(
            "UPDATE users SET name = 'Ada King' WHERE id = ?",
            &[OWNER_USER_ID],
        )
        .await;
    assert_eq!(
        list_versions(&database).await[0].author_name.as_deref(),
        Some("Ada King")
    );

    // An author other than the owner, as teams will have, whose account is then deleted.
    database
        .execute(
            "UPDATE diagram_versions SET author_user_id = ?",
            &[OTHER_USER_ID],
        )
        .await;
    database
        .execute("DELETE FROM users WHERE id = ?", &[OTHER_USER_ID])
        .await;
    let listed = list_versions(&database).await;
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].author_name, None);
    assert_eq!(
        find_version_document(&database, 1).await,
        Some(document_text(1))
    );
}

// AC: VH-02.2
#[tokio::test]
async fn vh_02_2_another_users_or_an_unknown_diagram_is_missing_to_every_method() {
    let database = database_with_diagrams("other-user").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;
    let repository = versions(&database);

    for (user_id, diagram_id) in [
        (OTHER_USER_ID, DIAGRAM_ID),
        (OWNER_USER_ID, "0193b8a0-0000-7000-8000-0000000000d9"),
    ] {
        let tag_outcome = repository
            .tag(
                user_id,
                NewVersion {
                    diagram_id: diagram_id.to_owned(),
                    ..new_version(2, 1, fixed_now())
                },
            )
            .await
            .expect("the tag runs");
        assert_eq!(tag_outcome, TagOutcome::NotFound);
        let listed = repository
            .list(user_id, diagram_id)
            .await
            .expect("the list is read");
        assert_eq!(listed, None);
        let version = repository
            .find(user_id, diagram_id, &version_id(1))
            .await
            .expect("the find runs");
        assert_eq!(version, None);
        let is_deleted = repository
            .delete(user_id, diagram_id, &version_id(1))
            .await
            .expect("the delete runs");
        assert!(!is_deleted);
    }
    assert_eq!(listed_version_ids(&database).await, [version_id(1)]);
}

#[tokio::test]
async fn a_version_of_another_diagram_is_missing_to_find_and_delete() {
    let database = database_with_diagrams("other-diagram").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;
    let repository = versions(&database);

    let version = repository
        .find(OWNER_USER_ID, SECOND_DIAGRAM_ID, &version_id(1))
        .await
        .expect("the find runs");
    let is_deleted = repository
        .delete(OWNER_USER_ID, SECOND_DIAGRAM_ID, &version_id(1))
        .await
        .expect("the delete runs");
    let second_list = repository
        .list(OWNER_USER_ID, SECOND_DIAGRAM_ID)
        .await
        .expect("the list is read");

    assert_eq!(version, None);
    assert!(!is_deleted);
    assert_eq!(second_list, Some(Vec::new()));
    assert_eq!(listed_version_ids(&database).await, [version_id(1)]);
}

// AC: VH-02.3
#[tokio::test]
async fn vh_02_3_deleting_one_version_keeps_the_others_even_of_the_same_name() {
    let database = database_with_diagrams("delete-one").await;
    for number in 1..=3 {
        tag_version(
            &database,
            NewVersion {
                name: "Release".to_owned(),
                ..new_version(number, 1, fixed_now())
            },
        )
        .await;
    }

    for (is_deleted, attempt) in [(true, "the first delete"), (false, "the second delete")] {
        let answer = versions(&database)
            .delete(OWNER_USER_ID, DIAGRAM_ID, &version_id(2))
            .await
            .expect("the delete runs");
        assert_eq!(answer, is_deleted, "{attempt}");
    }

    assert_eq!(listed_version_ids(&database).await, [3, 1].map(version_id));
    assert_eq!(find_version_document(&database, 2).await, None);
    assert_eq!(
        find_version_document(&database, 3).await,
        Some(document_text(1))
    );
}

// AC: VH-01.5
#[tokio::test]
async fn vh_01_5_deleting_the_diagram_deletes_its_versions_and_no_others() {
    let database = database_with_diagrams("diagram-deleted").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;
    tag_version(
        &database,
        NewVersion {
            diagram_id: SECOND_DIAGRAM_ID.to_owned(),
            ..new_version(2, 1, fixed_now())
        },
    )
    .await;

    let is_deleted = database
        .database
        .diagrams
        .delete(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the delete runs");

    assert!(is_deleted);
    let listed = versions(&database)
        .list(OWNER_USER_ID, DIAGRAM_ID)
        .await
        .expect("the list is read");
    assert_eq!(listed, None);
    assert_eq!(find_version_document(&database, 1).await, None);
    assert_eq!(stored_version_count(&database).await, 1);
}

#[tokio::test]
async fn deleting_the_account_deletes_the_versions_of_its_diagrams() {
    let database = database_with_diagrams("account-deleted").await;
    tag_version(&database, new_version(1, 1, fixed_now())).await;

    let is_deleted = database
        .database
        .users
        .delete_account(OWNER_USER_ID)
        .await
        .expect("the account is deleted");

    assert!(is_deleted);
    assert_eq!(stored_version_count(&database).await, 0);
}
