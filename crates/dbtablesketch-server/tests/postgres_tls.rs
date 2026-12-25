//! PostgreSQL over TLS (SV-07.2, SV-07.7): what each `sslmode` of the address does against a
//! database that lets only encrypted connections in, and what the server says when it refuses a
//! certificate. `scripts/ci/tls-only-postgres.ts` starts that database, with a certificate for
//! `localhost` made for the run. Without it the tests that need it end early, except in CI's
//! PostgreSQL run, where they fail.

mod common;

use std::ffi::OsString;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::Duration;

use common::{TEST_DATABASE_RECORD_VARIABLE, database_url_password, fresh_data_folder};
use dbtablesketch_server::config::{SETTING_DEFINITIONS, load_settings};
use dbtablesketch_server::infrastructure::db::{
    DatabaseError, DatabaseLocation, PostgresDatabase, open_postgres_database,
};

/// The address of the database that accepts only TLS connections, for the host `localhost`.
const TLS_DATABASE_URL_VARIABLE: &str = "DBTABLESKETCH_TEST_TLS_DATABASE_URL";

/// The folder with `trusted-authority.pem`, which signed that database's certificate, and
/// `other-authority.pem`, which did not.
const TLS_CERTIFICATES_VARIABLE: &str = "DBTABLESKETCH_TEST_TLS_CERTIFICATES";

/// The database that accepts only TLS connections.
struct TlsOnlyDatabase {
    url: String,
    certificates: PathBuf,
}

impl TlsOnlyDatabase {
    /// The database the variables name, or none when they are not set.
    fn from_environment() -> Option<Self> {
        let url = std::env::var(TLS_DATABASE_URL_VARIABLE).ok();
        let certificates = std::env::var_os(TLS_CERTIFICATES_VARIABLE);
        if let (Some(url), Some(certificates)) = (url, certificates) {
            return Some(Self {
                url,
                certificates: certificates.into(),
            });
        }
        assert!(
            std::env::var_os(TEST_DATABASE_RECORD_VARIABLE).is_none(),
            "CI's PostgreSQL run needs {TLS_DATABASE_URL_VARIABLE} and {TLS_CERTIFICATES_VARIABLE}"
        );
        eprintln!("skipped: {TLS_DATABASE_URL_VARIABLE} is not set");
        None
    }

    /// The address with `sslmode`, and `sslrootcert` when an authority is named.
    fn url_with(&self, ssl_mode: &str, authority: Option<&str>) -> String {
        let url = format!("{}?sslmode={ssl_mode}", self.url);
        match authority {
            Some(authority) => {
                let certificate = self.certificates.join(format!("{authority}.pem"));
                format!("{url}&sslrootcert={}", certificate.display())
            }
            None => url,
        }
    }
}

/// Opens the database as the server does at startup.
async fn open(
    database_url: &str,
    connect_wait: Duration,
) -> Result<PostgresDatabase, DatabaseError> {
    let environment = [(
        "DBTABLESKETCH_DATABASE_URL".to_owned(),
        database_url.to_owned(),
    )]
    .into();
    let settings =
        load_settings([OsString::from("dbtablesketch")], &environment).expect("the settings load");
    let DatabaseLocation::Postgres(postgres_url) = DatabaseLocation::from_settings(&settings)
    else {
        panic!("a postgres:// URL picks PostgreSQL");
    };
    open_postgres_database(&postgres_url, connect_wait).await
}

/// Opens the database and asks PostgreSQL whether the connection is encrypted.
async fn assert_connects_encrypted(database_url: &str) {
    let database = open(database_url, Duration::from_secs(30))
        .await
        .unwrap_or_else(|error| panic!("the database opens: {error}"));
    let is_encrypted: bool =
        sqlx::query_scalar("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()")
            .fetch_one(database.pool())
            .await
            .expect("PostgreSQL knows its connection");
    assert!(is_encrypted, "the connection is encrypted");
    database.close().await;
}

/// Why the server could not open the database.
async fn refusal(database_url: &str) -> String {
    match open(database_url, Duration::from_secs(2)).await {
        Ok(_) => panic!("the database does not open"),
        Err(error) => error.to_string(),
    }
}

// AC: SV-07.2
#[tokio::test]
async fn sv_07_2_sslmode_require_connects_to_a_database_that_accepts_only_tls() {
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    assert_connects_encrypted(&tls_database.url_with("require", None)).await;
}

// AC: SV-07.2
#[tokio::test]
async fn sv_07_2_without_an_sslmode_the_server_uses_tls_when_the_database_offers_it() {
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    assert_connects_encrypted(&tls_database.url).await;
    let reason = refusal(&tls_database.url_with("disable", None)).await;
    assert!(reason.contains("no encryption"), "reason: {reason}");
}

// AC: SV-07.2
#[tokio::test]
async fn sv_07_2_sslmode_verify_full_connects_with_the_authority_that_signed_the_certificate() {
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    assert_connects_encrypted(&tls_database.url_with("verify-full", Some("trusted-authority")))
        .await;
}

// AC: SV-07.7
#[test]
fn sv_07_7_a_certificate_of_another_authority_stops_the_binary_with_the_reason_never_the_password()
{
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    let mut command = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"));
    for setting in SETTING_DEFINITIONS {
        command.env_remove(setting.variable);
    }
    let output = command
        .arg("--data-dir")
        .arg(fresh_data_folder("postgres-tls-other-authority"))
        .env(
            "DBTABLESKETCH_DATABASE_URL",
            tls_database.url_with("verify-full", Some("other-authority")),
        )
        .env("DBTABLESKETCH_DATABASE_CONNECT_SECONDS", "2")
        .env("DBTABLESKETCH_LOG_LEVEL", "debug")
        .stdin(Stdio::null())
        .output()
        .expect("the binary runs");
    let all_output = format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    let password = database_url_password(&tls_database.url).expect("the address has a password");
    assert!(
        !all_output.contains(&password),
        "the password is nowhere in the output"
    );
    assert_eq!(output.status.code(), Some(1), "output: {all_output}");
    assert!(
        all_output.contains(
            "the database's certificate is not signed by an authority this server trusts"
        ),
        "output: {all_output}"
    );
}

// AC: SV-07.7
#[tokio::test]
async fn sv_07_7_verify_full_refuses_a_certificate_for_another_host_name_and_verify_ca_takes_it() {
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    let by_address = TlsOnlyDatabase {
        url: tls_database.url.replace("@localhost:", "@127.0.0.1:"),
        certificates: tls_database.certificates,
    };
    let reason = refusal(&by_address.url_with("verify-full", Some("trusted-authority"))).await;
    assert!(
        reason.contains("the database's certificate is for another host name"),
        "reason: {reason}"
    );
    assert_connects_encrypted(&by_address.url_with("verify-ca", Some("trusted-authority"))).await;
}

// AC: SV-07.7
#[tokio::test]
async fn sv_07_7_a_certificate_file_that_is_not_there_is_the_reason() {
    let Some(tls_database) = TlsOnlyDatabase::from_environment() else {
        return;
    };
    let reason = refusal(&tls_database.url_with("verify-full", Some("no-such-authority"))).await;
    assert!(
        reason.contains("a certificate or key file the address names was not found"),
        "reason: {reason}"
    );
}

// AC: SV-07.7
#[tokio::test]
async fn sv_07_7_sslmode_require_names_a_database_that_offers_no_tls() {
    // A stand-in for PostgreSQL without TLS: it answers each request for TLS with `N`.
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let port = listener.local_addr().expect("its address").port();
    std::thread::spawn(move || {
        for connection in listener.incoming() {
            let mut connection = connection.expect("a connection");
            let mut tls_request = [0; 8];
            if connection.read_exact(&mut tls_request).is_ok() {
                let _ = connection.write_all(b"N");
            }
        }
    });
    let reason = refusal(&format!(
        "postgres://ada@127.0.0.1:{port}/dbtablesketch?sslmode=require"
    ))
    .await;
    assert!(
        reason.contains("server does not support TLS"),
        "reason: {reason}"
    );
}
