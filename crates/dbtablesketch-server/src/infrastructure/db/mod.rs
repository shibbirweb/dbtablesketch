//! The app database (decision D6): SQLite in the data folder by default, PostgreSQL when
//! `DBTABLESKETCH_DATABASE_URL` names one, both through SQLx behind the same ports.

mod postgres;
mod sqlite;

use std::fmt;
use std::path::PathBuf;
use std::sync::Arc;

pub use postgres::{POSTGRES_MIGRATOR, PostgresDatabase, open_postgres_database};
pub use sqlite::{
    DATABASE_FILE_NAME, SQLITE_BUSY_TIMEOUT, SQLITE_MIGRATOR, SQLITE_URL_PREFIX, SqliteDatabase,
    database_path, open_sqlite_database,
};

use sqlx::migrate::{MigrateError, Migrator};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::config::Settings;
use crate::error::AppError;
use crate::features::accounts::repository::UserRepository;
use crate::features::auth::repository::{SessionRepository, SetupState};
use crate::features::diagrams::repository::{DiagramListEntry, DiagramRepository};
use crate::features::health::HealthCheck;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::sharing::repository::{
    DiagramAccess, SharedVersion, SharedVersionListEntry, SharingRepository, Visibility,
};
use crate::features::sharing::share_id::ShareId;
use crate::features::snapshots::repository::SnapshotRepository;
use crate::features::versions::repository::{StoredVersion, VersionListEntry, VersionRepository};

/// The open app database as the rest of the server sees it: its ports, whichever database is
/// behind them, and a way to close its connections. `AppState` is built from it, so handlers and
/// services never learn which database they use.
#[derive(Clone)]
pub struct AppDatabase {
    /// Whether the database answers, for `GET /api/health`.
    pub health: Arc<dyn HealthCheck>,
    /// Whether the first user exists.
    pub setup: Arc<dyn SetupState>,
    /// Where users are stored.
    pub users: Arc<dyn UserRepository>,
    /// Where sign-in sessions are stored.
    pub sessions: Arc<dyn SessionRepository>,
    /// Where diagrams are stored.
    pub diagrams: Arc<dyn DiagramRepository>,
    /// Where tagged versions of the diagrams are stored.
    pub versions: Arc<dyn VersionRepository>,
    /// Where the diagrams' visibility and share ids are stored.
    pub sharing: Arc<dyn SharingRepository>,
    /// Where the playground's snapshots are stored.
    pub snapshots: Arc<dyn SnapshotRepository>,
    /// Where the instance settings are stored.
    pub instance_settings: Arc<dyn InstanceSettingsRepository>,
    connections: DatabaseConnections,
}

/// The connections an [`AppDatabase`] closes when the server stops.
#[derive(Clone)]
enum DatabaseConnections {
    Sqlite(SqliteDatabase),
    Postgres(PostgresDatabase),
}

impl AppDatabase {
    /// Closes every connection: SQLite folds its write-ahead log back into the file first.
    pub async fn close(&self) {
        match &self.connections {
            DatabaseConnections::Sqlite(database) => database.close().await,
            DatabaseConnections::Postgres(database) => database.close().await,
        }
    }
}

impl From<SqliteDatabase> for AppDatabase {
    fn from(database: SqliteDatabase) -> Self {
        let ports = Arc::new(database.clone());
        Self {
            health: ports.clone(),
            setup: ports.clone(),
            users: ports.clone(),
            sessions: ports.clone(),
            diagrams: ports.clone(),
            versions: ports.clone(),
            sharing: ports.clone(),
            snapshots: ports.clone(),
            instance_settings: ports,
            connections: DatabaseConnections::Sqlite(database),
        }
    }
}

impl From<PostgresDatabase> for AppDatabase {
    fn from(database: PostgresDatabase) -> Self {
        let ports = Arc::new(database.clone());
        Self {
            health: ports.clone(),
            setup: ports.clone(),
            users: ports.clone(),
            sessions: ports.clone(),
            diagrams: ports.clone(),
            versions: ports.clone(),
            sharing: ports.clone(),
            snapshots: ports.clone(),
            instance_settings: ports,
            connections: DatabaseConnections::Postgres(database),
        }
    }
}

/// Opens the app database the settings name (SV-07.2) and applies its migrations: the SQLite
/// file, or PostgreSQL after waiting for it to answer (SV-07.7). No error holds a database
/// password.
pub async fn open_app_database(settings: &Settings) -> Result<AppDatabase, DatabaseError> {
    match DatabaseLocation::from_settings(settings) {
        DatabaseLocation::SqliteFile(_) => Ok(open_sqlite_database(settings).await?.into()),
        DatabaseLocation::Postgres(postgres_url) => Ok(open_postgres_database(
            &postgres_url,
            settings.database_connect_wait(),
        )
        .await?
        .into()),
    }
}

/// Times are stored as RFC 3339 text in UTC, in both databases.
fn stored_time(time: OffsetDateTime) -> Result<String, AppError> {
    time.format(&Rfc3339).map_err(AppError::internal)
}

/// Whether a statement failed on a unique index, such as another user's email (AC-01.5). Both
/// drivers read their database's own code: PostgreSQL's `23505`, SQLite's
/// `SQLITE_CONSTRAINT_UNIQUE`.
fn is_unique_violation(error: &sqlx::Error) -> bool {
    matches!(error, sqlx::Error::Database(database_error) if database_error.is_unique_violation())
}

/// A time read back from its RFC 3339 text.
fn read_time(text: &str) -> Result<OffsetDateTime, AppError> {
    OffsetDateTime::parse(text, &Rfc3339).map_err(AppError::internal)
}

/// A row of the diagram list as both adapters select it: `id`, `revision`, `name`,
/// `description`, `dialect`, `table_count`, `created_at`, `updated_at`, the stored thumbnail's
/// revision (`NULL` without one), whether the owner marked it as a favorite, `visibility` and
/// `share_id` (`NULL` while private).
type DiagramListRow = (
    String,
    i64,
    String,
    String,
    String,
    i64,
    String,
    String,
    Option<i64>,
    bool,
    String,
    Option<String>,
);

/// A diagram's access from its `visibility` and `share_id` columns.
fn diagram_access(visibility: &str, share_id: Option<String>) -> Result<DiagramAccess, AppError> {
    Ok(DiagramAccess {
        visibility: Visibility::parse(visibility)
            .ok_or_else(|| AppError::internal("a stored visibility is private or public"))?,
        share_id: share_id.map(ShareId::from_stored),
    })
}

/// Puts list entries newest `updated_at` first, the newer id first on a tie. Done on the read
/// times rather than in SQL, since RFC 3339 text with fractions of a second of different lengths
/// (`10:00:00Z`, `10:00:00.5Z`) does not sort as text in time order.
fn sort_newest_first(entries: &mut [DiagramListEntry]) {
    entries.sort_by(|first, second| {
        second
            .updated_at
            .cmp(&first.updated_at)
            .then_with(|| second.id.cmp(&first.id))
    });
}

/// A row of a diagram's version list as both adapters select it: `id`, `name`, `note`,
/// `revision`, `created_at` and the author's name (`NULL` once their account is deleted).
type VersionListRow = (String, String, String, i64, String, Option<String>);

/// A row of one version as both adapters select it: [`VersionListRow`]'s columns, then `document`.
type StoredVersionRow = (String, String, String, i64, String, Option<String>, String);

/// A version of the list from its row.
fn version_list_entry(
    (id, name, note, revision, created_at, author_name): VersionListRow,
) -> Result<VersionListEntry, AppError> {
    Ok(VersionListEntry {
        id,
        name,
        note,
        revision,
        created_at: read_time(&created_at)?,
        author_name,
    })
}

/// A version with its document from its row.
fn stored_version(
    (id, name, note, revision, created_at, author_name, document): StoredVersionRow,
) -> Result<StoredVersion, AppError> {
    Ok(StoredVersion {
        entry: version_list_entry((id, name, note, revision, created_at, author_name))?,
        document,
    })
}

/// The version list from its rows, newest `created_at` first, the higher id first on a tie. Sorted
/// on the read times, as [`sort_newest_first`] does.
fn version_list_entries(rows: Vec<VersionListRow>) -> Result<Vec<VersionListEntry>, AppError> {
    let mut entries = rows
        .into_iter()
        .map(version_list_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    entries.sort_by(|first, second| {
        second
            .created_at
            .cmp(&first.created_at)
            .then_with(|| second.id.cmp(&first.id))
    });
    Ok(entries)
}

/// A row of a public diagram's version list as both adapters select it: `id`, `name` and
/// `created_at`, all `NULL` in the one row of a diagram without versions.
type SharedVersionListRow = (Option<String>, Option<String>, Option<String>);

/// A row of one version of a public diagram as both adapters select it: `id`, `name`,
/// `created_at` and `document`.
type SharedVersionRow = (String, String, String, String);

/// A public diagram's version list from its rows, newest `created_at` first, the higher id first on
/// a tie, as [`version_list_entries`] sorts the owner's.
fn shared_version_list_entries(
    rows: Vec<SharedVersionListRow>,
) -> Result<Vec<SharedVersionListEntry>, AppError> {
    let mut entries = Vec::with_capacity(rows.len());
    for row in rows {
        if let (Some(id), Some(name), Some(created_at)) = row {
            entries.push(SharedVersionListEntry {
                id,
                name,
                created_at: read_time(&created_at)?,
            });
        }
    }
    entries.sort_by(|first, second| {
        second
            .created_at
            .cmp(&first.created_at)
            .then_with(|| second.id.cmp(&first.id))
    });
    Ok(entries)
}

/// A public diagram's version with its document from its row.
fn shared_version(
    (id, name, created_at, document): SharedVersionRow,
) -> Result<SharedVersion, AppError> {
    Ok(SharedVersion {
        entry: SharedVersionListEntry {
            id,
            name,
            created_at: read_time(&created_at)?,
        },
        document,
    })
}

/// The schemes of a PostgreSQL database setting.
pub const POSTGRES_URL_PREFIXES: [&str; 2] = ["postgres://", "postgresql://"];

/// What replaces a password in a database address that is shown or logged (SV-07.8).
pub const HIDDEN_PASSWORD: &str = "***";

/// Why the app database could not be opened. Each one names the database (a SQLite file's path,
/// or a PostgreSQL address with its password hidden), for the startup error.
#[derive(Debug, thiserror::Error)]
pub enum DatabaseError {
    /// A folder for the database could not be created.
    #[error("could not create the folder {}: {source}", .path.display())]
    CreateFolder {
        /// The folder.
        path: PathBuf,
        /// Why it failed.
        source: std::io::Error,
    },
    /// The database file could not be opened or created.
    #[error("could not open the app database {}: {source}", .path.display())]
    Open {
        /// The database file.
        path: PathBuf,
        /// Why it failed.
        source: sqlx::Error,
    },
    /// The migrations could not be applied.
    #[error("could not migrate the app database {database}: {source}")]
    Migrate {
        /// The SQLite file's path or the PostgreSQL address with its password hidden.
        database: String,
        /// Why it failed.
        source: MigrateError,
    },
    /// The database holds a migration newer than any this build has, so a newer version of the
    /// server migrated it (SV-07.3). Startup stops rather than run on a schema it does not know.
    #[error(
        "the app database {database} was migrated by a newer version of DBTableSketch (migration {applied_version}); this build knows migrations up to {newest_known_version} ({newest_known_name})"
    )]
    NewerDatabase {
        /// The SQLite file's path or the PostgreSQL address with its password hidden.
        database: String,
        /// The applied migration this build does not have.
        applied_version: i64,
        /// The newest migration this build has.
        newest_known_version: i64,
        /// Its name, `sessions` for `0003_sessions.sql`.
        newest_known_name: String,
    },
    /// The PostgreSQL URL could not be read. The URL is not shown, since it can hold a password.
    #[error(
        "DBTABLESKETCH_DATABASE_URL is not a valid PostgreSQL URL (postgres://user:password@host:port/database)"
    )]
    InvalidPostgresUrl,
    /// PostgreSQL did not answer within the connect wait (SV-07.7). Names the host, never the
    /// password.
    #[error(
        "could not reach the PostgreSQL database at {host} within {} (the last try: {reason})",
        seconds_text(*.wait_seconds)
    )]
    Unreachable {
        /// The host and port, `db.example.com:5432`.
        host: String,
        /// How long startup tried, `DBTABLESKETCH_DATABASE_CONNECT_SECONDS`.
        wait_seconds: u64,
        /// Why the last try failed, without the URL.
        reason: String,
    },
}

/// `1 second`, `30 seconds`.
fn seconds_text(seconds: u64) -> String {
    if seconds == 1 {
        return "1 second".to_owned();
    }
    format!("{seconds} seconds")
}

/// The error for a failed migration run on `database`: [`DatabaseError::NewerDatabase`] when the
/// database holds a migration newer than the newest in `migrator`, otherwise
/// [`DatabaseError::Migrate`].
fn migration_error(source: MigrateError, migrator: &Migrator, database: String) -> DatabaseError {
    let newest_known = migrator.iter().max_by_key(|migration| migration.version);
    match (source, newest_known) {
        (MigrateError::VersionMissing(applied_version), Some(newest_known))
            if applied_version > newest_known.version =>
        {
            DatabaseError::NewerDatabase {
                database,
                applied_version,
                newest_known_version: newest_known.version,
                newest_known_name: newest_known.description.to_string(),
            }
        }
        (source, _) => DatabaseError::Migrate { database, source },
    }
}

/// Where the app database is, worked out from the settings by [`DatabaseLocation::from_settings`].
/// The settings checked the URL's scheme already, so every value is one of these.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DatabaseLocation {
    /// A SQLite file: `sqlite://<path>`, or `dbtablesketch.sqlite3` in the data folder.
    SqliteFile(PathBuf),
    /// A PostgreSQL database: `postgres://...` or `postgresql://...`.
    Postgres(PostgresUrl),
}

impl DatabaseLocation {
    /// The database the settings name: PostgreSQL for a `postgres://` or `postgresql://` URL,
    /// otherwise the SQLite file of [`database_path`].
    pub fn from_settings(settings: &Settings) -> Self {
        let database_url = settings
            .database_url
            .as_ref()
            .map(|database_url| database_url.value());
        match database_url {
            Some(database_url) if is_postgres_url(database_url) => {
                Self::Postgres(PostgresUrl(database_url.to_owned()))
            }
            _ => Self::SqliteFile(database_path(settings)),
        }
    }

    /// The database kind as the startup line names it: `sqlite` or `postgres`.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::SqliteFile(_) => "sqlite",
            Self::Postgres(_) => "postgres",
        }
    }

    /// The address the startup line shows: the SQLite file's full path, or the PostgreSQL URL with
    /// its password replaced by `***` (SV-07.8).
    pub fn address(&self) -> String {
        match self {
            Self::SqliteFile(path) => std::path::absolute(path)
                .unwrap_or_else(|_| path.clone())
                .display()
                .to_string(),
            Self::Postgres(postgres_url) => redacted_database_address(postgres_url.value()),
        }
    }
}

/// A PostgreSQL URL. It can hold a password, so `Debug` shows only the redacted address.
#[derive(Clone, PartialEq, Eq)]
pub struct PostgresUrl(String);

impl PostgresUrl {
    /// The URL as it was set, for the one place that connects with it.
    pub fn value(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for PostgresUrl {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            formatter,
            "PostgresUrl({})",
            redacted_database_address(&self.0)
        )
    }
}

/// Whether a database URL names PostgreSQL (`postgres://` or `postgresql://`).
pub fn is_postgres_url(database_url: &str) -> bool {
    POSTGRES_URL_PREFIXES
        .iter()
        .any(|prefix| database_url.starts_with(prefix))
}

/// A database URL with the password in its user part replaced by `***`
/// (`postgres://user:***@host:5432/db`), for the startup line and error messages (SV-07.8).
///
/// The user part ends at the last `@` before the query (`?`) or fragment (`#`), so a password
/// with an `@` or `/` that was not percent-encoded is hidden as a whole as well. A URL without
/// `scheme://` or without a password comes back as it is.
pub fn redacted_database_address(database_url: &str) -> String {
    let Some((scheme, after_scheme)) = database_url.split_once("://") else {
        return database_url.to_owned();
    };
    let query_start = after_scheme.find(['?', '#']).unwrap_or(after_scheme.len());
    let Some(user_part_end) = after_scheme[..query_start].rfind('@') else {
        return database_url.to_owned();
    };
    let user_part = &after_scheme[..user_part_end];
    let Some((user_name, _password)) = user_part.split_once(':') else {
        return database_url.to_owned();
    };
    let after_user_part = &after_scheme[user_part_end..];
    format!("{scheme}://{user_name}:{HIDDEN_PASSWORD}{after_user_part}")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A test password, built at run time (the server-accounts plan's D8).
    fn test_password() -> String {
        "not-a-real-password-".repeat(2)
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_the_password_in_a_postgres_url_is_replaced() {
        let password = test_password();
        let address = redacted_database_address(&format!(
            "postgres://dbtablesketch:{password}@db.example.com:5432/dbtablesketch"
        ));
        assert_eq!(
            address,
            "postgres://dbtablesketch:***@db.example.com:5432/dbtablesketch"
        );
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_the_password_in_a_postgresql_url_with_a_query_is_replaced() {
        let password = test_password();
        let address = redacted_database_address(&format!(
            "postgresql://ada:{password}@localhost/dbtablesketch?sslmode=require"
        ));
        assert_eq!(
            address,
            "postgresql://ada:***@localhost/dbtablesketch?sslmode=require"
        );
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_a_url_without_a_password_is_kept() {
        for database_url in [
            "postgres://db.example.com:5432/dbtablesketch",
            "postgres://ada@db.example.com/dbtablesketch",
            "sqlite://data/dbtablesketch.sqlite3",
        ] {
            assert_eq!(redacted_database_address(database_url), database_url);
        }
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_an_escaped_or_unescaped_password_is_hidden_as_a_whole() {
        let password = test_password();
        let escaped = redacted_database_address(&format!(
            "postgres://ada:{password}%40%2F%3A@db.example.com/dbtablesketch"
        ));
        assert_eq!(escaped, "postgres://ada:***@db.example.com/dbtablesketch");
        let unescaped = redacted_database_address(&format!(
            "postgres://ada:{password}@/:@db.example.com/dbtablesketch"
        ));
        assert_eq!(unescaped, "postgres://ada:***@db.example.com/dbtablesketch");
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_debug_hides_the_password_of_a_postgres_url() {
        let password = test_password();
        let postgres_url = PostgresUrl(format!("postgres://ada:{password}@localhost/db"));
        let debug_text = format!("{postgres_url:?}");
        assert!(!debug_text.contains(&password), "debug: {debug_text}");
        assert_eq!(debug_text, "PostgresUrl(postgres://ada:***@localhost/db)");
    }
}
