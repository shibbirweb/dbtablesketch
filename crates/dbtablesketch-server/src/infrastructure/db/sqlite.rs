//! The SQLite app database: the file, its connections, the migrations and the ports it implements.

use std::path::{Path, PathBuf};
use std::time::Duration;

use async_trait::async_trait;
use sqlx::SqlitePool;
use sqlx::migrate::MigrateError;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};

use crate::config::Settings;
use crate::error::AppError;
use crate::features::auth::repository::SetupState;
use crate::features::health::HealthCheck;

/// The app database's file in the data folder when no database setting is given (decision D6).
pub const DATABASE_FILE_NAME: &str = "dbtablesketch.sqlite3";

/// How long a connection waits for a lock held by another one before it fails, and how long a
/// request waits for a free connection.
pub const SQLITE_BUSY_TIMEOUT: Duration = Duration::from_secs(5);

/// The scheme of a SQLite database setting (`sqlite://<path>`).
const SQLITE_URL_PREFIX: &str = "sqlite://";

/// How many read-only connections queries share; writes go through the one writer connection.
const READER_CONNECTIONS: u32 = 4;

/// Why the app database could not be opened. Each one names the path, for the startup error.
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
    /// The migrations could not be applied, or the database was migrated by a newer version.
    #[error("could not migrate the app database {}: {source}", .path.display())]
    Migrate {
        /// The database file.
        path: PathBuf,
        /// Why it failed.
        source: MigrateError,
    },
}

/// The open SQLite app database: one writer connection (SQLite takes one writer at a time) and a
/// few read-only connections on the same file, in WAL mode so readers never wait for the writer.
#[derive(Clone)]
pub struct SqliteDatabase {
    writer: SqlitePool,
    readers: SqlitePool,
}

impl SqliteDatabase {
    /// The connection writes go through; repositories that write use it.
    pub fn writer(&self) -> &SqlitePool {
        &self.writer
    }

    /// Closes the readers, then the writer, so SQLite folds the write-ahead log back into the
    /// database file before the process exits.
    pub async fn close(&self) {
        self.readers.close().await;
        self.writer.close().await;
    }
}

/// Creates the data folder when it is missing, opens (or creates) the app database, applies every
/// migration from `migrations/sqlite/` on the writer, then opens the readers. Runs before the
/// server listens; a database migrated by a newer version is an error.
pub async fn open_sqlite_database(settings: &Settings) -> Result<SqliteDatabase, DatabaseError> {
    create_folder(&settings.data_dir)?;
    let database_path = database_path(settings);
    if let Some(database_folder) = database_path
        .parent()
        .filter(|folder| !folder.as_os_str().is_empty())
    {
        create_folder(database_folder)?;
    }

    let writer_options = SqliteConnectOptions::new()
        .filename(&database_path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(SQLITE_BUSY_TIMEOUT)
        .foreign_keys(true);
    let writer = SqlitePoolOptions::new()
        .max_connections(1)
        .min_connections(1)
        .idle_timeout(None)
        .max_lifetime(None)
        .acquire_timeout(SQLITE_BUSY_TIMEOUT)
        .connect_with(writer_options)
        .await
        .map_err(|source| DatabaseError::Open {
            path: database_path.clone(),
            source,
        })?;

    sqlx::migrate!("./migrations/sqlite")
        .run(&writer)
        .await
        .map_err(|source| DatabaseError::Migrate {
            path: database_path.clone(),
            source,
        })?;

    // The file is in WAL mode now, which readers keep without setting it.
    let reader_options = SqliteConnectOptions::new()
        .filename(&database_path)
        .read_only(true)
        .busy_timeout(SQLITE_BUSY_TIMEOUT)
        .foreign_keys(true);
    let readers = SqlitePoolOptions::new()
        .max_connections(READER_CONNECTIONS)
        .acquire_timeout(SQLITE_BUSY_TIMEOUT)
        .connect_with(reader_options)
        .await
        .map_err(|source| DatabaseError::Open {
            path: database_path.clone(),
            source,
        })?;

    Ok(SqliteDatabase { writer, readers })
}

/// The database file: the path in `sqlite://<path>`, or `dbtablesketch.sqlite3` in the data
/// folder when the setting is not given.
pub fn database_path(settings: &Settings) -> PathBuf {
    match &settings.database_url {
        Some(database_url) => PathBuf::from(
            database_url
                .strip_prefix(SQLITE_URL_PREFIX)
                .unwrap_or(database_url),
        ),
        None => settings.data_dir.join(DATABASE_FILE_NAME),
    }
}

fn create_folder(folder: &Path) -> Result<(), DatabaseError> {
    std::fs::create_dir_all(folder).map_err(|source| DatabaseError::CreateFolder {
        path: folder.to_path_buf(),
        source,
    })
}

#[async_trait]
impl HealthCheck for SqliteDatabase {
    async fn database_answers(&self) -> bool {
        sqlx::query("SELECT 1").execute(&self.readers).await.is_ok()
    }
}

#[async_trait]
impl SetupState for SqliteDatabase {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        sqlx::query_scalar::<_, bool>("SELECT EXISTS (SELECT 1 FROM users)")
            .fetch_one(&self.readers)
            .await
            .map_err(AppError::internal)
    }
}
