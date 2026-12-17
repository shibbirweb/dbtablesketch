//! The server's startup settings (SV-01.5 to SV-01.7).
//!
//! Each setting comes from the command line, then a `DBTABLESKETCH_...` environment variable, then
//! the TOML settings file (`--config` or `DBTABLESKETCH_CONFIG`), then its default, in that order.
//! clap reads only the flags; the environment arrives as a map, so tests never touch the process
//! environment. `SETTING_DEFINITIONS` holds each setting's file key, variable and default once:
//! the help text, the merge and the `config.example.toml` test all read it.

use std::collections::HashMap;
use std::ffi::OsString;
use std::fmt;
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::time::Duration;

use clap::{CommandFactory, FromArgMatches, Parser, Subcommand};
use serde::Deserialize;

use crate::infrastructure::db::{
    POSTGRES_URL_PREFIXES, SQLITE_URL_PREFIX, redacted_database_address,
};

/// The exit code for every settings error, the same as clap's usage errors.
pub const SETTINGS_ERROR_EXIT_CODE: u8 = 2;

/// One setting: its key in the settings file, its environment variable and its default.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SettingDefinition {
    /// The key in the settings file; the flag is the same with `-` for `_` (`data_dir`, `--data-dir`).
    pub key: &'static str,
    /// The environment variable (`DBTABLESKETCH_` and the key in capitals).
    pub variable: &'static str,
    /// The default, as a value or as words when it is not a value.
    pub default: SettingDefault,
}

/// A setting's default.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SettingDefault {
    /// A value read like any other (`8080`).
    Value(&'static str),
    /// No value: what happens when the setting is not set, in words.
    Described(&'static str),
}

impl SettingDefault {
    /// The default as `--help` and `config.example.toml` show it.
    pub fn text(self) -> &'static str {
        match self {
            Self::Value(value) | Self::Described(value) => value,
        }
    }
}

impl SettingDefinition {
    /// The command line flag (`--data-dir`).
    pub fn flag(&self) -> String {
        format!("--{}", self.key.replace('_', "-"))
    }
}

/// The settings file's path. Not a key inside the file.
pub const CONFIG_SETTING: SettingDefinition = SettingDefinition {
    key: "config",
    variable: "DBTABLESKETCH_CONFIG",
    default: SettingDefault::Described("no settings file"),
};

/// The address to listen on.
pub const HOST_SETTING: SettingDefinition = SettingDefinition {
    key: "host",
    variable: "DBTABLESKETCH_HOST",
    default: SettingDefault::Value("127.0.0.1"),
};

/// The port to listen on.
pub const PORT_SETTING: SettingDefinition = SettingDefinition {
    key: "port",
    variable: "DBTABLESKETCH_PORT",
    default: SettingDefault::Value("8080"),
};

/// The address people open the server at. Only an `https://` one gives the session cookie
/// `Secure` (SV-04.4).
pub const PUBLIC_URL_SETTING: SettingDefinition = SettingDefinition {
    key: "public_url",
    variable: "DBTABLESKETCH_PUBLIC_URL",
    default: SettingDefault::Described("not set, so the session cookie has no Secure"),
};

/// Where a modified build's source code is (SV-09.3): every source link in server mode points
/// there instead of at this build's own source.
pub const SOURCE_URL_SETTING: SettingDefinition = SettingDefinition {
    key: "source_url",
    variable: "DBTABLESKETCH_SOURCE_URL",
    default: SettingDefault::Described(
        "not set, so the source link points at this build's own source",
    ),
};

/// The secret first-run setup asks for (SV-03.6). Without it anyone who can reach the server
/// before setup can create its admin, which the server warns about at startup.
pub const SETUP_TOKEN_SETTING: SettingDefinition = SettingDefinition {
    key: "setup_token",
    variable: "DBTABLESKETCH_SETUP_TOKEN",
    default: SettingDefault::Described("not set, so setup needs no token"),
};

/// Whether the client address comes from the first `X-Forwarded-For` address (SV-04.12). Only
/// for a server behind a reverse proxy that sets the header; otherwise a client could send any
/// address and dodge the sign-in rate limit.
pub const TRUST_PROXY_SETTING: SettingDefinition = SettingDefinition {
    key: "trust_proxy",
    variable: "DBTABLESKETCH_TRUST_PROXY",
    default: SettingDefault::Value("false"),
};

/// The data folder (D2: `data` in the working directory; the Docker image sets `/data`).
pub const DATA_DIR_SETTING: SettingDefinition = SettingDefinition {
    key: "data_dir",
    variable: "DBTABLESKETCH_DATA_DIR",
    default: SettingDefault::Value("data"),
};

/// The app database's URL (SV-07.2): `sqlite://<path>`, or `postgres://` or `postgresql://` for
/// PostgreSQL.
pub const DATABASE_URL_SETTING: SettingDefinition = SettingDefinition {
    key: "database_url",
    variable: "DBTABLESKETCH_DATABASE_URL",
    default: SettingDefault::Described("dbtablesketch.sqlite3 in the data folder"),
};

/// How long startup waits for PostgreSQL to answer, in seconds (SV-07.7).
pub const DATABASE_CONNECT_SECONDS_SETTING: SettingDefinition = SettingDefinition {
    key: "database_connect_seconds",
    variable: "DBTABLESKETCH_DATABASE_CONNECT_SECONDS",
    default: SettingDefault::Value("30"),
};

/// The largest diagram document the server takes, in bytes (SV-05.8): a safety bound well above
/// the largest supported diagram, not a feature limit.
pub const MAX_DIAGRAM_BYTES_SETTING: SettingDefinition = SettingDefinition {
    key: "max_diagram_bytes",
    variable: "DBTABLESKETCH_MAX_DIAGRAM_BYTES",
    default: SettingDefault::Value("67108864"),
};

/// How log lines are written.
pub const LOG_FORMAT_SETTING: SettingDefinition = SettingDefinition {
    key: "log_format",
    variable: "DBTABLESKETCH_LOG_FORMAT",
    default: SettingDefault::Value("text"),
};

/// The lowest level that is logged.
pub const LOG_LEVEL_SETTING: SettingDefinition = SettingDefinition {
    key: "log_level",
    variable: "DBTABLESKETCH_LOG_LEVEL",
    default: SettingDefault::Value("info"),
};

/// Every setting the file can hold, in the order `--help` lists them.
pub const SETTING_DEFINITIONS: [SettingDefinition; 12] = [
    HOST_SETTING,
    PORT_SETTING,
    PUBLIC_URL_SETTING,
    SOURCE_URL_SETTING,
    SETUP_TOKEN_SETTING,
    TRUST_PROXY_SETTING,
    DATA_DIR_SETTING,
    DATABASE_URL_SETTING,
    DATABASE_CONNECT_SECONDS_SETTING,
    MAX_DIAGRAM_BYTES_SETTING,
    LOG_FORMAT_SETTING,
    LOG_LEVEL_SETTING,
];

/// The settings the server starts with, after the merge and the checks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Settings {
    /// The address to listen on.
    pub host: IpAddr,
    /// The port to listen on, 1 to 65535.
    pub port: u16,
    /// The address people open the server at (`http://` or `https://`, no trailing `/`), when set.
    pub public_url: Option<String>,
    /// Where a modified build's source code is (`http://` or `https://`, no trailing `/`), when
    /// set (SV-09.3).
    pub source_url: Option<String>,
    /// The secret first-run setup asks for, when set (SV-03.6).
    pub setup_token: Option<SecretSetting>,
    /// Whether the client address comes from `X-Forwarded-For` (SV-04.12).
    pub trust_proxy: bool,
    /// The data folder: the SQLite database and everything else the server keeps.
    pub data_dir: PathBuf,
    /// The app database's URL (`sqlite://...`, `postgres://...` or `postgresql://...`); `None`
    /// means `dbtablesketch.sqlite3` in the data folder. A secret, since it can hold a password.
    pub database_url: Option<SecretSetting>,
    /// How many seconds startup waits for PostgreSQL to answer, 1 or more (SV-07.7).
    pub database_connect_seconds: u64,
    /// The largest diagram document the server takes, in bytes, 1 or more (SV-05.8).
    pub max_diagram_bytes: usize,
    /// How log lines are written.
    pub log_format: LogFormat,
    /// The lowest level that is logged.
    pub log_level: LogLevel,
}

impl Settings {
    /// How long startup waits for PostgreSQL to answer (`DBTABLESKETCH_DATABASE_CONNECT_SECONDS`).
    pub fn database_connect_wait(&self) -> Duration {
        Duration::from_secs(self.database_connect_seconds)
    }
}

/// A setting whose value is a secret: `Debug` shows `[hidden]`, so the value never reaches a log
/// line or a test's printed output through the settings.
#[derive(Clone, PartialEq, Eq)]
pub struct SecretSetting(String);

impl SecretSetting {
    /// The secret as it was set.
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// The value, for the one place that uses it.
    pub fn value(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for SecretSetting {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("SecretSetting([hidden])")
    }
}

/// How log lines are written.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogFormat {
    /// One line of text per event.
    Text,
    /// One JSON object per line.
    Json,
}

/// The lowest level that is logged, with `tracing`'s level names.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogLevel {
    /// Everything.
    Trace,
    /// Debug and above.
    Debug,
    /// Info and above.
    Info,
    /// Warnings and errors.
    Warn,
    /// Errors only.
    Error,
}

/// Why the settings could not be loaded. Every kind stops the binary before it listens.
#[derive(Debug)]
pub enum SettingsError {
    /// clap's own errors, and `--help` and `--version`, which clap prints and exits on.
    Usage(clap::Error),
    /// The settings file cannot be read or is not valid TOML with known keys.
    File {
        /// The file's path as it was given.
        path: PathBuf,
        /// What is wrong.
        reason: String,
    },
    /// A setting's value is not valid.
    Invalid {
        /// The setting as it was set: `--port`, `DBTABLESKETCH_PORT` or `port in <file>`.
        setting: String,
        /// The value as it was set.
        value: String,
        /// What the value must be.
        reason: String,
    },
}

impl fmt::Display for SettingsError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Usage(error) => write!(formatter, "{error}"),
            Self::File { path, reason } => write!(formatter, "{}: {reason}", path.display()),
            Self::Invalid {
                setting,
                value,
                reason,
            } => write!(formatter, "{setting}: {value} is not {reason}"),
        }
    }
}

impl std::error::Error for SettingsError {}

/// What the binary does once the settings are loaded.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ServerCommand {
    /// No subcommand: serve the app and the API.
    Serve,
    /// `reset-password`: set a user's password from the terminal (SV-04.15). Never listens.
    ResetPassword(ResetPasswordArguments),
    /// `healthcheck`: ask the running server's health endpoint (SV-02.5). Never opens the
    /// database and never listens.
    Healthcheck,
}

/// The flags of `reset-password` (SV-04.15).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResetPasswordArguments {
    /// The email address of the user whose password is reset, as it was given.
    pub email: String,
    /// Whether the new password is one line of standard input instead of two terminal prompts.
    pub is_password_from_stdin: bool,
}

/// The settings and the command the binary runs with.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Startup {
    /// The merged and checked settings, which every command reads.
    pub settings: Settings,
    /// What to do with them.
    pub command: ServerCommand,
}

/// The flags. Every one is optional, so the merge can tell a flag from a default. Every setting
/// is global, so it can come before or after a subcommand. Not `Debug`, since it holds the setup
/// token.
#[derive(Parser)]
#[command(
    name = "dbtablesketch",
    version,
    about = "DBTableSketch server: the database diagram app and its API on one address.",
    disable_help_subcommand = true
)]
struct CommandLine {
    /// Without a subcommand the server starts.
    #[command(subcommand)]
    subcommand: Option<CommandLineSubcommand>,
    /// The address to listen on (an IP address).
    #[arg(long, global = true, value_name = "ADDRESS")]
    host: Option<String>,
    /// The port to listen on (1 to 65535).
    #[arg(long, global = true, value_name = "PORT")]
    port: Option<String>,
    /// The address people open the server at (http:// or https://); https:// makes the session cookie Secure.
    #[arg(long, global = true, value_name = "URL")]
    public_url: Option<String>,
    /// Where a modified build's source code is (http:// or https://); every source link points there.
    #[arg(long, global = true, value_name = "URL")]
    source_url: Option<String>,
    /// A secret first-run setup asks for, so only people who know it can create the admin.
    #[arg(long, global = true, value_name = "TOKEN")]
    setup_token: Option<String>,
    /// Whether this server is behind a reverse proxy that sets X-Forwarded-For: true or false.
    #[arg(long, global = true, value_name = "BOOLEAN")]
    trust_proxy: Option<String>,
    /// The data folder, created when missing: the app database and everything else the server keeps.
    #[arg(long, global = true, value_name = "FOLDER")]
    data_dir: Option<String>,
    /// The app database's URL: sqlite://<path>, or postgres:// or postgresql:// for PostgreSQL.
    #[arg(long, global = true, value_name = "URL")]
    database_url: Option<String>,
    /// How long startup waits for a PostgreSQL database to answer, in seconds (1 or more).
    #[arg(long, global = true, value_name = "SECONDS")]
    database_connect_seconds: Option<String>,
    /// The largest diagram document the server takes, in bytes: a safety bound well above the largest supported diagram, not a feature limit.
    #[arg(long, global = true, value_name = "BYTES")]
    max_diagram_bytes: Option<String>,
    /// How log lines are written: text or json (one JSON object per line).
    #[arg(long, global = true, value_name = "FORMAT")]
    log_format: Option<String>,
    /// The lowest level that is logged: trace, debug, info, warn or error.
    #[arg(long, global = true, value_name = "LEVEL")]
    log_level: Option<String>,
    /// A TOML settings file with any of the settings above (see config.example.toml).
    #[arg(long, global = true, value_name = "FILE")]
    config: Option<PathBuf>,
}

/// The subcommands, each reading the same settings as the server.
#[derive(Subcommand)]
enum CommandLineSubcommand {
    /// Set a user's new password and sign them out everywhere: asks for it twice, or reads one
    /// line from standard input with --password-stdin.
    ResetPassword {
        /// The email address of the user whose password is reset.
        #[arg(long, value_name = "EMAIL")]
        email: String,
        /// Read the new password from the first line of standard input instead of asking for it.
        #[arg(long)]
        password_stdin: bool,
    },
    /// Check that the server at the configured address answers its health endpoint; exits 0 when
    /// it does, 1 otherwise.
    Healthcheck,
}

/// The settings file. Unknown keys are refused before this is read (and by serde as well). Not
/// `Debug`, since it holds the setup token.
#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct SettingsFile {
    host: Option<String>,
    port: Option<i64>,
    public_url: Option<String>,
    source_url: Option<String>,
    setup_token: Option<String>,
    trust_proxy: Option<bool>,
    data_dir: Option<String>,
    database_url: Option<String>,
    database_connect_seconds: Option<i64>,
    max_diagram_bytes: Option<i64>,
    log_format: Option<String>,
    log_level: Option<String>,
}

/// The settings file's values as text, by key, with the file's path for messages.
struct FileValues {
    path: PathBuf,
    values: HashMap<&'static str, String>,
}

/// Where a value came from, so a message names the setting the way it was set.
enum SettingSource<'a> {
    CommandLine,
    Environment,
    File(&'a Path),
    Default,
}

/// A value and where it came from.
struct SettingValue<'a> {
    definition: SettingDefinition,
    text: String,
    source: SettingSource<'a>,
}

impl SettingValue<'_> {
    /// The setting as it was set (`--port`, `DBTABLESKETCH_PORT`, `port in dbtablesketch.toml`).
    fn setting_name(&self) -> String {
        match self.source {
            SettingSource::CommandLine => self.definition.flag(),
            SettingSource::Environment => self.definition.variable.to_string(),
            SettingSource::File(path) => format!("{} in {}", self.definition.key, path.display()),
            SettingSource::Default => format!("the default {}", self.definition.key),
        }
    }

    fn invalid(&self, reason: &str) -> SettingsError {
        SettingsError::Invalid {
            setting: self.setting_name(),
            value: self.text.clone(),
            reason: reason.to_string(),
        }
    }
}

/// The command line with each setting's variable and default added to its help, the way clap
/// shows them (`[env: ...]`, `[default: ...]`). Used for parsing, `--help` and the SV-01.7 test.
/// Each help text is on the line under its flag at any terminal width, since the longest flag
/// (`--database-connect-seconds`) leaves too little room beside it.
pub fn command() -> clap::Command {
    CommandLine::command()
        .next_line_help(true)
        .mut_args(|argument| {
            let definition = definition_for(argument.get_id().as_str());
            let Some(definition) = definition else {
                return argument;
            };
            let help = argument
                .get_help()
                .map(ToString::to_string)
                .unwrap_or_default();
            argument.help(format!(
                "{help} [env: {}] [default: {}]",
                definition.variable,
                definition.default.text()
            ))
        })
}

fn definition_for(key: &str) -> Option<SettingDefinition> {
    if key == CONFIG_SETTING.key {
        return Some(CONFIG_SETTING);
    }
    SETTING_DEFINITIONS
        .into_iter()
        .find(|definition| definition.key == key)
}

/// Loads the settings from the command line (`arguments`, the program name first), the
/// environment (`environment`, `main` passes the process's) and the settings file, then checks
/// every value. An empty environment variable counts as not set. A subcommand is read and left
/// out; [`load_startup`] keeps it.
pub fn load_settings(
    arguments: impl IntoIterator<Item = OsString>,
    environment: &HashMap<String, String>,
) -> Result<Settings, SettingsError> {
    load_startup(arguments, environment).map(|startup| startup.settings)
}

/// [`load_settings`] with the command the arguments name: serving without a subcommand,
/// `reset-password` with its flags, or `healthcheck`.
pub fn load_startup(
    arguments: impl IntoIterator<Item = OsString>,
    environment: &HashMap<String, String>,
) -> Result<Startup, SettingsError> {
    let matches = command()
        .try_get_matches_from(arguments)
        .map_err(SettingsError::Usage)?;
    let mut command_line = CommandLine::from_arg_matches(&matches).map_err(SettingsError::Usage)?;
    let server_command = match command_line.subcommand.take() {
        None => ServerCommand::Serve,
        Some(CommandLineSubcommand::ResetPassword {
            email,
            password_stdin,
        }) => ServerCommand::ResetPassword(ResetPasswordArguments {
            email,
            is_password_from_stdin: password_stdin,
        }),
        Some(CommandLineSubcommand::Healthcheck) => ServerCommand::Healthcheck,
    };
    let settings = merge_settings(command_line, environment)?;
    Ok(Startup {
        settings,
        command: server_command,
    })
}

/// Each setting from the flag, the variable, the settings file or the default, checked.
fn merge_settings(
    command_line: CommandLine,
    environment: &HashMap<String, String>,
) -> Result<Settings, SettingsError> {
    let config_path = command_line
        .config
        .clone()
        .or_else(|| environment_value(environment, CONFIG_SETTING.variable).map(PathBuf::from));
    let file_values = match config_path {
        Some(path) => Some(read_settings_file(path)?),
        None => None,
    };

    let sources = SettingSources {
        environment,
        file_values: file_values.as_ref(),
    };
    Ok(Settings {
        host: parse_host(sources.pick_required(HOST_SETTING, command_line.host))?,
        port: parse_port(sources.pick_required(PORT_SETTING, command_line.port))?,
        public_url: sources
            .pick(PUBLIC_URL_SETTING, command_line.public_url)
            .map(parse_web_address)
            .transpose()?,
        source_url: sources
            .pick(SOURCE_URL_SETTING, command_line.source_url)
            .map(parse_web_address)
            .transpose()?,
        setup_token: sources
            .pick(SETUP_TOKEN_SETTING, command_line.setup_token)
            // An empty token would let a setup without one through, so it counts as not set.
            .filter(|value| !value.text.is_empty())
            .map(|value| SecretSetting::new(value.text)),
        trust_proxy: parse_boolean(
            sources.pick_required(TRUST_PROXY_SETTING, command_line.trust_proxy),
        )?,
        data_dir: parse_data_dir(sources.pick_required(DATA_DIR_SETTING, command_line.data_dir))?,
        database_url: sources
            .pick(DATABASE_URL_SETTING, command_line.database_url)
            .map(parse_database_url)
            .transpose()?,
        database_connect_seconds: parse_connect_seconds(sources.pick_required(
            DATABASE_CONNECT_SECONDS_SETTING,
            command_line.database_connect_seconds,
        ))?,
        max_diagram_bytes: parse_max_diagram_bytes(
            sources.pick_required(MAX_DIAGRAM_BYTES_SETTING, command_line.max_diagram_bytes),
        )?,
        log_format: parse_log_format(
            sources.pick_required(LOG_FORMAT_SETTING, command_line.log_format),
        )?,
        log_level: parse_log_level(
            sources.pick_required(LOG_LEVEL_SETTING, command_line.log_level),
        )?,
    })
}

fn environment_value(environment: &HashMap<String, String>, variable: &str) -> Option<String> {
    environment
        .get(variable)
        .filter(|value| !value.is_empty())
        .cloned()
}

/// The places below the command line: the environment and the settings file.
struct SettingSources<'a> {
    environment: &'a HashMap<String, String>,
    file_values: Option<&'a FileValues>,
}

impl<'a> SettingSources<'a> {
    /// The first of flag, variable, file and default that is set.
    fn pick(
        &self,
        definition: SettingDefinition,
        flag: Option<String>,
    ) -> Option<SettingValue<'a>> {
        let from_flag = flag.map(|text| (text, SettingSource::CommandLine));
        let from_environment = || {
            environment_value(self.environment, definition.variable)
                .map(|text| (text, SettingSource::Environment))
        };
        let from_file = || {
            self.file_values.and_then(|file| {
                file.values
                    .get(definition.key)
                    .map(|text| (text.clone(), SettingSource::File(&file.path)))
            })
        };
        let from_default = || match definition.default {
            SettingDefault::Value(text) => Some((text.to_string(), SettingSource::Default)),
            SettingDefault::Described(_) => None,
        };
        from_flag
            .or_else(from_environment)
            .or_else(from_file)
            .or_else(from_default)
            .map(|(text, source)| SettingValue {
                definition,
                text,
                source,
            })
    }

    /// `pick` for a setting with a default value, which always has a value.
    fn pick_required(
        &self,
        definition: SettingDefinition,
        flag: Option<String>,
    ) -> SettingValue<'a> {
        self.pick(definition, flag)
            .expect("a setting with a default value always has a value")
    }
}

fn read_settings_file(path: PathBuf) -> Result<FileValues, SettingsError> {
    let file_error = |reason: String| SettingsError::File {
        path: path.clone(),
        reason,
    };
    let text = std::fs::read_to_string(&path)
        .map_err(|error| file_error(format!("cannot be read: {error}")))?;
    let table: toml::Table = toml::from_str(&text)
        .map_err(|error| file_error(format!("is not valid TOML: {}", error.message())))?;
    if let Some(unknown_key) = table.keys().find(|key| definition_for(key).is_none()) {
        return Err(file_error(format!("{unknown_key} is not a setting")));
    }
    if table.contains_key(CONFIG_SETTING.key) {
        return Err(file_error(format!(
            "{} is not a setting inside the file (use --config or {})",
            CONFIG_SETTING.key, CONFIG_SETTING.variable
        )));
    }
    let file = SettingsFile::deserialize(table)
        .map_err(|error| file_error(error.message().to_string()))?;

    let entries = [
        (HOST_SETTING.key, file.host),
        (PORT_SETTING.key, file.port.map(|port| port.to_string())),
        (PUBLIC_URL_SETTING.key, file.public_url),
        (SOURCE_URL_SETTING.key, file.source_url),
        (SETUP_TOKEN_SETTING.key, file.setup_token),
        (
            TRUST_PROXY_SETTING.key,
            file.trust_proxy.map(|trust_proxy| trust_proxy.to_string()),
        ),
        (DATA_DIR_SETTING.key, file.data_dir),
        (DATABASE_URL_SETTING.key, file.database_url),
        (
            DATABASE_CONNECT_SECONDS_SETTING.key,
            file.database_connect_seconds
                .map(|connect_seconds| connect_seconds.to_string()),
        ),
        (
            MAX_DIAGRAM_BYTES_SETTING.key,
            file.max_diagram_bytes
                .map(|max_diagram_bytes| max_diagram_bytes.to_string()),
        ),
        (LOG_FORMAT_SETTING.key, file.log_format),
        (LOG_LEVEL_SETTING.key, file.log_level),
    ];
    let values = entries
        .into_iter()
        .filter_map(|(key, value)| value.map(|text| (key, text)))
        .collect();
    Ok(FileValues { path, values })
}

fn parse_host(value: SettingValue<'_>) -> Result<IpAddr, SettingsError> {
    value
        .text
        .parse()
        .map_err(|_| value.invalid("an IP address"))
}

fn parse_port(value: SettingValue<'_>) -> Result<u16, SettingsError> {
    match value.text.parse::<u16>() {
        Ok(port) if port > 0 => Ok(port),
        _ => Err(value.invalid("a port (1 to 65535)")),
    }
}

/// A web address setting (`public_url`, `source_url`): `http://` or `https://` with a host, kept
/// without a trailing `/`.
fn parse_web_address(value: SettingValue<'_>) -> Result<String, SettingsError> {
    let address = value
        .text
        .strip_prefix("https://")
        .or_else(|| value.text.strip_prefix("http://"));
    let has_host = address.is_some_and(|address| {
        let host = address.split('/').next().unwrap_or_default();
        !host.is_empty() && !address.contains(char::is_whitespace)
    });
    if !has_host {
        return Err(value.invalid("a URL that starts with http:// or https://"));
    }
    Ok(value.text.trim_end_matches('/').to_owned())
}

fn parse_boolean(value: SettingValue<'_>) -> Result<bool, SettingsError> {
    match value.text.as_str() {
        "true" => Ok(true),
        "false" => Ok(false),
        _ => Err(value.invalid("true or false")),
    }
}

fn parse_data_dir(value: SettingValue<'_>) -> Result<PathBuf, SettingsError> {
    if value.text.trim().is_empty() {
        return Err(value.invalid("a folder"));
    }
    Ok(PathBuf::from(&value.text))
}

/// A database URL (SV-07.2): `sqlite://<path>`, `postgres://...` or `postgresql://...`. The
/// rest of a PostgreSQL URL is checked when the database is opened. An invalid value is named
/// with its password hidden, since the URL can hold one (SV-07.8).
fn parse_database_url(value: SettingValue<'_>) -> Result<SecretSetting, SettingsError> {
    let known_prefixes = std::iter::once(SQLITE_URL_PREFIX).chain(POSTGRES_URL_PREFIXES);
    let has_address = known_prefixes
        .filter_map(|prefix| value.text.strip_prefix(prefix))
        .any(|address| !address.is_empty());
    if !has_address {
        return Err(SettingsError::Invalid {
            setting: value.setting_name(),
            value: redacted_database_address(&value.text),
            reason: "a database URL (sqlite://<path>, postgres://... or postgresql://...)"
                .to_owned(),
        });
    }
    Ok(SecretSetting::new(value.text))
}

fn parse_connect_seconds(value: SettingValue<'_>) -> Result<u64, SettingsError> {
    match value.text.parse::<u64>() {
        Ok(connect_seconds) if connect_seconds > 0 => Ok(connect_seconds),
        _ => Err(value.invalid("a whole number of seconds (1 or more)")),
    }
}

fn parse_max_diagram_bytes(value: SettingValue<'_>) -> Result<usize, SettingsError> {
    match value.text.parse::<usize>() {
        Ok(max_diagram_bytes) if max_diagram_bytes > 0 => Ok(max_diagram_bytes),
        _ => Err(value.invalid("a whole number of bytes (1 or more)")),
    }
}

fn parse_log_format(value: SettingValue<'_>) -> Result<LogFormat, SettingsError> {
    match value.text.as_str() {
        "text" => Ok(LogFormat::Text),
        "json" => Ok(LogFormat::Json),
        _ => Err(value.invalid("a log format (text or json)")),
    }
}

fn parse_log_level(value: SettingValue<'_>) -> Result<LogLevel, SettingsError> {
    match value.text.as_str() {
        "trace" => Ok(LogLevel::Trace),
        "debug" => Ok(LogLevel::Debug),
        "info" => Ok(LogLevel::Info),
        "warn" => Ok(LogLevel::Warn),
        "error" => Ok(LogLevel::Error),
        _ => Err(value.invalid("a log level (trace, debug, info, warn or error)")),
    }
}
