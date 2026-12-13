//! The SQLite app database: the file, its connections, the migrations and the ports it implements.

use std::path::{Path, PathBuf};
use std::time::Duration;

use async_trait::async_trait;
use sqlx::SqlitePool;
use sqlx::migrate::MigrateError;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::config::Settings;
use crate::error::AppError;
use crate::features::accounts::repository::{NewUser, User, UserRepository, UserWithPasswordHash};
use crate::features::auth::repository::{NewSession, SessionRepository, SetupState, StoredSession};
use crate::features::health::HealthCheck;

/// The app database's file in the data folder when no database setting is given (decision D6).
pub const DATABASE_FILE_NAME: &str = "dbtablesketch.sqlite3";

/// How long a connection waits for a lock held by another one before it fails, and how long a
/// request waits for a free connection.
pub const SQLITE_BUSY_TIMEOUT: Duration = Duration::from_secs(5);

/// The scheme of a SQLite database setting (`sqlite://<path>`).
pub const SQLITE_URL_PREFIX: &str = "sqlite://";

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
                .value()
                .strip_prefix(SQLITE_URL_PREFIX)
                .unwrap_or(database_url.value()),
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

/// Times are stored as RFC 3339 text in UTC.
fn stored_time(time: OffsetDateTime) -> Result<String, AppError> {
    time.format(&Rfc3339).map_err(AppError::internal)
}

/// A time read back from its RFC 3339 text.
fn read_time(text: &str) -> Result<OffsetDateTime, AppError> {
    OffsetDateTime::parse(text, &Rfc3339).map_err(AppError::internal)
}

#[async_trait]
impl UserRepository for SqliteDatabase {
    async fn create_first_user(&self, new_user: NewUser) -> Result<Option<User>, AppError> {
        let created_at = stored_time(new_user.created_at)?;
        // One statement on the one writer connection: the check and the insert cannot interleave
        // with another setup's (SV-03.5).
        let inserted = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)",
        )
        .bind(&new_user.id)
        .bind(&new_user.name)
        .bind(&new_user.email)
        .bind(&new_user.password_hash)
        .bind(&new_user.role)
        .bind(&created_at)
        .bind(&created_at)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if inserted.rows_affected() == 0 {
            return Ok(None);
        }
        Ok(Some(User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
        }))
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError> {
        // The email column compares with `COLLATE NOCASE`.
        let row = sqlx::query_as::<_, (String, String, String, String, String)>(
            "SELECT id, name, email, role, password_hash FROM users WHERE email = ?",
        )
        .bind(email.trim())
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(
            |(id, name, email, role, password_hash)| UserWithPasswordHash {
                user: User {
                    id,
                    name,
                    email,
                    role,
                },
                password_hash,
            },
        ))
    }

    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        updated_at: OffsetDateTime,
    ) -> Result<bool, AppError> {
        let updated =
            sqlx::query("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
                .bind(password_hash)
                .bind(stored_time(updated_at)?)
                .bind(user_id)
                .execute(&self.writer)
                .await
                .map_err(AppError::internal)?;
        Ok(updated.rows_affected() > 0)
    }
}

#[async_trait]
impl SessionRepository for SqliteDatabase {
    async fn create_session(&self, new_session: NewSession) -> Result<(), AppError> {
        let created_at = stored_time(new_session.created_at)?;
        let expires_at = stored_time(new_session.expires_at)?;
        sqlx::query(
            "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) \
             VALUES (?, ?, ?, ?, ?)",
        )
        .bind(&new_session.token_hash)
        .bind(&new_session.user_id)
        .bind(&created_at)
        .bind(&created_at)
        .bind(&expires_at)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        Ok(())
    }

    async fn find_session(&self, token_hash: &str) -> Result<Option<StoredSession>, AppError> {
        let row = sqlx::query_as::<_, (String, String, String, String, String, String)>(
            "SELECT users.id, users.name, users.email, users.role, \
             sessions.last_used_at, sessions.expires_at \
             FROM sessions JOIN users ON users.id = sessions.user_id \
             WHERE sessions.token_hash = ?",
        )
        .bind(token_hash)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        let Some((id, name, email, role, last_used_at, expires_at)) = row else {
            return Ok(None);
        };
        Ok(Some(StoredSession {
            user: User {
                id,
                name,
                email,
                role,
            },
            last_used_at: read_time(&last_used_at)?,
            expires_at: read_time(&expires_at)?,
        }))
    }

    async fn renew_session(
        &self,
        token_hash: &str,
        last_used_at: OffsetDateTime,
        expires_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        sqlx::query("UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?")
            .bind(stored_time(last_used_at)?)
            .bind(stored_time(expires_at)?)
            .bind(token_hash)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_session(&self, token_hash: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE token_hash = ?")
            .bind(token_hash)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_user_sessions(&self, user_id: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE user_id = ?")
            .bind(user_id)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }
}
