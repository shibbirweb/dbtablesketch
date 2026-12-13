//! First-run setup's API (SV-03.3, SV-03.5) and the password rule and stored hash it applies
//! (SV-04.10, SV-04.6), over the real router and a real SQLite file.

mod common;

use std::net::{IpAddr, Ipv4Addr};
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::body::Body;
use axum::http::header::CONTENT_TYPE;
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel, Settings};
use dbtablesketch_server::infrastructure::db::{SqliteDatabase, open_sqlite_database};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::{fixture_assets, fresh_data_folder, test_password, valid_password};

/// A unique data folder name per database the tests open.
static DATABASE_COUNT: AtomicUsize = AtomicUsize::new(0);

/// A fresh SQLite app database and the state over it, with the real argon2id hasher.
async fn fresh_database(test_name: &str) -> (SqliteDatabase, AppState) {
    let database_number = DATABASE_COUNT.fetch_add(1, Ordering::SeqCst);
    let data_dir = fresh_data_folder(&format!("setup-{test_name}-{database_number}"));
    let settings = Settings {
        host: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port: 8080,
        public_url: None,
        setup_token: None,
        trust_proxy: false,
        data_dir,
        database_url: None,
        database_connect_seconds: 30,
        log_format: LogFormat::Text,
        log_level: LogLevel::Info,
    };
    let database = open_sqlite_database(&settings)
        .await
        .expect("the app database opens");
    let state = AppState::with_database(fixture_assets(), database.clone());
    (database, state)
}

async fn post_setup(state: AppState, body: Value) -> Response {
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/setup")
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .expect("the request is valid");
    build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers")
}

async fn body_json(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

async fn user_count(database: &SqliteDatabase) -> i64 {
    sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(database.writer())
        .await
        .expect("the users are countable")
}

fn setup_body(name: &str, email: &str, password: &str) -> Value {
    json!({ "name": name, "email": email, "password": password })
}

/// Posts a body that should fail on one field, and checks the 422, that field's code and that no
/// user was stored.
async fn assert_field_rejected(body: Value, field: &str, code: &str) {
    let (database, state) = fresh_database(code).await;
    let response = post_setup(state, body).await;

    assert_eq!(
        response.status(),
        StatusCode::UNPROCESSABLE_ENTITY,
        "{field}"
    );
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], "invalid_fields", "{field}");
    assert_eq!(body["error"]["fields"][field]["code"], code, "{field}");
    assert_eq!(
        body["error"]["fields"]
            .as_object()
            .map(|fields| fields.len()),
        Some(1),
        "only {field} fails: {body}"
    );
    assert_eq!(user_count(&database).await, 0, "{field}");
}

/// Posts a valid body with this password and checks the 201.
async fn assert_password_accepted(password: &str) {
    let (database, state) = fresh_database("password-accepted").await;
    let response = post_setup(state, setup_body("Ada", "ada@example.com", password)).await;

    assert_eq!(
        response.status(),
        StatusCode::CREATED,
        "a password of {} characters",
        password.chars().count()
    );
    assert_eq!(user_count(&database).await, 1);
}

// AC: SV-03.3
#[tokio::test]
async fn setup_rejects_each_invalid_field_and_creates_no_user() {
    for email in [
        "not-an-email",
        "@example.com",
        "ada@",
        "ada@@example.com",
        "ada @example.com",
    ] {
        assert_field_rejected(
            setup_body("Ada", email, &valid_password()),
            "email",
            "email_invalid",
        )
        .await;
    }
    let too_long_email = format!("{}@example.com", "a".repeat(243));
    assert_field_rejected(
        setup_body("Ada", &too_long_email, &valid_password()),
        "email",
        "email_invalid",
    )
    .await;
    for name in ["", "   "] {
        assert_field_rejected(
            setup_body(name, "ada@example.com", &valid_password()),
            "name",
            "name_required",
        )
        .await;
    }
    assert_field_rejected(
        setup_body(&"n".repeat(101), "ada@example.com", &valid_password()),
        "name",
        "name_too_long",
    )
    .await;
    for password in ["a".repeat(11), "a".repeat(129)] {
        assert_field_rejected(
            setup_body("Ada", "ada@example.com", &password),
            "password",
            "password_length",
        )
        .await;
    }
    assert_field_rejected(
        json!({ "name": "Ada", "email": "ada@example.com" }),
        "password",
        "password_length",
    )
    .await;
}

// AC: SV-03.3
#[tokio::test]
async fn setup_reports_every_failing_field_at_once() {
    let (database, state) = fresh_database("every-field").await;
    let short_password = test_password("s", 5);
    let response = post_setup(state, setup_body("", "nobody", &short_password)).await;

    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
    let body = body_json(response).await;
    assert_eq!(body["error"]["message"], "Some fields need changes.");
    let fields = &body["error"]["fields"];
    assert_eq!(fields["name"]["code"], "name_required");
    assert_eq!(fields["email"]["code"], "email_invalid");
    assert_eq!(fields["password"]["code"], "password_length");
    assert!(fields["password"]["message"].is_string());
    assert!(!body.to_string().contains(&short_password), "{body}");
    assert_eq!(user_count(&database).await, 0);
}

// AC: SV-03.3
#[tokio::test]
async fn setup_with_valid_fields_creates_the_admin() {
    let (database, state) = fresh_database("valid").await;
    let response = post_setup(
        state,
        setup_body("  Ada Lovelace ", " Ada@Example.com ", &valid_password()),
    )
    .await;

    assert_eq!(response.status(), StatusCode::CREATED);
    let body = body_json(response).await;
    let user = &body["user"];
    assert_eq!(user["name"], "Ada Lovelace");
    assert_eq!(user["email"], "Ada@Example.com");
    assert_eq!(user["role"], "admin");
    let id = user["id"].as_str().expect("the id is text");
    assert_eq!(id.len(), 36, "{id}");
    assert_eq!(&id[14..15], "7", "a UUID v7: {id}");
    assert_eq!(
        user.as_object().map(|user| user.len()),
        Some(4),
        "only id, name, email and role: {body}"
    );
    assert!(!body.to_string().contains(&valid_password()));
    assert!(!body.to_string().contains("argon2"));

    let stored: (String, String, String, String) =
        sqlx::query_as("SELECT id, name, email, role FROM users")
            .fetch_one(database.writer())
            .await
            .expect("the user is stored");
    assert_eq!(
        stored,
        (
            id.to_owned(),
            "Ada Lovelace".to_owned(),
            "Ada@Example.com".to_owned(),
            "admin".to_owned()
        )
    );
}

#[tokio::test]
async fn setup_with_a_body_that_is_not_json_answers_invalid_json() {
    let (database, state) = fresh_database("not-json").await;
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/setup")
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(format!(
            "{{\"password\": \"{}\"",
            valid_password()
        )))
        .expect("the request is valid");
    let response = build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers");

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body_json(response).await;
    assert_eq!(body["error"]["code"], "invalid_json");
    assert!(!body.to_string().contains(&valid_password()));
    assert_eq!(user_count(&database).await, 0);
}

// AC: SV-03.5
#[tokio::test]
async fn two_setups_at_the_same_time_store_one_user() {
    let (database, state) = fresh_database("same-time").await;
    let (first_response, second_response) = tokio::join!(
        post_setup(
            state.clone(),
            setup_body("Ada", "ada@example.com", &valid_password())
        ),
        post_setup(
            state,
            setup_body("Grace", "grace@example.com", &valid_password())
        ),
    );

    let mut statuses = [first_response.status(), second_response.status()];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::CREATED, StatusCode::CONFLICT]);
    let conflict_response = if first_response.status() == StatusCode::CONFLICT {
        first_response
    } else {
        second_response
    };
    let body = body_json(conflict_response).await;
    assert_eq!(body["error"]["code"], "already_set_up");
    assert_eq!(user_count(&database).await, 1);
}

// AC: SV-03.5
#[tokio::test]
async fn setup_after_the_first_user_answers_already_set_up() {
    let (database, state) = fresh_database("after-first").await;
    let first_response = post_setup(
        state.clone(),
        setup_body("Ada", "ada@example.com", &valid_password()),
    )
    .await;
    assert_eq!(first_response.status(), StatusCode::CREATED);

    let second_response = post_setup(
        state,
        setup_body("Grace", "grace@example.com", &valid_password()),
    )
    .await;
    assert_eq!(second_response.status(), StatusCode::CONFLICT);
    assert_eq!(
        body_json(second_response).await["error"]["code"],
        "already_set_up"
    );
    assert_eq!(user_count(&database).await, 1);
}

// AC: SV-04.10
#[tokio::test]
async fn passwords_of_12_to_128_characters_pass_and_nothing_else_is_checked() {
    assert_password_accepted(&"a".repeat(12)).await;
    assert_password_accepted(&"a".repeat(128)).await;
    assert_password_accepted(&test_password("abc", 4)).await;
    assert_password_accepted(&test_password(" ", 12)).await;

    for password in ["a".repeat(11), "a".repeat(129), String::new()] {
        assert_field_rejected(
            setup_body("Ada", "ada@example.com", &password),
            "password",
            "password_length",
        )
        .await;
    }
}

// AC: SV-04.10
#[tokio::test]
async fn password_length_counts_characters_not_bytes() {
    // 128 two-byte characters are 256 bytes and pass; 11 of them are 22 bytes and fail.
    assert_password_accepted(&"é".repeat(128)).await;
    assert_password_accepted(&"🔑".repeat(12)).await;
    assert_field_rejected(
        setup_body("Ada", "ada@example.com", &"é".repeat(11)),
        "password",
        "password_length",
    )
    .await;
    assert_field_rejected(
        setup_body("Ada", "ada@example.com", &"é".repeat(129)),
        "password",
        "password_length",
    )
    .await;
}

/// The decimal value of one parameter in a PHC string's parameter list (`m=19456,t=2,p=1`).
fn phc_parameter(parameters: &str, name: &str) -> u32 {
    parameters
        .split(',')
        .find_map(|parameter| parameter.strip_prefix(&format!("{name}=")))
        .unwrap_or_else(|| panic!("the hash has a {name} parameter"))
        .parse()
        .unwrap_or_else(|_| panic!("the {name} parameter is a number"))
}

// AC: SV-04.6
#[tokio::test]
async fn the_stored_password_is_an_argon2id_phc_string_with_strong_parameters() {
    let (database, state) = fresh_database("stored-hash").await;
    let response = post_setup(
        state.clone(),
        setup_body("Ada", "ada@example.com", &valid_password()),
    )
    .await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let stored_hash: String = sqlx::query_scalar("SELECT password_hash FROM users")
        .fetch_one(database.writer())
        .await
        .expect("the hash is stored");
    // `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`
    let sections: Vec<&str> = stored_hash.split('$').collect();
    assert_eq!(sections.len(), 6, "a PHC string has five sections");
    assert_eq!(sections[0], "");
    assert_eq!(sections[1], "argon2id");
    assert_eq!(sections[2], "v=19");
    assert!(phc_parameter(sections[3], "m") >= 19456);
    assert!(phc_parameter(sections[3], "t") >= 2);
    assert!(phc_parameter(sections[3], "p") >= 1);
    assert!(!sections[4].is_empty(), "the hash has a salt");
    assert!(!sections[5].is_empty(), "the hash has its output");
    let password = valid_password();
    assert!(!stored_hash.contains(&password));

    assert!(state.password_hasher.verify(&password, &stored_hash));
    assert!(
        !state
            .password_hasher
            .verify(&test_password("wrong horse ", 2), &stored_hash)
    );
    assert!(!state.password_hasher.verify(&password, "not a hash"));
}
