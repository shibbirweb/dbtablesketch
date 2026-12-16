//! Deleting an account in the users repository (AC-02.3, AC-02.4) on a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): the user's sessions, diagrams (with
//! their favorites and thumbnails) and the user go in one transaction, all or nothing (decision D1
//! of the delete-account plan), and another user's rows stay.

mod common;

use dbtablesketch_server::features::accounts::repository::{MEMBER_ROLE, NewUser};
use dbtablesketch_server::features::auth::repository::NewSession;
use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramListFields, NewDiagram, ThumbnailOutcome,
};

use common::{TestDatabase, TestDatabaseKind, fixed_now, test_database};

/// The user whose account the tests delete.
const FIRST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

/// Another user, whose rows stay.
const SECOND_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// The first user's diagrams; the first one has a thumbnail and the second user's favorite.
const FIRST_USER_DIAGRAM_IDS: [&str; 2] = [
    "0193b8a0-0000-7000-8000-0000000000a1",
    "0193b8a0-0000-7000-8000-0000000000a2",
];

/// The second user's diagrams; the first one has the first user's favorite.
const SECOND_USER_DIAGRAM_IDS: [&str; 2] = [
    "0193b8a0-0000-7000-8000-0000000000b1",
    "0193b8a0-0000-7000-8000-0000000000b2",
];

/// The session hashes of the first and the second user.
const FIRST_USER_SESSION_HASH: &str = "first-user-session-hash";
const SECOND_USER_SESSION_HASH: &str = "second-user-session-hash";

/// The rows the tests compare before and after a deletion.
#[derive(Debug, PartialEq, Eq)]
struct RowCounts {
    first_user: i64,
    first_user_sessions: i64,
    first_user_diagrams: i64,
    first_user_thumbnails: i64,
    first_user_favorites: i64,
    favorites_on_first_user_diagrams: i64,
    second_user: i64,
    second_user_sessions: i64,
    second_user_diagrams: i64,
    second_user_favorites: i64,
}

/// A database with two members, each with two diagrams and a session, a thumbnail on the first
/// user's first diagram, and each user's favorite on the other's first diagram.
async fn database_with_two_accounts(test_name: &str) -> TestDatabase {
    let database = test_database(&format!("account-deletion-{test_name}")).await;
    for (user_id, name, email) in [
        (FIRST_USER_ID, "Ada Lovelace", "ada@example.com"),
        (SECOND_USER_ID, "Grace Hopper", "grace@example.com"),
    ] {
        let created_user = database
            .database
            .users
            .create_member(NewUser {
                id: user_id.to_owned(),
                name: name.to_owned(),
                email: email.to_owned(),
                password_hash: "stored-hash".to_owned(),
                role: MEMBER_ROLE.to_owned(),
                created_at: fixed_now(),
            })
            .await
            .expect("the user is stored");
        assert!(created_user.is_some(), "the user is new");
    }
    for (owner_user_id, diagram_ids) in [
        (FIRST_USER_ID, FIRST_USER_DIAGRAM_IDS),
        (SECOND_USER_ID, SECOND_USER_DIAGRAM_IDS),
    ] {
        for diagram_id in diagram_ids {
            let outcome = database
                .database
                .diagrams
                .create(new_diagram(owner_user_id, diagram_id))
                .await
                .expect("the diagram is stored");
            assert!(matches!(outcome, CreateOutcome::Created { .. }));
        }
    }
    for (token_hash, user_id) in [
        (FIRST_USER_SESSION_HASH, FIRST_USER_ID),
        (SECOND_USER_SESSION_HASH, SECOND_USER_ID),
    ] {
        database
            .database
            .sessions
            .create_session(NewSession {
                token_hash: token_hash.to_owned(),
                user_id: user_id.to_owned(),
                created_at: fixed_now(),
                expires_at: fixed_now() + time::Duration::days(30),
            })
            .await
            .expect("the session is stored");
    }
    let thumbnail = database
        .database
        .diagrams
        .save_thumbnail(
            FIRST_USER_ID,
            FIRST_USER_DIAGRAM_IDS[0],
            1,
            b"thumbnail image".to_vec(),
            fixed_now(),
        )
        .await
        .expect("the thumbnail is stored");
    assert_eq!(thumbnail, ThumbnailOutcome::Saved);
    // The repositories have no method that marks a favorite yet, so the rows go in directly.
    for (diagram_id, user_id) in [
        (SECOND_USER_DIAGRAM_IDS[0], FIRST_USER_ID),
        (FIRST_USER_DIAGRAM_IDS[0], SECOND_USER_ID),
    ] {
        database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) VALUES (?, ?, ?)",
                &[diagram_id, user_id, "2026-12-17T09:30:00Z"],
            )
            .await;
    }
    database
}

/// A new diagram of `owner_user_id` at the fixed time.
fn new_diagram(owner_user_id: &str, diagram_id: &str) -> NewDiagram {
    NewDiagram {
        id: diagram_id.to_owned(),
        owner_user_id: owner_user_id.to_owned(),
        document: format!(
            "{{\"format_version\":1,\"id\":\"{diagram_id}\",\"name\":\"Online shop\",\"tables\":[]}}"
        ),
        list_fields: DiagramListFields {
            name: "Online shop".to_owned(),
            description: String::new(),
            dialect: "postgresql".to_owned(),
            table_count: 0,
        },
        created_at: fixed_now(),
    }
}

/// The rows of both users as stored now.
async fn row_counts(database: &TestDatabase) -> RowCounts {
    let user_count = |user_id: &'static str| async move {
        database
            .count("SELECT COUNT(*) FROM users WHERE id = ?", &[user_id])
            .await
    };
    let session_count = |user_id: &'static str| async move {
        database
            .count(
                "SELECT COUNT(*) FROM sessions WHERE user_id = ?",
                &[user_id],
            )
            .await
    };
    let diagram_count = |user_id: &'static str| async move {
        database
            .count(
                "SELECT COUNT(*) FROM diagrams WHERE owner_user_id = ?",
                &[user_id],
            )
            .await
    };
    let favorite_count = |user_id: &'static str| async move {
        database
            .count(
                "SELECT COUNT(*) FROM diagram_favorites WHERE user_id = ?",
                &[user_id],
            )
            .await
    };
    RowCounts {
        first_user: user_count(FIRST_USER_ID).await,
        first_user_sessions: session_count(FIRST_USER_ID).await,
        first_user_diagrams: diagram_count(FIRST_USER_ID).await,
        first_user_thumbnails: database
            .count(
                "SELECT COUNT(*) FROM diagram_thumbnails WHERE diagram_id IN (?, ?)",
                &FIRST_USER_DIAGRAM_IDS,
            )
            .await,
        first_user_favorites: favorite_count(FIRST_USER_ID).await,
        favorites_on_first_user_diagrams: database
            .count(
                "SELECT COUNT(*) FROM diagram_favorites WHERE diagram_id IN (?, ?)",
                &FIRST_USER_DIAGRAM_IDS,
            )
            .await,
        second_user: user_count(SECOND_USER_ID).await,
        second_user_sessions: session_count(SECOND_USER_ID).await,
        second_user_diagrams: diagram_count(SECOND_USER_ID).await,
        second_user_favorites: favorite_count(SECOND_USER_ID).await,
    }
}

/// Adds a trigger that refuses every `DELETE` on `users` (decision D2), so the deletion fails
/// after the sessions and the diagrams are deleted.
async fn refuse_user_deletes(database: &TestDatabase) {
    match database.kind() {
        TestDatabaseKind::Sqlite => {
            database
                .execute(
                    "CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users \
                     BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
                    &[],
                )
                .await;
        }
        TestDatabaseKind::Postgres => {
            database
                .execute(
                    "CREATE FUNCTION refuse_user_delete() RETURNS trigger LANGUAGE plpgsql AS \
                     $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
                    &[],
                )
                .await;
            database
                .execute(
                    "CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users \
                     FOR EACH ROW EXECUTE FUNCTION refuse_user_delete()",
                    &[],
                )
                .await;
        }
    }
}

// AC: AC-02.4
#[tokio::test]
async fn delete_account_removes_the_user_their_diagrams_sessions_and_favorites() {
    let database = database_with_two_accounts("removes-everything").await;

    let deleted = database
        .database
        .users
        .delete_account(FIRST_USER_ID)
        .await
        .expect("the deletion runs");

    assert!(deleted, "the user existed");
    assert_eq!(
        row_counts(&database).await,
        RowCounts {
            first_user: 0,
            first_user_sessions: 0,
            first_user_diagrams: 0,
            first_user_thumbnails: 0,
            first_user_favorites: 0,
            favorites_on_first_user_diagrams: 0,
            second_user: 1,
            second_user_sessions: 1,
            second_user_diagrams: 2,
            second_user_favorites: 0,
        }
    );
}

// AC: AC-02.3
#[tokio::test]
async fn a_failure_after_the_diagrams_are_deleted_keeps_everything() {
    let database = database_with_two_accounts("failure-keeps-everything").await;
    let counts_before = row_counts(&database).await;
    assert_eq!(
        counts_before,
        RowCounts {
            first_user: 1,
            first_user_sessions: 1,
            first_user_diagrams: 2,
            first_user_thumbnails: 1,
            first_user_favorites: 1,
            favorites_on_first_user_diagrams: 1,
            second_user: 1,
            second_user_sessions: 1,
            second_user_diagrams: 2,
            second_user_favorites: 1,
        }
    );
    refuse_user_deletes(&database).await;

    let outcome = database.database.users.delete_account(FIRST_USER_ID).await;

    assert!(outcome.is_err(), "the refused delete fails the deletion");
    assert_eq!(row_counts(&database).await, counts_before);
}

// AC: AC-02.4
#[tokio::test]
async fn deleting_an_unknown_user_answers_false_and_deletes_nothing() {
    let database = database_with_two_accounts("unknown-user").await;
    let counts_before = row_counts(&database).await;

    let deleted = database
        .database
        .users
        .delete_account("0193b8a0-0000-7000-8000-0000000000ff")
        .await
        .expect("the deletion runs");

    assert!(!deleted, "no user has this id");
    assert_eq!(row_counts(&database).await, counts_before);
}
