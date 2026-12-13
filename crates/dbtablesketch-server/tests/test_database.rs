//! The test database helper's own rules: the URL it builds for each test's PostgreSQL database
//! and the placeholders it numbers.

mod common;

use common::{
    TestDatabaseKind, database_url_password, numbered_placeholders, test_binary_name,
    test_database_record_line, url_with_database_name,
};

#[test]
fn url_with_database_name_keeps_the_user_host_and_query() {
    let password = "not-a-real-".repeat(2);
    assert_eq!(
        url_with_database_name(
            &format!("postgres://ada:{password}@localhost:5432/postgres?sslmode=disable"),
            "dbtablesketch_test_1"
        ),
        format!("postgres://ada:{password}@localhost:5432/dbtablesketch_test_1?sslmode=disable")
    );
    assert_eq!(
        url_with_database_name("postgresql://localhost", "dbtablesketch_test_2"),
        "postgresql://localhost/dbtablesketch_test_2"
    );
    assert_eq!(
        database_url_password(&format!("postgres://ada:{password}@localhost/postgres")),
        Some(password)
    );
    assert_eq!(
        database_url_password("postgres://ada@localhost/postgres"),
        None
    );
}

#[test]
fn numbered_placeholders_number_each_question_mark_in_order() {
    assert_eq!(
        numbered_placeholders("UPDATE sessions SET expires_at = ? WHERE token_hash = ?"),
        "UPDATE sessions SET expires_at = $1 WHERE token_hash = $2"
    );
}

#[test]
fn test_binary_name_drops_the_hash_cargo_adds() {
    assert_eq!(
        test_binary_name("sign_in_limit-0123456789abcdef"),
        "sign_in_limit"
    );
    assert_eq!(test_binary_name("first_run"), "first_run");
    assert_eq!(
        test_binary_name("first-run-not_a_hash"),
        "first-run-not_a_hash"
    );
}

// AC: SV-07.5
#[test]
fn sv_07_5_the_record_line_names_this_test_and_the_database_kind() {
    assert_eq!(
        test_database_record_line(TestDatabaseKind::Postgres),
        "test_database::sv_07_5_the_record_line_names_this_test_and_the_database_kind\tpostgres\n"
    );
}

// AC: SV-07.5
#[tokio::test]
async fn sv_07_5_the_record_line_names_the_test_from_inside_a_tokio_test() {
    assert_eq!(
        test_database_record_line(TestDatabaseKind::Sqlite),
        "test_database::sv_07_5_the_record_line_names_the_test_from_inside_a_tokio_test\tsqlite\n"
    );
}
