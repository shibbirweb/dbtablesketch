//! The test database helper's own rules: the URL it builds for each test's PostgreSQL database
//! and the placeholders it numbers.

mod common;

use common::{database_url_password, numbered_placeholders, url_with_database_name};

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
