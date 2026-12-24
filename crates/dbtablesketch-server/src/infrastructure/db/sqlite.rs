//! The SQLite app database: the file, its connections, the migrations and the ports it implements.

use std::path::{Path, PathBuf};
use std::time::Duration;

use async_trait::async_trait;
use sqlx::SqlitePool;
use sqlx::migrate::Migrator;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use time::OffsetDateTime;

use super::{
    DatabaseError, DiagramListRow, SharedVersionListRow, SharedVersionRow, StoredVersionRow,
    VersionListRow, diagram_access, is_unique_violation, migration_error, read_time,
    shared_version, shared_version_list_entries, sort_newest_first, stored_time, stored_version,
    version_list_entries,
};
use crate::config::Settings;
use crate::error::AppError;
use crate::features::accounts::repository::{
    NewUser, ProfileUpdate, User, UserRepository, UserWithPasswordHash,
};
use crate::features::auth::repository::{NewSession, SessionRepository, SetupState, StoredSession};
use crate::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramListFields, DiagramRepository,
    NewDiagram, SaveOutcome, StoredDiagram, ThumbnailOutcome,
};
use crate::features::health::HealthCheck;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::sharing::repository::{
    NewShareIdOutcome, ShareImage, ShareImageOutcome, SharedDiagram, SharedVersion,
    SharedVersionListEntry, SharingRepository,
};
use crate::features::sharing::share_id::ShareId;
use crate::features::snapshots::repository::{
    NewSnapshot, OpenSnapshotOutcome, SnapshotRepository, StoredSnapshot,
};
use crate::features::snapshots::snapshot_id::SnapshotId;
use crate::features::versions::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionListEntry, VersionRepository,
};

/// The app database's file in the data folder when no database setting is given (decision D6).
pub const DATABASE_FILE_NAME: &str = "dbtablesketch.sqlite3";

/// How long a connection waits for a lock held by another one before it fails, and how long a
/// request waits for a free connection.
pub const SQLITE_BUSY_TIMEOUT: Duration = Duration::from_secs(5);

/// The scheme of a SQLite database setting (`sqlite://<path>`).
pub const SQLITE_URL_PREFIX: &str = "sqlite://";

/// How many read-only connections queries share; writes go through the one writer connection.
const READER_CONNECTIONS: u32 = 4;

/// The SQLite migrations from `migrations/sqlite/`, built into the binary. sqlx runs each one in a
/// transaction of its own (SV-07.3).
pub static SQLITE_MIGRATOR: Migrator = sqlx::migrate!("./migrations/sqlite");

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

    SQLITE_MIGRATOR.run(&writer).await.map_err(|source| {
        migration_error(
            source,
            &SQLITE_MIGRATOR,
            database_path.display().to_string(),
        )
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

    async fn create_member(&self, new_user: NewUser) -> Result<Option<User>, AppError> {
        let created_at = stored_time(new_user.created_at)?;
        // The email column is `UNIQUE COLLATE NOCASE`, so `ON CONFLICT DO NOTHING` skips an email
        // that differs only in case, in the same statement as the insert (AC-01.3).
        let inserted = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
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

    async fn find_with_password_hash(
        &self,
        user_id: &str,
    ) -> Result<Option<UserWithPasswordHash>, AppError> {
        let row = sqlx::query_as::<_, (String, String, String, String, String)>(
            "SELECT id, name, email, role, password_hash FROM users WHERE id = ?",
        )
        .bind(user_id)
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

    async fn update_profile(
        &self,
        user_id: &str,
        name: &str,
        email: &str,
        updated_at: OffsetDateTime,
    ) -> Result<ProfileUpdate, AppError> {
        // The unique index on the email refuses another user's email inside this statement, so
        // two changes at the same time cannot both store it (AC-01.5).
        let updated = sqlx::query_as::<_, (String, String, String, String)>(
            "UPDATE users SET name = ?, email = ?, updated_at = ? WHERE id = ? \
             RETURNING id, name, email, role",
        )
        .bind(name)
        .bind(email)
        .bind(stored_time(updated_at)?)
        .bind(user_id)
        .fetch_optional(&self.writer)
        .await;
        match updated {
            Ok(Some((id, name, email, role))) => Ok(ProfileUpdate::Updated(User {
                id,
                name,
                email,
                role,
            })),
            Ok(None) => Ok(ProfileUpdate::NotFound),
            Err(error) if is_unique_violation(&error) => Ok(ProfileUpdate::EmailTaken),
            Err(error) => Err(AppError::internal(error)),
        }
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

    async fn delete_account(&self, user_id: &str) -> Result<bool, AppError> {
        // Explicit statements in one transaction (D1): the diagrams go by their own statement
        // before the user, so a failure after them rolls everything back (AC-02.3). Their
        // favorites, thumbnails, share images and versions, and the user's favorites on other
        // diagrams, go by `ON DELETE CASCADE`. A dropped transaction rolls back.
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        sqlx::query("DELETE FROM sessions WHERE user_id = ?")
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query("DELETE FROM diagrams WHERE owner_user_id = ?")
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let deleted = sqlx::query("DELETE FROM users WHERE id = ?")
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(false);
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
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

    async fn delete_other_user_sessions(
        &self,
        user_id: &str,
        kept_token_hash: &str,
    ) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?")
            .bind(user_id)
            .bind(kept_token_hash)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }
}

#[async_trait]
impl DiagramRepository for SqliteDatabase {
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError> {
        let created_at = stored_time(new_diagram.created_at)?;
        let list_fields = &new_diagram.list_fields;
        // An id any user's diagram has already changes no row (decision D2).
        let inserted = sqlx::query(
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING",
        )
        .bind(&new_diagram.id)
        .bind(&new_diagram.owner_user_id)
        .bind(&new_diagram.document)
        .bind(&list_fields.name)
        .bind(&list_fields.description)
        .bind(&list_fields.dialect)
        .bind(list_fields.table_count)
        .bind(&created_at)
        .bind(&created_at)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if inserted.rows_affected() == 0 {
            return Ok(CreateOutcome::AlreadyExists);
        }
        Ok(CreateOutcome::Created {
            revision: 1,
            updated_at: new_diagram.created_at,
        })
    }

    async fn find(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<StoredDiagram>, AppError> {
        let row = sqlx::query_as::<_, (String, i64, String, String, String, Option<String>)>(
            "SELECT id, revision, document, updated_at, visibility, share_id FROM diagrams \
             WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        let Some((id, revision, document, updated_at, visibility, share_id)) = row else {
            return Ok(None);
        };
        Ok(Some(StoredDiagram {
            id,
            revision,
            document,
            updated_at: read_time(&updated_at)?,
            access: diagram_access(&visibility, share_id)?,
        }))
    }

    async fn save(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        base_revision: i64,
        change: DiagramChange,
    ) -> Result<SaveOutcome, AppError> {
        let list_fields = &change.list_fields;
        // One conditional statement: of two saves from the same base revision only the first
        // finds it (decision D5).
        let saved = sqlx::query_as::<_, (i64, String, Option<String>)>(
            "UPDATE diagrams SET document = ?, name = ?, description = ?, dialect = ?, \
             table_count = ?, revision = revision + 1, updated_at = ? \
             WHERE id = ? AND owner_user_id = ? AND revision = ? RETURNING revision, \
             visibility, share_id",
        )
        .bind(&change.document)
        .bind(&list_fields.name)
        .bind(&list_fields.description)
        .bind(&list_fields.dialect)
        .bind(list_fields.table_count)
        .bind(stored_time(change.updated_at)?)
        .bind(diagram_id)
        .bind(owner_user_id)
        .bind(base_revision)
        .fetch_optional(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if let Some((revision, visibility, share_id)) = saved {
            return Ok(SaveOutcome::Saved {
                revision,
                updated_at: change.updated_at,
                access: diagram_access(&visibility, share_id)?,
            });
        }
        // No row changed: the diagram is missing, or another save moved its revision on.
        let stored_revision = sqlx::query_scalar::<_, i64>(
            "SELECT revision FROM diagrams WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(match stored_revision {
            Some(stored_revision) => SaveOutcome::RevisionConflict { stored_revision },
            None => SaveOutcome::NotFound,
        })
    }

    async fn delete(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError> {
        let deleted = sqlx::query("DELETE FROM diagrams WHERE id = ? AND owner_user_id = ?")
            .bind(diagram_id)
            .bind(owner_user_id)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected() > 0)
    }

    async fn list(&self, owner_user_id: &str) -> Result<Vec<DiagramListEntry>, AppError> {
        let rows = sqlx::query_as::<_, DiagramListRow>(
            "SELECT id, revision, name, description, dialect, table_count, created_at, updated_at, \
             (SELECT diagram_thumbnails.revision FROM diagram_thumbnails \
              WHERE diagram_thumbnails.diagram_id = diagrams.id), \
             EXISTS (SELECT 1 FROM diagram_favorites \
                     WHERE diagram_favorites.diagram_id = diagrams.id \
                     AND diagram_favorites.user_id = ?), \
             visibility, share_id FROM diagrams WHERE owner_user_id = ? ORDER BY updated_at DESC",
        )
        .bind(owner_user_id)
        .bind(owner_user_id)
        .fetch_all(&self.readers)
        .await
        .map_err(AppError::internal)?;
        let mut entries = rows
            .into_iter()
            .map(
                |(
                    id,
                    revision,
                    name,
                    description,
                    dialect,
                    table_count,
                    created_at,
                    updated_at,
                    thumbnail_revision,
                    is_favorite,
                    visibility,
                    share_id,
                )| {
                    Ok(DiagramListEntry {
                        id,
                        revision,
                        list_fields: DiagramListFields {
                            name,
                            description,
                            dialect,
                            table_count,
                        },
                        created_at: read_time(&created_at)?,
                        updated_at: read_time(&updated_at)?,
                        thumbnail_revision,
                        is_favorite,
                        access: diagram_access(&visibility, share_id)?,
                    })
                },
            )
            .collect::<Result<Vec<_>, AppError>>()?;
        sort_newest_first(&mut entries);
        Ok(entries)
    }

    async fn set_favorite(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        is_favorite: bool,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        // The owner check and the change in one transaction, so a diagram deleted in between
        // never gets a favorite row; the primary key keeps a second mark from adding one.
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let is_owned = sqlx::query_scalar::<_, i64>(
            "SELECT 1 FROM diagrams WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(AppError::internal)?
        .is_some();
        if !is_owned {
            return Ok(false);
        }
        if is_favorite {
            sqlx::query(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
                 VALUES (?, ?, ?) ON CONFLICT (diagram_id, user_id) DO NOTHING",
            )
            .bind(diagram_id)
            .bind(owner_user_id)
            .bind(stored_time(now)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        } else {
            sqlx::query("DELETE FROM diagram_favorites WHERE diagram_id = ? AND user_id = ?")
                .bind(diagram_id)
                .bind(owner_user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }

    async fn save_thumbnail(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        revision: i64,
        image: Vec<u8>,
        updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError> {
        // One statement: the owner check, and a stored thumbnail replaced only by one of its own
        // revision or a newer one, so a slow upload never replaces a newer thumbnail (SV-06.13).
        let stored = sqlx::query(
            "INSERT INTO diagram_thumbnails (diagram_id, revision, image, updated_at) \
             SELECT id, ?, ?, ? FROM diagrams WHERE id = ? AND owner_user_id = ? \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, updated_at = excluded.updated_at \
             WHERE diagram_thumbnails.revision <= excluded.revision",
        )
        .bind(revision)
        .bind(image)
        .bind(stored_time(updated_at)?)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() > 0 {
            return Ok(ThumbnailOutcome::Saved);
        }
        // No row changed: the diagram is missing, or a newer thumbnail is stored.
        let stored_revision = sqlx::query_scalar::<_, i64>(
            "SELECT diagram_thumbnails.revision FROM diagram_thumbnails \
             JOIN diagrams ON diagrams.id = diagram_thumbnails.diagram_id \
             WHERE diagrams.id = ? AND diagrams.owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(match stored_revision {
            Some(stored_revision) => ThumbnailOutcome::Outdated { stored_revision },
            None => ThumbnailOutcome::NotFound,
        })
    }

    async fn find_thumbnail(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<Vec<u8>>, AppError> {
        sqlx::query_scalar::<_, Vec<u8>>(
            "SELECT diagram_thumbnails.image FROM diagram_thumbnails \
             JOIN diagrams ON diagrams.id = diagram_thumbnails.diagram_id \
             WHERE diagrams.id = ? AND diagrams.owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)
    }
}

#[async_trait]
impl SharingRepository for SqliteDatabase {
    async fn make_public(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        new_share_id: &ShareId,
    ) -> Result<Option<ShareId>, AppError> {
        // One statement: of two requests at once, the second finds and keeps the first one's share
        // id (SH-01.1).
        let share_id = sqlx::query_scalar::<_, String>(
            "UPDATE diagrams SET visibility = 'public', share_id = COALESCE(share_id, ?) \
             WHERE id = ? AND owner_user_id = ? RETURNING share_id",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.writer)
        .await
        .map_err(AppError::internal)?;
        Ok(share_id.map(ShareId::from_stored))
    }

    async fn make_private(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError> {
        // The share image goes with the share id, in one transaction (SH-04.3). The diagram's row
        // changes first, which waits for an upload that is storing an image, so it goes too.
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let changed = sqlx::query(
            "UPDATE diagrams SET visibility = 'private', share_id = NULL \
             WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if changed.rows_affected() == 0 {
            return Ok(false);
        }
        sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = ?")
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }

    async fn replace_share_id(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        new_share_id: &ShareId,
    ) -> Result<NewShareIdOutcome, AppError> {
        // The share image goes with the old share id, as when the diagram is made private.
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let replaced = sqlx::query(
            "UPDATE diagrams SET share_id = ? \
             WHERE id = ? AND owner_user_id = ? AND visibility = 'public'",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if replaced.rows_affected() > 0 {
            sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = ?")
                .bind(diagram_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            transaction.commit().await.map_err(AppError::internal)?;
            return Ok(NewShareIdOutcome::Replaced);
        }
        drop(transaction);
        // No row changed: the diagram is missing or private.
        let is_owned = sqlx::query_scalar::<_, i64>(
            "SELECT 1 FROM diagrams WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?
        .is_some();
        Ok(if is_owned {
            NewShareIdOutcome::Private
        } else {
            NewShareIdOutcome::NotFound
        })
    }

    async fn find_shared(&self, share_id: &ShareId) -> Result<Option<SharedDiagram>, AppError> {
        let row = sqlx::query_as::<_, (i64, String, String)>(
            "SELECT revision, document, updated_at FROM diagrams \
             WHERE share_id = ? AND visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        let Some((revision, document, updated_at)) = row else {
            return Ok(None);
        };
        Ok(Some(SharedDiagram {
            revision,
            document,
            updated_at: read_time(&updated_at)?,
        }))
    }

    async fn save_share_image(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        revision: i64,
        share_image: ShareImage,
    ) -> Result<ShareImageOutcome, AppError> {
        // One statement: the owner and visibility check, and a stored image replaced only by one of
        // its own revision or a newer one (SH-04.2).
        let stored = sqlx::query(
            "INSERT INTO diagram_share_images (diagram_id, revision, image, content_hash) \
             SELECT id, ?, ?, ? FROM diagrams \
             WHERE id = ? AND owner_user_id = ? AND visibility = 'public' \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, content_hash = excluded.content_hash \
             WHERE diagram_share_images.revision <= excluded.revision",
        )
        .bind(revision)
        .bind(share_image.image)
        .bind(share_image.content_hash)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() > 0 {
            return Ok(ShareImageOutcome::Saved);
        }
        // No row changed: the diagram is missing or private, or a newer image is stored.
        let stored_revision = sqlx::query_scalar::<_, Option<i64>>(
            "SELECT diagram_share_images.revision FROM diagrams \
             LEFT JOIN diagram_share_images ON diagram_share_images.diagram_id = diagrams.id \
             WHERE diagrams.id = ? AND diagrams.owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(match stored_revision {
            Some(Some(stored_revision)) => ShareImageOutcome::Outdated { stored_revision },
            Some(None) => ShareImageOutcome::Private,
            None => ShareImageOutcome::NotFound,
        })
    }

    async fn find_share_image(&self, share_id: &ShareId) -> Result<Option<ShareImage>, AppError> {
        let row = sqlx::query_as::<_, (Vec<u8>, String)>(
            "SELECT diagram_share_images.image, diagram_share_images.content_hash \
             FROM diagram_share_images \
             JOIN diagrams ON diagrams.id = diagram_share_images.diagram_id \
             WHERE diagrams.share_id = ? AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(|(image, content_hash)| ShareImage {
            image,
            content_hash,
        }))
    }

    async fn list_shared_versions(
        &self,
        share_id: &ShareId,
    ) -> Result<Option<Vec<SharedVersionListEntry>>, AppError> {
        // One statement: no row when the share id opens nothing, and one row of `NULL`s for a
        // public diagram without versions.
        let rows = sqlx::query_as::<_, SharedVersionListRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.created_at \
             FROM diagrams \
             LEFT JOIN diagram_versions ON diagram_versions.diagram_id = diagrams.id \
             WHERE diagrams.share_id = ? AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_all(&self.readers)
        .await
        .map_err(AppError::internal)?;
        if rows.is_empty() {
            return Ok(None);
        }
        shared_version_list_entries(rows).map(Some)
    }

    async fn find_shared_version(
        &self,
        share_id: &ShareId,
        version_id: &str,
    ) -> Result<Option<SharedVersion>, AppError> {
        let row = sqlx::query_as::<_, SharedVersionRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.created_at, \
             diagram_versions.document \
             FROM diagram_versions \
             JOIN diagrams ON diagrams.id = diagram_versions.diagram_id \
             WHERE diagram_versions.id = ? AND diagrams.share_id = ? \
             AND diagrams.visibility = 'public'",
        )
        .bind(version_id)
        .bind(share_id.as_str())
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        row.map(shared_version).transpose()
    }
}

#[async_trait]
impl VersionRepository for SqliteDatabase {
    async fn tag(
        &self,
        owner_user_id: &str,
        new_version: NewVersion,
    ) -> Result<TagOutcome, AppError> {
        // One statement: the document copied is the one of the revision it checks (decision D4 of
        // the version-storage plan).
        let tagged = sqlx::query(
            "INSERT INTO diagram_versions \
             (id, diagram_id, author_user_id, name, note, revision, document, created_at) \
             SELECT ?, id, owner_user_id, ?, ?, revision, document, ? FROM diagrams \
             WHERE id = ? AND owner_user_id = ? AND revision = ?",
        )
        .bind(&new_version.id)
        .bind(&new_version.name)
        .bind(&new_version.note)
        .bind(stored_time(new_version.created_at)?)
        .bind(&new_version.diagram_id)
        .bind(owner_user_id)
        .bind(new_version.revision)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        if tagged.rows_affected() > 0 {
            return Ok(TagOutcome::Tagged);
        }
        // No row stored: the diagram is missing, or its stored revision is another one.
        let stored_revision = sqlx::query_scalar::<_, i64>(
            "SELECT revision FROM diagrams WHERE id = ? AND owner_user_id = ?",
        )
        .bind(&new_version.diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(match stored_revision {
            Some(stored_revision) => TagOutcome::RevisionConflict { stored_revision },
            None => TagOutcome::NotFound,
        })
    }

    async fn list(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<Vec<VersionListEntry>>, AppError> {
        let rows = sqlx::query_as::<_, VersionListRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.note, \
             diagram_versions.revision, diagram_versions.created_at, users.name \
             FROM diagram_versions \
             JOIN diagrams ON diagrams.id = diagram_versions.diagram_id \
             LEFT JOIN users ON users.id = diagram_versions.author_user_id \
             WHERE diagrams.id = ? AND diagrams.owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_all(&self.readers)
        .await
        .map_err(AppError::internal)?;
        if !rows.is_empty() {
            return version_list_entries(rows).map(Some);
        }
        // No row: the diagram has no versions, or the owner has no such diagram.
        let owned_diagram = sqlx::query_scalar::<_, String>(
            "SELECT id FROM diagrams WHERE id = ? AND owner_user_id = ?",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        Ok(owned_diagram.map(|_| Vec::new()))
    }

    async fn find(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError> {
        let row = sqlx::query_as::<_, StoredVersionRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.note, \
             diagram_versions.revision, diagram_versions.created_at, users.name, \
             diagram_versions.document \
             FROM diagram_versions \
             JOIN diagrams ON diagrams.id = diagram_versions.diagram_id \
             LEFT JOIN users ON users.id = diagram_versions.author_user_id \
             WHERE diagram_versions.id = ? AND diagrams.id = ? AND diagrams.owner_user_id = ?",
        )
        .bind(version_id)
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        row.map(stored_version).transpose()
    }

    async fn delete(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<bool, AppError> {
        let deleted = sqlx::query(
            "DELETE FROM diagram_versions WHERE id = ? AND diagram_id IN \
             (SELECT id FROM diagrams WHERE id = ? AND owner_user_id = ?)",
        )
        .bind(version_id)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        Ok(deleted.rows_affected() > 0)
    }
}

#[async_trait]
impl InstanceSettingsRepository for SqliteDatabase {
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError> {
        sqlx::query_as::<_, (String, String)>(
            "SELECT key, value FROM instance_settings ORDER BY key",
        )
        .fetch_all(&self.readers)
        .await
        .map_err(AppError::internal)
    }

    async fn save(
        &self,
        values: Vec<(String, String)>,
        updated_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        let updated_at = stored_time(updated_at)?;
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        for (key, value) in &values {
            sqlx::query(
                "INSERT INTO instance_settings (key, value, updated_at) VALUES (?, ?, ?) \
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value, \
                 updated_at = excluded.updated_at",
            )
            .bind(key)
            .bind(value)
            .bind(&updated_at)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }
}

#[async_trait]
impl SnapshotRepository for SqliteDatabase {
    async fn create(&self, new_snapshot: NewSnapshot) -> Result<(), AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshots (id, created_at, expires_at) VALUES (?, ?, ?)")
            .bind(new_snapshot.id.as_str())
            .bind(stored_time(new_snapshot.created_at)?)
            .bind(stored_time(new_snapshot.expires_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshot_documents (snapshot_id, document) VALUES (?, ?)")
            .bind(new_snapshot.id.as_str())
            .bind(new_snapshot.document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn open(
        &self,
        snapshot_id: &SnapshotId,
        enforced_at: Option<OffsetDateTime>,
        new_expires_at: OffsetDateTime,
    ) -> Result<OpenSnapshotOutcome, AppError> {
        let row = sqlx::query_as::<_, (String, String, Option<String>)>(
            "SELECT snapshots.created_at, snapshots.expires_at, snapshot_documents.document \
             FROM snapshots \
             LEFT JOIN snapshot_documents ON snapshot_documents.snapshot_id = snapshots.id \
             WHERE snapshots.id = ?",
        )
        .bind(snapshot_id.as_str())
        .fetch_optional(&self.readers)
        .await
        .map_err(AppError::internal)?;
        let Some((created_at, expires_at, document)) = row else {
            return Ok(OpenSnapshotOutcome::NotFound);
        };
        let expires_at = read_time(&expires_at)?;
        let is_past_its_date = enforced_at.is_some_and(|enforced_at| expires_at <= enforced_at);
        let Some(document) = document.filter(|_| !is_past_its_date) else {
            return Ok(OpenSnapshotOutcome::Expired);
        };
        sqlx::query("UPDATE snapshots SET expires_at = ? WHERE id = ?")
            .bind(stored_time(new_expires_at)?)
            .bind(snapshot_id.as_str())
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(OpenSnapshotOutcome::Opened(StoredSnapshot {
            document,
            created_at: read_time(&created_at)?,
        }))
    }

    async fn delete_expired_documents(&self, now: OffsetDateTime) -> Result<(), AppError> {
        // Expiry dates are whole seconds, so with `now` in whole seconds too they compare as text.
        let now = now.replace_nanosecond(0).map_err(AppError::internal)?;
        sqlx::query(
            "DELETE FROM snapshot_documents \
             WHERE snapshot_id IN (SELECT id FROM snapshots WHERE expires_at <= ?)",
        )
        .bind(stored_time(now)?)
        .execute(&self.writer)
        .await
        .map_err(AppError::internal)?;
        Ok(())
    }
}
