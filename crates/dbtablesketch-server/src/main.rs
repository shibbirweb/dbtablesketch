//! The `dbtablesketch` binary (SV-01): loads the settings (exit 2 on a bad one, SV-01.6), opens the
//! app database (exit 1 when it cannot), listens on `host:port`, writes the startup line
//! (SV-01.10), warns while anyone can set the server up (SV-03.6) and serves the app and the API until SIGTERM or Ctrl+C, then finishes the requests
//! in flight and exits 0 (SV-01.9).

use std::collections::HashMap;
use std::net::SocketAddr;
use std::process::ExitCode;

use dbtablesketch_server::assets::INDEX_FILE;
use dbtablesketch_server::config::{
    SETTINGS_ERROR_EXIT_CODE, Settings, SettingsError, load_settings,
};
use dbtablesketch_server::features::auth::setup_service::SetupToken;
use dbtablesketch_server::infrastructure::db::open_sqlite_database;
use dbtablesketch_server::logging::log_subscriber;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{SHUTDOWN_GRACE_PERIOD, ServeOutcome, build_router, serve};
use tokio::net::TcpListener;

/// The message of the startup line, which tests look for.
const STARTUP_MESSAGE: &str = "listening";

/// The startup warning while no user exists and no setup token is set (SV-03.6).
const NO_SETUP_TOKEN_WARNING: &str =
    "No setup token is set: anyone who can reach this server can set it up.";

#[tokio::main]
async fn main() -> ExitCode {
    // Variables whose name or value is not Unicode cannot be settings, so they are left out.
    let environment: HashMap<String, String> = std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)))
        .collect();
    let settings = match load_settings(std::env::args_os(), &environment) {
        Ok(settings) => settings,
        // clap prints its own errors, `--help` and `--version`, and exits (2 on a usage error).
        Err(SettingsError::Usage(error)) => error.exit(),
        Err(error) => {
            eprintln!("dbtablesketch: {error}");
            return ExitCode::from(SETTINGS_ERROR_EXIT_CODE);
        }
    };
    let subscriber = log_subscriber(settings.log_format, settings.log_level, std::io::stdout);
    if let Err(error) = tracing::subscriber::set_global_default(subscriber) {
        eprintln!("dbtablesketch: the logs cannot be set up: {error}");
        return ExitCode::FAILURE;
    }
    match run(&settings).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("dbtablesketch: {message}");
            ExitCode::FAILURE
        }
    }
}

/// Opens the database, listens and serves until the shutdown signal. An error is the message the
/// binary prints before it exits with code 1.
async fn run(settings: &Settings) -> Result<(), String> {
    let database = open_sqlite_database(settings)
        .await
        .map_err(|error| error.to_string())?;
    let setup_token = settings
        .setup_token
        .as_ref()
        .map(|setup_token| SetupToken::new(setup_token.value()));
    let state = AppState::with_embedded_app(database.clone())
        .with_public_url(settings.public_url.clone())
        .with_setup_token(setup_token)
        .with_trust_proxy(settings.trust_proxy);
    let requested_address = SocketAddr::new(settings.host, settings.port);
    let listener = TcpListener::bind(requested_address)
        .await
        .map_err(|error| format!("cannot listen on {requested_address}: {error}"))?;
    let address = listener
        .local_addr()
        .map_err(|error| format!("cannot read the listen address: {error}"))?;
    let data_dir = std::path::absolute(&settings.data_dir).unwrap_or(settings.data_dir.clone());
    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        address = %address,
        data_dir = %data_dir.display(),
        "{STARTUP_MESSAGE}"
    );
    let is_open_to_anyone =
        state.setup_token.is_none() && matches!(state.setup.has_any_user().await, Ok(false));
    if is_open_to_anyone {
        tracing::warn!("{NO_SETUP_TOKEN_WARNING}");
    }
    if state.assets.file(INDEX_FILE).is_none() {
        tracing::warn!("this server was built without the app: page paths answer 503");
    }
    let outcome = serve(listener, build_router(state), shutdown_signal())
        .await
        .map_err(|error| format!("the server stopped: {error}"))?;
    match outcome {
        ServeOutcome::Finished => tracing::info!("every request answered"),
        ServeOutcome::GracePeriodOver => tracing::warn!(
            grace_period_seconds = SHUTDOWN_GRACE_PERIOD.as_secs(),
            "requests still running after the grace period were dropped"
        ),
    }
    database.close().await;
    tracing::info!("stopped");
    Ok(())
}

/// Completes on Ctrl+C (SIGINT) or, on Unix, SIGTERM, and logs which one arrived.
async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(error) = tokio::signal::ctrl_c().await {
            tracing::error!(%error, "cannot listen for Ctrl+C");
            std::future::pending::<()>().await;
        }
    };
    #[cfg(unix)]
    let terminate = async {
        use tokio::signal::unix::{SignalKind, signal};
        match signal(SignalKind::terminate()) {
            Ok(mut terminate_signal) => {
                terminate_signal.recv().await;
            }
            Err(error) => {
                tracing::error!(%error, "cannot listen for SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    let signal_name = tokio::select! {
        () = ctrl_c => "Ctrl+C",
        () = terminate => "SIGTERM",
    };
    tracing::info!(
        signal = signal_name,
        "shutting down: no new connections, finishing the requests in flight"
    );
}
