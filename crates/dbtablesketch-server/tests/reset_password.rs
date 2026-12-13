//! The operator's password reset (SV-04.15): `dbtablesketch reset-password` run as the real
//! binary on a fresh app database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set). Each test creates the admin and a session through the
//! library first, so no test needs a listener.

mod common;

use std::ffi::OsString;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};

use axum::extract::FromRef;
use dbtablesketch_server::config::{
    CONFIG_SETTING, ResetPasswordArguments, SETTING_DEFINITIONS, ServerCommand, load_startup,
};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::session_service::{SessionService, session_token_hash};
use dbtablesketch_server::features::auth::setup_service::{SetupInput, SetupService};
use dbtablesketch_server::infrastructure::argon2_hasher::Argon2PasswordHasher;
use dbtablesketch_server::infrastructure::db::AppDatabase;

use common::{TestDatabase, test_database, test_password, valid_password};

/// The admin's email as setup stores it.
const ADMIN_EMAIL: &str = "admin@example.com";

/// The same email in other case, as an operator might type it.
const ADMIN_EMAIL_OTHER_CASE: &str = "Admin@Example.COM";

/// What the test set up before running the command: the admin with [`valid_password`] and the
/// hash of one session's token, in a database the test has closed.
struct SetUpInstance {
    database: TestDatabase,
    session_token_hash: String,
}

/// A fresh app database with the admin (argon2id, as the binary hashes) and one session, closed
/// so only the command uses it.
async fn set_up_instance(test_name: &str) -> SetUpInstance {
    let database = test_database(test_name).await;
    let state = database.state();
    let admin = SetupService::from_ref(&state)
        .create_instance_admin(SetupInput {
            setup_token: None,
            name: "Admin".to_owned(),
            email: ADMIN_EMAIL.to_owned(),
            password: valid_password(),
        })
        .await
        .expect("setup creates the admin");
    let started_session = SessionService::from_ref(&state)
        .start_session(admin)
        .await
        .expect("the session starts");
    let session_token_hash = session_token_hash(started_session.token.as_str());
    database.database.close().await;
    SetUpInstance {
        database,
        session_token_hash,
    }
}

/// Runs `dbtablesketch reset-password` on the instance's database with the given flags, writing
/// `standard_input` (when given) to its standard input, and waits for it to exit.
fn run_reset_password(
    instance: &SetUpInstance,
    flags: &[&str],
    standard_input: Option<&str>,
) -> Output {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"));
    for setting in SETTING_DEFINITIONS {
        command.env_remove(setting.variable);
    }
    command.env_remove(CONFIG_SETTING.variable);
    command
        .envs(instance.database.binary_environment())
        .arg("reset-password")
        .args(flags)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(match standard_input {
            Some(_) => Stdio::piped(),
            None => Stdio::null(),
        });
    let mut child = command.spawn().expect("the binary starts");
    if let Some(text) = standard_input {
        let mut child_input = child.stdin.take().expect("the binary's standard input");
        child_input
            .write_all(text.as_bytes())
            .expect("the input is written");
    }
    child.wait_with_output().expect("the binary exits")
}

/// Standard output and standard error together.
fn printed_text(output: &Output) -> String {
    format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    )
}

/// The admin's stored password hash.
async fn stored_password_hash(database: &AppDatabase) -> String {
    database
        .users
        .find_by_email(ADMIN_EMAIL)
        .await
        .expect("the user is read")
        .expect("the admin exists")
        .password_hash
}

/// Whether the set-up session is still stored.
async fn has_session(database: &AppDatabase, token_hash: &str) -> bool {
    database
        .sessions
        .find_session(token_hash)
        .await
        .expect("the session is read")
        .is_some()
}

// AC: SV-04.15
#[tokio::test]
async fn sv_04_15_reset_password_with_password_stdin_sets_the_password_and_deletes_the_sessions() {
    let mut instance = set_up_instance("reset-password-success").await;
    let new_password = test_password("new battery staple ", 2);

    let output = run_reset_password(
        &instance,
        &["--email", ADMIN_EMAIL_OTHER_CASE, "--password-stdin"],
        // A Windows line ending is removed like a Unix one; the trailing space stays.
        Some(&format!("{new_password}\r\n")),
    );

    let printed = printed_text(&output);
    assert!(output.status.success(), "the command succeeds: {printed}");
    assert_eq!(
        String::from_utf8_lossy(&output.stdout).trim_end(),
        format!("Reset the password of {ADMIN_EMAIL} and signed out its sessions.")
    );
    assert!(
        !printed.contains(new_password.trim_end()) && !printed.contains(&valid_password()),
        "the output holds neither password"
    );
    if let Some(database_password) = instance.database.database_password() {
        assert!(
            !printed.contains(&database_password),
            "the output holds no database password"
        );
    }

    instance.database.reopen().await;
    let database = &instance.database.database;
    let stored_hash = stored_password_hash(database).await;
    let hasher = Argon2PasswordHasher::default();
    assert!(stored_hash.starts_with("$argon2id$"));
    assert!(
        hasher.verify(&new_password, &stored_hash),
        "the new password verifies, its trailing space kept"
    );
    assert!(
        !hasher.verify(new_password.trim_end(), &stored_hash),
        "only the line ending was removed"
    );
    assert!(
        !hasher.verify(&valid_password(), &stored_hash),
        "the old password no longer verifies"
    );
    assert!(
        !has_session(database, &instance.session_token_hash).await,
        "the user's sessions are deleted"
    );
    database.close().await;
}

// AC: SV-04.15
#[tokio::test]
async fn sv_04_15_an_unknown_email_exits_non_zero_and_names_it() {
    let mut instance = set_up_instance("reset-password-unknown-email").await;

    let output = run_reset_password(
        &instance,
        &["--email", "nobody@example.com", "--password-stdin"],
        Some(&format!("{}\n", test_password("new battery staple ", 2))),
    );

    assert_eq!(output.status.code(), Some(1));
    assert!(
        String::from_utf8_lossy(&output.stderr)
            .contains("No user has the email nobody@example.com."),
        "the message names the email: {}",
        printed_text(&output)
    );
    instance.database.reopen().await;
    let database = &instance.database.database;
    assert!(
        Argon2PasswordHasher::default()
            .verify(&valid_password(), &stored_password_hash(database).await)
    );
    assert!(has_session(database, &instance.session_token_hash).await);
    database.close().await;
}

// AC: SV-04.15
#[tokio::test]
async fn sv_04_15_a_password_of_11_characters_exits_non_zero_and_changes_nothing() {
    let mut instance = set_up_instance("reset-password-short").await;
    let short_password = test_password("abcdefghijk", 1);

    let output = run_reset_password(
        &instance,
        &["--email", ADMIN_EMAIL, "--password-stdin"],
        Some(&format!("{short_password}\n")),
    );

    let printed = printed_text(&output);
    assert_eq!(output.status.code(), Some(1));
    assert!(
        printed.contains("Use 12 to 128 characters."),
        "SV-04.10's message: {printed}"
    );
    assert!(
        !printed.contains(&short_password),
        "the output holds no password"
    );
    instance.database.reopen().await;
    let database = &instance.database.database;
    assert!(
        Argon2PasswordHasher::default()
            .verify(&valid_password(), &stored_password_hash(database).await),
        "the old password still verifies"
    );
    assert!(
        has_session(database, &instance.session_token_hash).await,
        "the session is kept"
    );
    database.close().await;
}

// AC: SV-04.15
#[tokio::test]
async fn sv_04_15_without_password_stdin_and_no_terminal_it_asks_for_the_flag() {
    let mut instance = set_up_instance("reset-password-no-terminal").await;

    let output = run_reset_password(&instance, &["--email", ADMIN_EMAIL], None);

    assert_eq!(output.status.code(), Some(1));
    assert!(
        String::from_utf8_lossy(&output.stderr).contains("--password-stdin"),
        "the message names the flag: {}",
        printed_text(&output)
    );
    instance.database.reopen().await;
    let database = &instance.database.database;
    assert!(has_session(database, &instance.session_token_hash).await);
    database.close().await;
}

// AC: SV-04.15
#[test]
fn sv_04_15_the_settings_come_before_or_after_the_subcommand() {
    let arguments = |flags: &[&str]| -> Vec<OsString> {
        std::iter::once("dbtablesketch")
            .chain(flags.iter().copied())
            .map(OsString::from)
            .collect()
    };
    let expected_command = ServerCommand::ResetPassword(ResetPasswordArguments {
        email: ADMIN_EMAIL.to_owned(),
        is_password_from_stdin: true,
    });
    for flags in [
        &[
            "--data-dir",
            "elsewhere",
            "reset-password",
            "--email",
            ADMIN_EMAIL,
            "--password-stdin",
        ][..],
        &[
            "reset-password",
            "--email",
            ADMIN_EMAIL,
            "--data-dir",
            "elsewhere",
            "--password-stdin",
        ][..],
    ] {
        let startup =
            load_startup(arguments(flags), &Default::default()).expect("the settings load");
        assert_eq!(startup.command, expected_command, "flags: {flags:?}");
        assert_eq!(startup.settings.data_dir, PathBuf::from("elsewhere"));
    }
    let serving = load_startup(arguments(&[]), &Default::default()).expect("the settings load");
    assert_eq!(serving.command, ServerCommand::Serve);
}
