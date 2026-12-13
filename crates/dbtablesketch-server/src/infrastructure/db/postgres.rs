//! The PostgreSQL app database: its connections and, from SV-07's later parts, its migrations and
//! the ports it implements.

use std::str::FromStr;
use std::time::Duration;

use sqlx::PgPool;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};

use super::{DatabaseError, PostgresUrl};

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
/// while to answer. Runs before the server listens. No error names the password: an invalid URL
/// is not shown at all, and an unreachable database names only its host and port.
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
    match tokio::time::timeout(connect_wait, tries).await {
        Ok(pool) => Ok(PostgresDatabase { pool }),
        Err(_) => Err(DatabaseError::Unreachable {
            host,
            wait_seconds: connect_wait.as_secs(),
            reason: last_failure,
        }),
    }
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
