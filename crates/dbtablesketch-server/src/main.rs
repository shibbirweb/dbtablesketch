//! The `dbtablesketch` binary: loads the settings and stops with exit code 2 on a bad one
//! (SV-01.6). Listening comes with the router and the shutdown.

use std::collections::HashMap;
use std::process::ExitCode;

use dbtablesketch_server::config::{SETTINGS_ERROR_EXIT_CODE, SettingsError, load_settings};

fn main() -> ExitCode {
    // Variables whose name or value is not Unicode cannot be settings, so they are left out.
    let environment: HashMap<String, String> = std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)))
        .collect();
    match load_settings(std::env::args_os(), &environment) {
        Ok(_settings) => ExitCode::SUCCESS,
        // clap prints its own errors, `--help` and `--version`, and exits (2 on a usage error).
        Err(SettingsError::Usage(error)) => error.exit(),
        Err(error) => {
            eprintln!("dbtablesketch: {error}");
            ExitCode::from(SETTINGS_ERROR_EXIT_CODE)
        }
    }
}
