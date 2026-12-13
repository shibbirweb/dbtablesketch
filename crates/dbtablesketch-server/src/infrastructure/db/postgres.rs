//! The PostgreSQL app database: its connections, its migrations and the ports it implements, with
//! the SQLite adapter's behavior value for value (decision D3 of the server-postgres plan).

use std::str::FromStr;
use std::time::Duration;

use async_trait::async_trait;
use sqlx::PgPool;
use sqlx::migrate::Migrator;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use time::OffsetDateTime;

use super::{
    DatabaseError, PostgresUrl, migration_error, read_time, redacted_database_address, stored_time,
};
use crate::error::AppError;
use crate::features::accounts::repository::{NewUser, User, UserRepository, UserWithPasswordHash};
use crate::features::auth::repository::{NewSession, SessionRepository, SetupState, StoredSession};
use crate::features::health::HealthCheck;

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
/// own message (`password authentication failed for user "ada"`), the network error, or the kind
/// of failure.
fn connect_failure_reason(error: &sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(database_error) => database_error.message().to_owned(),
        sqlx::Error::Io(io_error) => io_error.to_string(),
        sqlx::Error::Tls(_) => "the TLS connection failed".to_owned(),
        sqlx::Error::PoolTimedOut => "no answer".to_owned(),
        _ => "the connection failed".to_owned(),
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
}
