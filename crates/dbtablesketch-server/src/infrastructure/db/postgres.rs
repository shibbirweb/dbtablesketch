//! The PostgreSQL app database: its connections, its migrations and the ports it implements, with
//! the SQLite adapter's behavior value for value (decision D3 of the server-postgres plan).

use std::str::FromStr;
use std::time::Duration;

use async_trait::async_trait;
use rustls::CertificateError;
use sqlx::PgPool;
use sqlx::migrate::Migrator;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use time::OffsetDateTime;

use super::{
    DatabaseError, DiagramListRow, PostgresUrl, SharedVersionListRow, SharedVersionRow,
    StoredVersionRow, VersionListRow, diagram_access, is_unique_violation, migration_error,
    read_time, redacted_database_address, shared_version, shared_version_list_entries,
    sort_newest_first, stored_time, stored_version, version_list_entries,
};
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

/// The PostgreSQL migrations from `migrations/postgres/`, built into the binary: the same versions
/// and names as the SQLite ones (SV-07.4). sqlx runs each one in a transaction of its own
/// (SV-07.3).
pub static POSTGRES_MIGRATOR: Migrator = sqlx::migrate!("./migrations/postgres");

/// How long startup waits between two tries to reach PostgreSQL (SV-07.7).
const CONNECT_RETRY_INTERVAL: Duration = Duration::from_secs(1);

/// How many connections requests share.
const POSTGRES_CONNECTIONS: u32 = 10;

/// The open PostgreSQL app database: one pool, since PostgreSQL takes many writers at once.
#[derive(Clone)]
pub struct PostgresDatabase {
    pool: PgPool,
}

impl PostgresDatabase {
    /// The connections the repositories use.
    pub fn pool(&self) -> &PgPool {
        &self.pool
    }

    /// Closes every connection.
    pub async fn close(&self) {
        self.pool.close().await;
    }
}

/// Connects to the PostgreSQL database at `postgres_url`, trying again every second until
/// `connect_wait` has passed (SV-07.7), since a database started next to the server can take a
/// while to answer, then applies every migration from `migrations/postgres/`. Runs before the
/// server listens; a database migrated by a newer version is an error. No error names the
/// password: an invalid URL is not shown at all, an unreachable database names only its host and
/// port, and a failed migration names the address with its password hidden.
pub async fn open_postgres_database(
    postgres_url: &PostgresUrl,
    connect_wait: Duration,
) -> Result<PostgresDatabase, DatabaseError> {
    let connect_options = PgConnectOptions::from_str(postgres_url.value())
        .map_err(|_| DatabaseError::InvalidPostgresUrl)?;
    let host = format!(
        "{}:{}",
        connect_options.get_host(),
        connect_options.get_port()
    );
    let pool_options = PgPoolOptions::new()
        .max_connections(POSTGRES_CONNECTIONS)
        .acquire_timeout(connect_wait);

    let mut last_failure = String::from("no answer");
    let tries = async {
        loop {
            match pool_options
                .clone()
                .connect_with(connect_options.clone())
                .await
            {
                Ok(pool) => return pool,
                Err(error) => {
                    last_failure = connect_failure_reason(&error);
                    tracing::debug!(%host, reason = %last_failure, "PostgreSQL did not answer yet");
                    tokio::time::sleep(CONNECT_RETRY_INTERVAL).await;
                }
            }
        }
    };
    let pool = match tokio::time::timeout(connect_wait, tries).await {
        Ok(pool) => pool,
        Err(_) => {
            return Err(DatabaseError::Unreachable {
                host,
                wait_seconds: connect_wait.as_secs(),
                reason: last_failure,
            });
        }
    };

    if let Err(source) = POSTGRES_MIGRATOR.run(&pool).await {
        pool.close().await;
        return Err(migration_error(
            source,
            &POSTGRES_MIGRATOR,
            redacted_database_address(postgres_url.value()),
        ));
    }
    Ok(PostgresDatabase { pool })
}

/// Why one try to connect failed, in words that never hold the URL or the password: the server's
/// own message (`password authentication failed for user "ada"`), what is wrong with its
/// certificate, the network error, or the kind of failure.
fn connect_failure_reason(error: &sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(database_error) => database_error.message().to_owned(),
        sqlx::Error::Io(io_error) => io_failure_reason(io_error),
        sqlx::Error::Tls(tls_error) => format!("the TLS connection failed: {tls_error}"),
        sqlx::Error::PoolTimedOut => "no answer".to_owned(),
        _ => "the connection failed".to_owned(),
    }
}

/// Why reading or writing failed while connecting. A TLS handshake reports a certificate it
/// refuses this way too, as a rustls error inside the I/O error.
fn io_failure_reason(io_error: &std::io::Error) -> String {
    if io_error.kind() == std::io::ErrorKind::NotFound {
        return "a certificate or key file the address names was not found, or its socket"
            .to_owned();
    }
    let tls_error = io_error
        .get_ref()
        .and_then(|source| source.downcast_ref::<rustls::Error>());
    match tls_error {
        Some(rustls::Error::InvalidCertificate(CertificateError::UnknownIssuer)) => {
            "the database's certificate is not signed by an authority this server trusts; \
             `sslrootcert` in the address names the certificate of another one"
                .to_owned()
        }
        Some(rustls::Error::InvalidCertificate(
            CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. },
        )) => "the database's certificate is for another host name".to_owned(),
        _ => io_error.to_string(),
    }
}

#[async_trait]
impl HealthCheck for PostgresDatabase {
    async fn database_answers(&self) -> bool {
        sqlx::query("SELECT 1").execute(&self.pool).await.is_ok()
    }
}

#[async_trait]
impl SetupState for PostgresDatabase {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        sqlx::query_scalar::<_, bool>("SELECT EXISTS (SELECT 1 FROM users)")
            .fetch_one(&self.pool)
            .await
            .map_err(AppError::internal)
    }
}

#[async_trait]
impl UserRepository for PostgresDatabase {
    async fn create_first_user(&self, new_user: NewUser) -> Result<Option<User>, AppError> {
        let created_at = stored_time(new_user.created_at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Two setups at the same time could both see no user under PostgreSQL's default isolation
        // and both insert one. This lock mode conflicts with itself, so the second setup waits
        // until the first commits, and its insert then sees the first user (SV-03.5).
        sqlx::query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE")
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let inserted = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT $1, $2, $3, $4, $5, $6, $7 WHERE NOT EXISTS (SELECT 1 FROM users)",
        )
        .bind(&new_user.id)
        .bind(&new_user.name)
        .bind(&new_user.email)
        .bind(&new_user.password_hash)
        .bind(&new_user.role)
        .bind(&created_at)
        .bind(&created_at)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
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
        // `ON CONFLICT DO NOTHING` with no target covers the unique index on `lower(email)`, so an
        // email that differs only in case is skipped in the same statement as the insert (AC-01.3).
        let inserted = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING",
        )
        .bind(&new_user.id)
        .bind(&new_user.name)
        .bind(&new_user.email)
        .bind(&new_user.password_hash)
        .bind(&new_user.role)
        .bind(&created_at)
        .bind(&created_at)
        .execute(&self.pool)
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
        // The unique index `users_email_lower` is on `lower(email)`.
        let row = sqlx::query_as::<_, (String, String, String, String, String)>(
            "SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)",
        )
        .bind(email.trim())
        .fetch_optional(&self.pool)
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
            "SELECT id, name, email, role, password_hash FROM users WHERE id = $1",
        )
        .bind(user_id)
        .fetch_optional(&self.pool)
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
            "UPDATE users SET name = $1, email = $2, updated_at = $3 WHERE id = $4 \
             RETURNING id, name, email, role",
        )
        .bind(name)
        .bind(email)
        .bind(stored_time(updated_at)?)
        .bind(user_id)
        .fetch_optional(&self.pool)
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
            sqlx::query("UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3")
                .bind(password_hash)
                .bind(stored_time(updated_at)?)
                .bind(user_id)
                .execute(&self.pool)
                .await
                .map_err(AppError::internal)?;
        Ok(updated.rows_affected() > 0)
    }

    async fn delete_account(&self, user_id: &str) -> Result<bool, AppError> {
        // Explicit statements in one transaction (D1): the diagrams go by their own statement
        // before the user, so a failure after them rolls everything back (AC-02.3). Their
        // favorites, thumbnails, share images and versions, and the user's favorites on other
        // diagrams, go by `ON DELETE CASCADE`. A dropped transaction rolls back.
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query("DELETE FROM sessions WHERE user_id = $1")
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query("DELETE FROM diagrams WHERE owner_user_id = $1")
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let deleted = sqlx::query("DELETE FROM users WHERE id = $1")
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
impl SessionRepository for PostgresDatabase {
    async fn create_session(&self, new_session: NewSession) -> Result<(), AppError> {
        let created_at = stored_time(new_session.created_at)?;
        let expires_at = stored_time(new_session.expires_at)?;
        sqlx::query(
            "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) \
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&new_session.token_hash)
        .bind(&new_session.user_id)
        .bind(&created_at)
        .bind(&created_at)
        .bind(&expires_at)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(())
    }

    async fn find_session(&self, token_hash: &str) -> Result<Option<StoredSession>, AppError> {
        let row = sqlx::query_as::<_, (String, String, String, String, String, String)>(
            "SELECT users.id, users.name, users.email, users.role, \
             sessions.last_used_at, sessions.expires_at \
             FROM sessions JOIN users ON users.id = sessions.user_id \
             WHERE sessions.token_hash = $1",
        )
        .bind(token_hash)
        .fetch_optional(&self.pool)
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
        sqlx::query("UPDATE sessions SET last_used_at = $1, expires_at = $2 WHERE token_hash = $3")
            .bind(stored_time(last_used_at)?)
            .bind(stored_time(expires_at)?)
            .bind(token_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_session(&self, token_hash: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(token_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_user_sessions(&self, user_id: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE user_id = $1")
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_other_user_sessions(
        &self,
        user_id: &str,
        kept_token_hash: &str,
    ) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2")
            .bind(user_id)
            .bind(kept_token_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }
}

#[async_trait]
impl DiagramRepository for PostgresDatabase {
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError> {
        let created_at = stored_time(new_diagram.created_at)?;
        let list_fields = &new_diagram.list_fields;
        // An id any user's diagram has already changes no row (decision D2).
        let inserted = sqlx::query(
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING",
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
        .execute(&self.pool)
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
             WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
            "UPDATE diagrams SET document = $1, name = $2, description = $3, dialect = $4, \
             table_count = $5, revision = revision + 1, updated_at = $6 \
             WHERE id = $7 AND owner_user_id = $8 AND revision = $9 RETURNING revision, \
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
        .fetch_optional(&self.pool)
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
            "SELECT revision FROM diagrams WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(match stored_revision {
            Some(stored_revision) => SaveOutcome::RevisionConflict { stored_revision },
            None => SaveOutcome::NotFound,
        })
    }

    async fn delete(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError> {
        let deleted = sqlx::query("DELETE FROM diagrams WHERE id = $1 AND owner_user_id = $2")
            .bind(diagram_id)
            .bind(owner_user_id)
            .execute(&self.pool)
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
                     AND diagram_favorites.user_id = $1), \
             visibility, share_id FROM diagrams WHERE owner_user_id = $1 ORDER BY updated_at DESC",
        )
        .bind(owner_user_id)
        .fetch_all(&self.pool)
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
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let is_owned = sqlx::query_scalar::<_, i32>(
            "SELECT 1 FROM diagrams WHERE id = $1 AND owner_user_id = $2",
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
                 VALUES ($1, $2, $3) ON CONFLICT (diagram_id, user_id) DO NOTHING",
            )
            .bind(diagram_id)
            .bind(owner_user_id)
            .bind(stored_time(now)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        } else {
            sqlx::query("DELETE FROM diagram_favorites WHERE diagram_id = $1 AND user_id = $2")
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
             SELECT id, $1, $2, $3 FROM diagrams WHERE id = $4 AND owner_user_id = $5 \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, updated_at = excluded.updated_at \
             WHERE diagram_thumbnails.revision <= excluded.revision",
        )
        .bind(revision)
        .bind(image)
        .bind(stored_time(updated_at)?)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() > 0 {
            return Ok(ThumbnailOutcome::Saved);
        }
        // No row changed: the diagram is missing, or a newer thumbnail is stored.
        let stored_revision = sqlx::query_scalar::<_, i64>(
            "SELECT diagram_thumbnails.revision FROM diagram_thumbnails \
             JOIN diagrams ON diagrams.id = diagram_thumbnails.diagram_id \
             WHERE diagrams.id = $1 AND diagrams.owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
             WHERE diagrams.id = $1 AND diagrams.owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)
    }
}

#[async_trait]
impl SharingRepository for PostgresDatabase {
    async fn make_public(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        new_share_id: &ShareId,
    ) -> Result<Option<ShareId>, AppError> {
        // One statement: of two requests at once, the second finds and keeps the first one's share
        // id (SH-01.1).
        let share_id = sqlx::query_scalar::<_, String>(
            "UPDATE diagrams SET visibility = 'public', share_id = COALESCE(share_id, $1) \
             WHERE id = $2 AND owner_user_id = $3 RETURNING share_id",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(share_id.map(ShareId::from_stored))
    }

    async fn make_private(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError> {
        // The share image goes with the share id, in one transaction (SH-04.3). The diagram's row
        // changes first, which waits for an upload that is storing an image, so it goes too.
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let changed = sqlx::query(
            "UPDATE diagrams SET visibility = 'private', share_id = NULL \
             WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if changed.rows_affected() == 0 {
            return Ok(false);
        }
        sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = $1")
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
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let replaced = sqlx::query(
            "UPDATE diagrams SET share_id = $1 \
             WHERE id = $2 AND owner_user_id = $3 AND visibility = 'public'",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if replaced.rows_affected() > 0 {
            sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = $1")
                .bind(diagram_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            transaction.commit().await.map_err(AppError::internal)?;
            return Ok(NewShareIdOutcome::Replaced);
        }
        drop(transaction);
        // No row changed: the diagram is missing or private.
        let is_owned = sqlx::query_scalar::<_, i32>(
            "SELECT 1 FROM diagrams WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
             WHERE share_id = $1 AND visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_optional(&self.pool)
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
        // its own revision or a newer one (SH-04.2). The row lock makes a request that changes the
        // share id wait and then delete this image, or makes this one find a private diagram.
        let stored = sqlx::query(
            "INSERT INTO diagram_share_images (diagram_id, revision, image, content_hash) \
             SELECT id, $1, $2, $3 FROM diagrams \
             WHERE id = $4 AND owner_user_id = $5 AND visibility = 'public' FOR SHARE \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, content_hash = excluded.content_hash \
             WHERE diagram_share_images.revision <= excluded.revision",
        )
        .bind(revision)
        .bind(share_image.image)
        .bind(share_image.content_hash)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() > 0 {
            return Ok(ShareImageOutcome::Saved);
        }
        // No row changed: the diagram is missing or private, or a newer image is stored.
        let stored_revision = sqlx::query_scalar::<_, Option<i64>>(
            "SELECT diagram_share_images.revision FROM diagrams \
             LEFT JOIN diagram_share_images ON diagram_share_images.diagram_id = diagrams.id \
             WHERE diagrams.id = $1 AND diagrams.owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
             WHERE diagrams.share_id = $1 AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_optional(&self.pool)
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
             WHERE diagrams.share_id = $1 AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_all(&self.pool)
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
             WHERE diagram_versions.id = $1 AND diagrams.share_id = $2 \
             AND diagrams.visibility = 'public'",
        )
        .bind(version_id)
        .bind(share_id.as_str())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        row.map(shared_version).transpose()
    }
}

#[async_trait]
impl VersionRepository for PostgresDatabase {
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
             SELECT $1, id, owner_user_id, $2, $3, revision, document, $4 FROM diagrams \
             WHERE id = $5 AND owner_user_id = $6 AND revision = $7",
        )
        .bind(&new_version.id)
        .bind(&new_version.name)
        .bind(&new_version.note)
        .bind(stored_time(new_version.created_at)?)
        .bind(&new_version.diagram_id)
        .bind(owner_user_id)
        .bind(new_version.revision)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        if tagged.rows_affected() > 0 {
            return Ok(TagOutcome::Tagged);
        }
        // No row stored: the diagram is missing, or its stored revision is another one.
        let stored_revision = sqlx::query_scalar::<_, i64>(
            "SELECT revision FROM diagrams WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(&new_version.diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
             WHERE diagrams.id = $1 AND diagrams.owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(AppError::internal)?;
        if !rows.is_empty() {
            return version_list_entries(rows).map(Some);
        }
        // No row: the diagram has no versions, or the owner has no such diagram.
        let owned_diagram = sqlx::query_scalar::<_, String>(
            "SELECT id FROM diagrams WHERE id = $1 AND owner_user_id = $2",
        )
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
             WHERE diagram_versions.id = $1 AND diagrams.id = $2 AND diagrams.owner_user_id = $3",
        )
        .bind(version_id)
        .bind(diagram_id)
        .bind(owner_user_id)
        .fetch_optional(&self.pool)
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
            "DELETE FROM diagram_versions WHERE id = $1 AND diagram_id IN \
             (SELECT id FROM diagrams WHERE id = $2 AND owner_user_id = $3)",
        )
        .bind(version_id)
        .bind(diagram_id)
        .bind(owner_user_id)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(deleted.rows_affected() > 0)
    }
}

#[async_trait]
impl InstanceSettingsRepository for PostgresDatabase {
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError> {
        sqlx::query_as::<_, (String, String)>(
            "SELECT key, value FROM instance_settings ORDER BY key",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(AppError::internal)
    }

    async fn save(
        &self,
        values: Vec<(String, String)>,
        updated_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        let updated_at = stored_time(updated_at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        for (key, value) in &values {
            sqlx::query(
                "INSERT INTO instance_settings (key, value, updated_at) VALUES ($1, $2, $3) \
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
impl SnapshotRepository for PostgresDatabase {
    async fn create(&self, new_snapshot: NewSnapshot) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshots (id, created_at, expires_at) VALUES ($1, $2, $3)")
            .bind(new_snapshot.id.as_str())
            .bind(stored_time(new_snapshot.created_at)?)
            .bind(stored_time(new_snapshot.expires_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshot_documents (snapshot_id, document) VALUES ($1, $2)")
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
             WHERE snapshots.id = $1",
        )
        .bind(snapshot_id.as_str())
        .fetch_optional(&self.pool)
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
        sqlx::query("UPDATE snapshots SET expires_at = $1 WHERE id = $2")
            .bind(stored_time(new_expires_at)?)
            .bind(snapshot_id.as_str())
            .execute(&self.pool)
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
             WHERE snapshot_id IN (SELECT id FROM snapshots WHERE expires_at <= $1)",
        )
        .bind(stored_time(now)?)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(())
    }
}
