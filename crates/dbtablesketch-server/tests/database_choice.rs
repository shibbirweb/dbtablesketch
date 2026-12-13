//! Picking the app database (SV-07.2) and waiting for PostgreSQL at startup (SV-07.7). The
//! binary tests run the real `dbtablesketch` and need no PostgreSQL: a URL that points at a port
//! no one listens on is enough to see the wait end.

mod common;

use std::collections::HashMap;
use std::ffi::OsString;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};

use common::{fresh_data_folder, test_password};
use dbtablesketch_server::config::{
    SETTING_DEFINITIONS, SETTINGS_ERROR_EXIT_CODE, Settings, load_settings,
};
use dbtablesketch_server::infrastructure::db::DatabaseLocation;

/// The program name and then the given flags, as `std::env::args_os` gives them.
fn arguments(flags: &[&str]) -> Vec<OsString> {
    std::iter::once("dbtablesketch")
        .chain(flags.iter().copied())
        .map(OsString::from)
        .collect()
}

fn settings_with_database_url(database_url: &str) -> Settings {
    let environment = HashMap::from([(
        "DBTABLESKETCH_DATABASE_URL".to_owned(),
        database_url.to_owned(),
    )]);
    load_settings(arguments(&[]), &environment).expect("the settings load")
}

/// A port no one listens on right now, in case a binary got as far as listening.
fn free_port() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    listener.local_addr().expect("its address").port()
}

/// The binary over a fresh data folder, with none of the test runner's `DBTABLESKETCH_`
/// variables, run to its end with its output kept.
fn run_binary(test_name: &str, configure: impl FnOnce(&mut Command)) -> Output {
    let data_folder = fresh_data_folder(test_name);
    let mut command = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"));
    for setting in SETTING_DEFINITIONS {
        command.env_remove(setting.variable);
    }
    command
        .args(["--host", "127.0.0.1", "--port", &free_port().to_string()])
        .arg("--data-dir")
        .arg(&data_folder)
        .stdin(Stdio::null());
    configure(&mut command);
    command.output().expect("the binary runs")
}

/// Everything the binary wrote, stdout and stderr.
fn all_output(output: &Output) -> String {
    format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    )
}

/// A PostgreSQL password built at run time (the server-accounts plan's D8).
fn database_password() -> String {
    test_password("not-a-real-database-password-", 2)
}

// AC: SV-07.2
#[test]
fn sv_07_2_no_database_url_picks_dbtablesketch_sqlite3_in_the_data_folder() {
    let settings = load_settings(arguments(&[]), &HashMap::new()).expect("the settings load");
    let location = DatabaseLocation::from_settings(&settings);
    assert_eq!(
        location,
        DatabaseLocation::SqliteFile(PathBuf::from("data").join("dbtablesketch.sqlite3"))
    );
    assert_eq!(location.kind(), "sqlite");
}

// AC: SV-07.2
#[test]
fn sv_07_2_a_sqlite_url_picks_the_sqlite_file_at_its_path() {
    let settings = settings_with_database_url("sqlite://elsewhere/app.sqlite3");
    let location = DatabaseLocation::from_settings(&settings);
    assert_eq!(
        location,
        DatabaseLocation::SqliteFile(PathBuf::from("elsewhere/app.sqlite3"))
    );
    assert_eq!(location.kind(), "sqlite");
}

// AC: SV-07.2
#[test]
fn sv_07_2_postgres_and_postgresql_urls_pick_postgresql() {
    let password = database_password();
    for scheme in ["postgres", "postgresql"] {
        let database_url = format!("{scheme}://ada:{password}@db.example.com:5432/dbtablesketch");
        let settings = settings_with_database_url(&database_url);
        let location = DatabaseLocation::from_settings(&settings);
        let DatabaseLocation::Postgres(postgres_url) = &location else {
            panic!("{scheme}:// picks PostgreSQL, got {location:?}");
        };
        assert_eq!(postgres_url.value(), database_url);
        assert_eq!(location.kind(), "postgres");
        let debug_text = format!("{settings:?} {location:?}");
        assert!(
            !debug_text.contains(&password),
            "Debug never shows the password: {debug_text}"
        );
    }
}

// AC: SV-07.2
#[test]
fn sv_07_2_any_other_database_url_stops_the_binary_with_exit_code_2_naming_the_setting() {
    let cases = [
        ("database-choice-mysql", "mysql://x"),
        ("database-choice-file", "file.db"),
        ("database-choice-empty-sqlite", "sqlite://"),
    ];
    for (test_name, database_url) in cases {
        let output = run_binary(test_name, |command| {
            command.env("DBTABLESKETCH_DATABASE_URL", database_url);
        });
        assert_eq!(
            output.status.code(),
            Some(i32::from(SETTINGS_ERROR_EXIT_CODE)),
            "{database_url} stops the binary"
        );
        let error_output = String::from_utf8_lossy(&output.stderr);
        assert!(
            error_output.contains(&format!(
                "dbtablesketch: DBTABLESKETCH_DATABASE_URL: {database_url} is not a database URL"
            )),
            "stderr: {error_output}"
        );
        assert!(
            !String::from_utf8_lossy(&output.stdout).contains("listening"),
            "the binary stops before it listens"
        );
    }

    let flag_output = run_binary("database-choice-flag", |command| {
        command.args(["--database-url", "mysql://x"]);
    });
    assert_eq!(
        flag_output.status.code(),
        Some(i32::from(SETTINGS_ERROR_EXIT_CODE))
    );
    let error_output = String::from_utf8_lossy(&flag_output.stderr);
    assert!(
        error_output.contains("dbtablesketch: --database-url: mysql://x is not a database URL"),
        "stderr: {error_output}"
    );
}

// AC: SV-07.2
#[test]
fn sv_07_2_an_invalid_database_url_is_named_without_its_password() {
    let password = database_password();
    let output = run_binary("database-choice-mysql-password", |command| {
        command.env(
            "DBTABLESKETCH_DATABASE_URL",
            format!("mysql://ada:{password}@db.example.com/dbtablesketch"),
        );
    });
    assert_eq!(
        output.status.code(),
        Some(i32::from(SETTINGS_ERROR_EXIT_CODE))
    );
    let all_output = all_output(&output);
    assert!(
        all_output.contains("mysql://ada:***@db.example.com/dbtablesketch"),
        "output: {all_output}"
    );
    assert!(!all_output.contains(&password), "output: {all_output}");
}

// AC: SV-07.7
#[test]
fn sv_07_7_an_unreachable_postgresql_stops_the_binary_naming_the_host_never_the_password() {
    let password = database_password();
    let started = Instant::now();
    let output = run_binary("database-choice-unreachable", |command| {
        command
            .env(
                "DBTABLESKETCH_DATABASE_URL",
                format!("postgres://ada:{password}@127.0.0.1:1/dbtablesketch"),
            )
            .env("DBTABLESKETCH_DATABASE_CONNECT_SECONDS", "1")
            .env("DBTABLESKETCH_LOG_LEVEL", "debug");
    });
    let elapsed = started.elapsed();
    assert_eq!(output.status.code(), Some(1));
    let all_output = all_output(&output);
    assert!(
        all_output.contains(
            "dbtablesketch: could not reach the PostgreSQL database at 127.0.0.1:1 within 1 second"
        ),
        "output: {all_output}"
    );
    assert!(
        !all_output.contains(&password),
        "the password is nowhere in the output: {all_output}"
    );
    assert!(
        !all_output.contains("listening"),
        "the binary stops before it listens"
    );
    assert!(
        elapsed >= Duration::from_secs(1),
        "startup waits the connect seconds, waited {elapsed:?}"
    );
    assert!(
        elapsed < Duration::from_secs(20),
        "startup stops soon after the connect seconds, waited {elapsed:?}"
    );
}

// AC: SV-07.7
#[test]
fn sv_07_7_the_connect_wait_is_30_seconds_unless_set() {
    let defaults = load_settings(arguments(&[]), &HashMap::new()).expect("the settings load");
    assert_eq!(defaults.database_connect_seconds, 30);
    assert_eq!(defaults.database_connect_wait(), Duration::from_secs(30));
    let from_flag = load_settings(
        arguments(&["--database-connect-seconds", "5"]),
        &HashMap::new(),
    )
    .expect("the settings load");
    assert_eq!(from_flag.database_connect_wait(), Duration::from_secs(5));
}

/// The path as text, for the settings file test.
fn path_text(path: &Path) -> &str {
    path.to_str().expect("a Unicode path")
}

// AC: SV-07.7
#[test]
fn sv_07_7_the_connect_wait_comes_from_the_settings_file_too() {
    let file = Path::new(env!("CARGO_TARGET_TMPDIR")).join("database-connect-seconds.toml");
    std::fs::write(&file, "database_connect_seconds = 12\n").expect("the settings file");
    let settings = load_settings(arguments(&["--config", path_text(&file)]), &HashMap::new())
        .expect("the settings load");
    assert_eq!(settings.database_connect_seconds, 12);
}
