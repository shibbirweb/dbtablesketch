//! The app database's migrations (SV-07.1, SV-07.3, SV-07.4): the SQLite file a first start
//! creates, each migration in a transaction, a second start applying none, a database migrated by
//! a newer version refused, and the two migration folders holding the same versions and names.
//! The second start and the newer database run on SQLite, or on PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set; the first start's file is SQLite's own.

mod common;

use std::collections::BTreeSet;
use std::net::{IpAddr, Ipv4Addr};
use std::path::{Path, PathBuf};

use dbtablesketch_server::config::{LogFormat, LogLevel, Settings};
use dbtablesketch_server::infrastructure::db::{
    DATABASE_FILE_NAME, DatabaseError, POSTGRES_MIGRATOR, SQLITE_MIGRATOR, SqliteDatabase,
    open_app_database, open_sqlite_database,
};
use sqlx::migrate::Migrator;

use common::{TestDatabase, TestDatabaseKind, fresh_data_folder, test_database};

/// A version no build of DBTableSketch has yet, standing for a migration a newer version added.
/// The statements that write it below hold it as written.
const NEWER_MIGRATION_VERSION: i64 = 9999;

fn settings_for(data_dir: PathBuf) -> Settings {
    Settings {
        host: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port: 8080,
        public_url: None,
        source_url: None,
        setup_token: None,
        trust_proxy: false,
        data_dir,
        database_url: None,
        database_connect_seconds: 30,
        max_diagram_bytes: 64 * 1024 * 1024,
        log_format: LogFormat::Text,
        log_level: LogLevel::Info,
    }
}

/// The versions a migrator has, in order.
fn migrator_versions(migrator: &Migrator) -> Vec<i64> {
    migrator.iter().map(|migration| migration.version).collect()
}

/// One row of `_sqlx_migrations`: version, name, when and how long it ran, and its checksum.
type AppliedMigrationRow = (i64, String, String, Vec<u8>, i64);

/// The migrations the test database's kind applies.
fn migrator_of(database: &TestDatabase) -> &'static Migrator {
    match database.kind() {
        TestDatabaseKind::Sqlite => &SQLITE_MIGRATOR,
        TestDatabaseKind::Postgres => &POSTGRES_MIGRATOR,
    }
}

/// Every row of `_sqlx_migrations` as text, in version order: version, name, when and how long it
/// ran, and its checksum in hex.
async fn applied_migration_texts(database: &TestDatabase) -> Vec<Vec<String>> {
    let sql = match database.kind() {
        TestDatabaseKind::Sqlite => {
            "SELECT CAST(version AS TEXT), description, CAST(installed_on AS TEXT), \
             hex(checksum), CAST(execution_time AS TEXT) FROM _sqlx_migrations ORDER BY version"
        }
        TestDatabaseKind::Postgres => {
            "SELECT CAST(version AS TEXT), description, CAST(installed_on AS TEXT), \
             encode(checksum, 'hex'), CAST(execution_time AS TEXT) FROM _sqlx_migrations \
             ORDER BY version"
        }
    };
    database.text_rows(sql, &[]).await
}

async fn applied_migration_rows(database: &SqliteDatabase) -> Vec<AppliedMigrationRow> {
    sqlx::query_as(
        "SELECT version, description, CAST(installed_on AS TEXT), checksum, execution_time \
         FROM _sqlx_migrations ORDER BY version",
    )
    .fetch_all(database.writer())
    .await
    .expect("the applied migrations are readable")
}

/// The `.sql` file names in a migration folder of this crate.
fn migration_file_names(folder_name: &str) -> BTreeSet<String> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("migrations")
        .join(folder_name);
    std::fs::read_dir(&folder)
        .unwrap_or_else(|error| panic!("{} is readable: {error}", folder.display()))
        .map(|entry| {
            entry
                .expect("a folder entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .filter(|file_name| file_name.ends_with(".sql"))
        .collect()
}

/// One line per migration file that only one of the two folders has, naming the file and the
/// folder that lacks it. Empty when both hold the same files.
fn migration_folder_differences(
    sqlite_files: &BTreeSet<String>,
    postgres_files: &BTreeSet<String>,
) -> Vec<String> {
    let only_in_sqlite = sqlite_files
        .difference(postgres_files)
        .map(|file_name| format!("migrations/postgres/ lacks {file_name}"));
    let only_in_postgres = postgres_files
        .difference(sqlite_files)
        .map(|file_name| format!("migrations/sqlite/ lacks {file_name}"));
    only_in_sqlite.chain(only_in_postgres).collect()
}

// AC: SV-07.1
#[tokio::test]
async fn sv_07_1_a_first_start_creates_the_sqlite_file_in_wal_mode_with_every_migration() {
    let data_dir = fresh_data_folder("migrations-first-start");
    let database = open_sqlite_database(&settings_for(data_dir.clone()))
        .await
        .expect("the app database opens");

    assert!(data_dir.join(DATABASE_FILE_NAME).is_file());
    let journal_mode: String = sqlx::query_scalar("PRAGMA journal_mode")
        .fetch_one(database.writer())
        .await
        .expect("the journal mode is readable");
    assert_eq!(journal_mode, "wal");
    let applied_versions: Vec<i64> = applied_migration_rows(&database)
        .await
        .into_iter()
        .map(|(version, ..)| version)
        .collect();
    assert_eq!(applied_versions, migrator_versions(&SQLITE_MIGRATOR));
    database.close().await;
}

// AC: SV-07.3
#[test]
fn sv_07_3_every_migration_runs_in_a_transaction() {
    for (folder_name, migrator) in [
        ("sqlite", &SQLITE_MIGRATOR),
        ("postgres", &POSTGRES_MIGRATOR),
    ] {
        assert!(
            !migrator.no_tx,
            "the {folder_name} migrator runs outside transactions"
        );
        assert!(
            migrator.iter().next().is_some(),
            "migrations/{folder_name}/ holds migrations"
        );
        for migration in migrator.iter() {
            assert!(
                !migration.no_tx,
                "migrations/{folder_name}/ migration {} ({}) opts out of its transaction",
                migration.version, migration.description
            );
        }
    }
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_second_start_applies_no_migration() {
    let mut database = test_database("migrations-second-start").await;
    let first_rows = applied_migration_texts(&database).await;

    database.reopen().await;
    let second_rows = applied_migration_texts(&database).await;

    assert_eq!(first_rows.len(), migrator_of(&database).iter().count());
    assert_eq!(
        second_rows, first_rows,
        "the second start applied a migration again"
    );
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_database_from_before_versions_gets_their_table_and_keeps_its_diagrams() {
    let mut database = test_database("migrations-before-versions").await;
    // The database as the version before migration 8 left it, with one diagram.
    database.execute("DROP TABLE diagram_versions", &[]).await;
    let forgotten_migrations = database
        .execute("DELETE FROM _sqlx_migrations WHERE version = 8", &[])
        .await;
    assert_eq!(forgotten_migrations, 1);
    let stored_at = "2026-12-13T09:30:00Z";
    database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('user', 'Ada Lovelace', 'ada@example.com', 'not-a-hash', 'member', ?, ?)",
            &[stored_at, stored_at],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES ('diagram', 'user', 7, '{\"name\" : \"Caf\u{e9}\"}', 'Caf\u{e9}', '', \
             'postgresql', 0, ?, ?)",
            &[stored_at, stored_at],
        )
        .await;

    database.reopen().await;

    let diagram = database
        .database
        .diagrams
        .find("user", "diagram")
        .await
        .expect("the diagram is read")
        .expect("the diagram is kept");
    assert_eq!(diagram.revision, 7);
    assert_eq!(diagram.document, "{\"name\" : \"Caf\u{e9}\"}");
    let versions = database
        .database
        .versions
        .list("user", "diagram")
        .await
        .expect("the versions are read");
    assert_eq!(versions, Some(Vec::new()));
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_database_migrated_by_a_newer_version_is_refused() {
    let database = test_database("migrations-newer-database").await;
    let newer_migration_row = match database.kind() {
        TestDatabaseKind::Sqlite => {
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) \
             VALUES (9999, 'from a newer version', TRUE, x'00', 0)"
        }
        TestDatabaseKind::Postgres => {
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) \
             VALUES (9999, 'from a newer version', TRUE, decode('00', 'hex'), 0)"
        }
    };
    assert_eq!(database.execute(newer_migration_row, &[]).await, 1);
    database.database.close().await;

    let error = match open_app_database(&database.settings).await {
        Ok(_) => panic!("a database migrated by a newer version opened"),
        Err(error) => error,
    };
    let newest_known = migrator_of(&database)
        .iter()
        .max_by_key(|migration| migration.version)
        .expect("the build has migrations");
    match &error {
        DatabaseError::NewerDatabase {
            applied_version,
            newest_known_version,
            newest_known_name,
            ..
        } => {
            assert_eq!(*applied_version, NEWER_MIGRATION_VERSION);
            assert_eq!(*newest_known_version, newest_known.version);
            assert_eq!(newest_known_name, newest_known.description.as_ref());
        }
        other => panic!("not the newer database error: {other}"),
    }
    let message = error.to_string();
    assert!(
        message.contains(&format!(
            "the app database {} was migrated by a newer version of DBTableSketch (migration {NEWER_MIGRATION_VERSION}); \
             this build knows migrations up to {} ({})",
            database.address(),
            newest_known.version,
            newest_known.description
        )),
        "message: {message}"
    );
    if let Some(database_password) = database.database_password() {
        assert!(
            !message.contains(&database_password),
            "the message holds the database password"
        );
    }
}

// AC: SV-07.4
#[test]
fn sv_07_4_both_migration_folders_hold_the_same_files() {
    let sqlite_files = migration_file_names("sqlite");
    let postgres_files = migration_file_names("postgres");
    assert!(!sqlite_files.is_empty(), "migrations/sqlite/ is empty");
    let differences = migration_folder_differences(&sqlite_files, &postgres_files);
    assert!(differences.is_empty(), "{}", differences.join("\n"));
}

// AC: SV-07.4
#[test]
fn sv_07_4_both_migrators_have_the_same_versions_and_names() {
    let versions_and_names = |migrator: &Migrator| -> Vec<(i64, String)> {
        migrator
            .iter()
            .map(|migration| (migration.version, migration.description.to_string()))
            .collect()
    };
    assert_eq!(
        versions_and_names(&SQLITE_MIGRATOR),
        versions_and_names(&POSTGRES_MIGRATOR)
    );
}

// AC: SV-07.4
#[test]
fn sv_07_4_a_migration_only_one_folder_has_is_named() {
    let file_set = |file_names: &[&str]| -> BTreeSet<String> {
        file_names
            .iter()
            .map(|file_name| (*file_name).to_owned())
            .collect()
    };
    let sqlite_files = file_set(&["0001_users.sql", "0002_user_names.sql"]);
    let postgres_files = file_set(&["0001_users.sql", "0002_names.sql"]);
    assert_eq!(
        migration_folder_differences(&sqlite_files, &postgres_files),
        vec![
            "migrations/postgres/ lacks 0002_user_names.sql".to_owned(),
            "migrations/sqlite/ lacks 0002_names.sql".to_owned(),
        ]
    );
    assert!(migration_folder_differences(&sqlite_files, &sqlite_files).is_empty());
}
