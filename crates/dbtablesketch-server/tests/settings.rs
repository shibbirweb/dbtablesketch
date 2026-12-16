//! The startup settings: their order, their checks and their documentation (SV-01.5 to SV-01.7).

use std::collections::HashMap;
use std::ffi::OsString;
use std::net::{IpAddr, Ipv4Addr};
use std::path::{Path, PathBuf};
use std::process::Command;

use dbtablesketch_server::config::{
    CONFIG_SETTING, LogFormat, LogLevel, SETTING_DEFINITIONS, SETTINGS_ERROR_EXIT_CODE,
    SecretSetting, Settings, SettingsError, command, load_settings,
};

/// The program name and then the given flags, as `std::env::args_os` gives them.
fn arguments(flags: &[&str]) -> Vec<OsString> {
    std::iter::once("dbtablesketch")
        .chain(flags.iter().copied())
        .map(OsString::from)
        .collect()
}

fn environment(variables: &[(&str, &str)]) -> HashMap<String, String> {
    variables
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

/// Writes a settings file under cargo's temporary folder for integration tests; each test passes
/// its own file name, since the tests run in parallel.
fn write_settings_file(file_name: &str, contents: &str) -> PathBuf {
    let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(file_name);
    std::fs::write(&path, contents).expect("the settings file is written");
    path
}

fn path_text(path: &Path) -> &str {
    path.to_str().expect("the temporary path is Unicode")
}

fn invalid_setting_message(result: Result<Settings, SettingsError>) -> String {
    match result {
        Err(error @ SettingsError::Invalid { .. }) => error.to_string(),
        other => panic!("expected an invalid setting, got {other:?}"),
    }
}

fn file_error_message(result: Result<Settings, SettingsError>) -> String {
    match result {
        Err(error @ SettingsError::File { .. }) => error.to_string(),
        other => panic!("expected a settings file error, got {other:?}"),
    }
}

// AC: SV-01.5
#[test]
fn sv_01_5_the_command_line_wins_then_the_environment_then_the_file_then_the_default() {
    let file = write_settings_file("order.toml", "port = 7003\n");
    let file_path = path_text(&file);

    let all_four = load_settings(
        arguments(&["--port", "7001", "--config", file_path]),
        &environment(&[("DBTABLESKETCH_PORT", "7002")]),
    )
    .expect("the settings load");
    assert_eq!(all_four.port, 7001, "the command line wins");

    let without_flag = load_settings(
        arguments(&["--config", file_path]),
        &environment(&[("DBTABLESKETCH_PORT", "7002")]),
    )
    .expect("the settings load");
    assert_eq!(without_flag.port, 7002, "then the environment variable");

    let without_variable = load_settings(arguments(&["--config", file_path]), &environment(&[]))
        .expect("the settings load");
    assert_eq!(without_variable.port, 7003, "then the settings file");

    let without_file = load_settings(arguments(&[]), &environment(&[])).expect("the settings load");
    assert_eq!(without_file.port, 8080, "then the default");
}

// AC: SV-01.5
#[test]
fn sv_01_5_the_settings_file_comes_from_dbtablesketch_config_too() {
    let file = write_settings_file(
        "from-variable.toml",
        "host = \"0.0.0.0\"\nlog_format = \"json\"\n",
    );
    let settings = load_settings(
        arguments(&[]),
        &environment(&[("DBTABLESKETCH_CONFIG", path_text(&file))]),
    )
    .expect("the settings load");
    assert_eq!(settings.host, IpAddr::V4(Ipv4Addr::UNSPECIFIED));
    assert_eq!(settings.log_format, LogFormat::Json);
}

// AC: SV-01.5
#[test]
fn sv_01_5_with_nothing_set_every_setting_takes_its_default() {
    let settings = load_settings(arguments(&[]), &environment(&[])).expect("the settings load");
    assert_eq!(
        settings,
        Settings {
            host: IpAddr::V4(Ipv4Addr::LOCALHOST),
            port: 8080,
            public_url: None,
            source_url: None,
            setup_token: None,
            trust_proxy: false,
            data_dir: PathBuf::from("data"),
            database_url: None,
            database_connect_seconds: 30,
            max_diagram_bytes: 64 * 1024 * 1024,
            log_format: LogFormat::Text,
            log_level: LogLevel::Info,
        }
    );
}

// AC: SV-01.5
#[test]
fn sv_01_5_an_empty_environment_variable_counts_as_not_set() {
    let settings = load_settings(arguments(&[]), &environment(&[("DBTABLESKETCH_PORT", "")]))
        .expect("the settings load");
    assert_eq!(settings.port, 8080);
}

// AC: SV-01.6
#[test]
fn sv_01_6_an_unknown_key_in_the_settings_file_is_named() {
    let file = write_settings_file("unknown-key.toml", "port = 8081\ncolour = \"blue\"\n");
    let message = file_error_message(load_settings(
        arguments(&["--config", path_text(&file)]),
        &environment(&[]),
    ));
    assert!(
        message.ends_with("colour is not a setting"),
        "message: {message}"
    );
    assert!(message.contains("unknown-key.toml"), "message: {message}");
}

// AC: SV-01.6
#[test]
fn sv_01_6_an_invalid_port_in_the_settings_file_names_the_key_and_the_file() {
    let file = write_settings_file("invalid-port.toml", "port = 70000\n");
    let message = invalid_setting_message(load_settings(
        arguments(&["--config", path_text(&file)]),
        &environment(&[]),
    ));
    assert_eq!(
        message,
        format!(
            "port in {}: 70000 is not a port (1 to 65535)",
            file.display()
        )
    );
}

// AC: SV-01.6
#[test]
fn sv_01_6_an_invalid_port_in_the_environment_names_the_variable() {
    let message = invalid_setting_message(load_settings(
        arguments(&[]),
        &environment(&[("DBTABLESKETCH_PORT", "70000")]),
    ));
    assert_eq!(
        message,
        "DBTABLESKETCH_PORT: 70000 is not a port (1 to 65535)"
    );
}

// AC: SV-01.6
#[test]
fn sv_01_6_an_invalid_port_on_the_command_line_names_the_flag() {
    let message = invalid_setting_message(load_settings(
        arguments(&["--port", "70000"]),
        &environment(&[]),
    ));
    assert_eq!(message, "--port: 70000 is not a port (1 to 65535)");
}

// AC: SV-01.6
#[test]
fn sv_01_6_every_other_invalid_value_names_its_setting() {
    let cases = [
        ("DBTABLESKETCH_HOST", "localhost", "an IP address"),
        ("DBTABLESKETCH_PORT", "0", "a port (1 to 65535)"),
        (
            "DBTABLESKETCH_PUBLIC_URL",
            "dbtablesketch.example.com",
            "a URL that starts with http:// or https://",
        ),
        (
            "DBTABLESKETCH_PUBLIC_URL",
            "https://",
            "a URL that starts with http:// or https://",
        ),
        ("DBTABLESKETCH_TRUST_PROXY", "yes", "true or false"),
        ("DBTABLESKETCH_DATA_DIR", " ", "a folder"),
        (
            "DBTABLESKETCH_DATABASE_URL",
            "mysql://localhost/dbtablesketch",
            "a database URL (sqlite://<path>, postgres://... or postgresql://...)",
        ),
        (
            "DBTABLESKETCH_DATABASE_CONNECT_SECONDS",
            "0",
            "a whole number of seconds (1 or more)",
        ),
        (
            "DBTABLESKETCH_LOG_FORMAT",
            "xml",
            "a log format (text or json)",
        ),
        (
            "DBTABLESKETCH_LOG_LEVEL",
            "loud",
            "a log level (trace, debug, info, warn or error)",
        ),
    ];
    for (variable, value, reason) in cases {
        let message = invalid_setting_message(load_settings(
            arguments(&[]),
            &environment(&[(variable, value)]),
        ));
        assert_eq!(message, format!("{variable}: {value} is not {reason}"));
    }
}

// AC: SV-01.6
#[test]
fn sv_01_6_a_missing_settings_file_stops_the_binary() {
    let missing = Path::new(env!("CARGO_TARGET_TMPDIR")).join("no-such-settings.toml");
    let message = file_error_message(load_settings(
        arguments(&["--config", path_text(&missing)]),
        &environment(&[]),
    ));
    assert!(message.contains("cannot be read"), "message: {message}");
}

// AC: SV-01.6
#[test]
fn sv_01_6_the_binary_exits_with_code_2_and_names_the_setting() {
    let output = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"))
        .args(["--port", "70000"])
        .output()
        .expect("the binary runs");
    assert_eq!(
        output.status.code(),
        Some(i32::from(SETTINGS_ERROR_EXIT_CODE))
    );
    let error_output = String::from_utf8_lossy(&output.stderr);
    assert!(
        error_output.contains("dbtablesketch: --port: 70000 is not a port (1 to 65535)"),
        "stderr: {error_output}"
    );
}

/// The example file's comment line above a setting's key.
fn example_comment(variable: &str, default: &str) -> String {
    format!("# Environment variable: {variable}. Default: {default}.")
}

fn example_file() -> String {
    std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("config.example.toml"))
        .expect("config.example.toml is read")
}

/// The keys of the example file's `# key = value` lines, in order.
fn example_keys(example: &str) -> Vec<String> {
    example
        .lines()
        .filter_map(|line| line.strip_prefix("# "))
        .filter_map(|line| line.split_once(" = "))
        .map(|(key, _)| key.to_string())
        .filter(|key| !key.contains(' '))
        .collect()
}

// AC: SV-01.7
#[test]
fn sv_01_7_every_setting_has_a_flag_a_variable_and_its_default_in_the_help() {
    let command = command();
    let argument_ids: Vec<String> = command
        .get_arguments()
        .map(|argument| argument.get_id().to_string())
        .filter(|id| id != "help" && id != "version")
        .collect();
    let mut definitions = SETTING_DEFINITIONS.to_vec();
    definitions.push(CONFIG_SETTING);
    let definition_keys: Vec<String> = definitions
        .iter()
        .map(|definition| definition.key.to_string())
        .collect();
    assert_eq!(
        argument_ids, definition_keys,
        "every flag is a setting with a definition, in the same order"
    );

    let help = command.clone().render_help().to_string();
    for definition in definitions {
        assert_eq!(
            definition.variable,
            format!("DBTABLESKETCH_{}", definition.key.to_uppercase())
        );
        // The help text is on the line under the flag.
        let help_line = help
            .lines()
            .skip_while(|line| !line.trim_start().starts_with(&definition.flag()))
            .nth(1)
            .unwrap_or_else(|| panic!("--help lists {} and its help", definition.flag()));
        assert!(
            help_line.contains(&format!(
                "[env: {}] [default: {}]",
                definition.variable,
                definition.default.text()
            )),
            "help line: {help_line}"
        );
    }
}

// AC: SV-01.7
#[test]
fn sv_01_7_config_example_toml_documents_every_setting_and_nothing_else() {
    let example = example_file();
    let lines: Vec<&str> = example.lines().collect();
    let setting_keys: Vec<String> = SETTING_DEFINITIONS
        .iter()
        .map(|definition| definition.key.to_string())
        .collect();
    assert_eq!(
        example_keys(&example),
        setting_keys,
        "the example file has every setting, in --help's order, and no other key"
    );
    for definition in SETTING_DEFINITIONS {
        let key_line = lines
            .iter()
            .position(|line| line.starts_with(&format!("# {} = ", definition.key)))
            .expect("the key is in the example file");
        assert_eq!(
            lines[key_line - 1],
            example_comment(definition.variable, definition.default.text()),
            "the comment above {} names its variable and default",
            definition.key
        );
    }
}

// AC: SV-01.7
#[test]
fn sv_01_7_config_example_toml_with_every_key_set_loads_the_defaults() {
    let uncommented: String = example_file()
        .lines()
        .map(|line| {
            let is_key_line = example_keys(line).len() == 1;
            match line.strip_prefix("# ") {
                Some(setting_line) if is_key_line => setting_line,
                _ => line,
            }
        })
        .collect::<Vec<_>>()
        .join("\n");
    let file = write_settings_file("example-uncommented.toml", &uncommented);
    let settings = load_settings(
        arguments(&["--config", path_text(&file)]),
        &environment(&[]),
    )
    .expect("the example file's values are valid");
    let defaults = load_settings(arguments(&[]), &environment(&[])).expect("the defaults load");
    assert_eq!(
        settings,
        Settings {
            public_url: Some("https://dbtablesketch.example.com".to_string()),
            source_url: Some("https://git.example.com/dbtablesketch-fork".to_string()),
            setup_token: Some(SecretSetting::new("a-long-random-secret")),
            database_url: Some(SecretSetting::new("sqlite://data/dbtablesketch.sqlite3")),
            ..defaults
        }
    );
}

// AC: SV-09.3
#[test]
fn sv_09_3_the_source_url_comes_from_each_place_command_line_first() {
    let defaults = load_settings(arguments(&[]), &environment(&[])).expect("the settings load");
    assert_eq!(defaults.source_url, None, "not set by default");

    let file = write_settings_file(
        "source-url.toml",
        "source_url = \"https://git.example.com/from-file\"\n",
    );
    let file_path = path_text(&file);
    let all_three = load_settings(
        arguments(&[
            "--source-url",
            "https://git.example.com/from-flag/",
            "--config",
            file_path,
        ]),
        &environment(&[(
            "DBTABLESKETCH_SOURCE_URL",
            "https://git.example.com/from-variable",
        )]),
    )
    .expect("the settings load");
    assert_eq!(
        all_three.source_url.as_deref(),
        Some("https://git.example.com/from-flag"),
        "the command line wins, kept without a trailing /"
    );

    let without_flag = load_settings(
        arguments(&["--config", file_path]),
        &environment(&[(
            "DBTABLESKETCH_SOURCE_URL",
            "http://git.example.com/from-variable",
        )]),
    )
    .expect("the settings load");
    assert_eq!(
        without_flag.source_url.as_deref(),
        Some("http://git.example.com/from-variable"),
        "then the environment variable"
    );

    let without_variable = load_settings(arguments(&["--config", file_path]), &environment(&[]))
        .expect("the settings load");
    assert_eq!(
        without_variable.source_url.as_deref(),
        Some("https://git.example.com/from-file"),
        "then the settings file"
    );
}

// AC: SV-09.3
#[test]
fn sv_09_3_a_source_url_that_is_not_a_web_address_is_refused() {
    for bad_value in [
        "ftp://git.example.com/fork",
        "git.example.com/fork",
        "https://",
    ] {
        let message = invalid_setting_message(load_settings(
            arguments(&[]),
            &environment(&[("DBTABLESKETCH_SOURCE_URL", bad_value)]),
        ));
        assert_eq!(
            message,
            format!(
                "DBTABLESKETCH_SOURCE_URL: {bad_value} is not a URL that starts with http:// or https://"
            )
        );
    }
    let message = invalid_setting_message(load_settings(
        arguments(&["--source-url", "ftp://git.example.com/fork"]),
        &environment(&[]),
    ));
    assert_eq!(
        message,
        "--source-url: ftp://git.example.com/fork is not a URL that starts with http:// or https://"
    );
}

// AC: SV-09.3
#[test]
fn sv_09_3_the_binary_exits_with_code_2_on_a_bad_source_url() {
    let output = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"))
        .args(["--source-url", "ftp://git.example.com/fork"])
        .output()
        .expect("the binary runs");
    assert_eq!(
        output.status.code(),
        Some(i32::from(SETTINGS_ERROR_EXIT_CODE))
    );
    let error_output = String::from_utf8_lossy(&output.stderr);
    assert!(
        error_output.contains("dbtablesketch: --source-url: ftp://git.example.com/fork is not"),
        "stderr: {error_output}"
    );
}

// AC: SV-05.8
#[test]
fn sv_05_8_the_diagram_size_bound_comes_from_each_place_and_must_be_a_whole_number() {
    let defaults = load_settings(arguments(&[]), &environment(&[])).expect("the settings load");
    assert_eq!(defaults.max_diagram_bytes, 64 * 1024 * 1024);

    let from_flag = load_settings(
        arguments(&["--max-diagram-bytes", "2048"]),
        &environment(&[]),
    )
    .expect("the settings load");
    assert_eq!(from_flag.max_diagram_bytes, 2048);

    let from_environment = load_settings(
        arguments(&[]),
        &environment(&[("DBTABLESKETCH_MAX_DIAGRAM_BYTES", "4096")]),
    )
    .expect("the settings load");
    assert_eq!(from_environment.max_diagram_bytes, 4096);

    let file = write_settings_file("max-diagram-bytes.toml", "max_diagram_bytes = 8192\n");
    let from_file = load_settings(
        arguments(&["--config", path_text(&file)]),
        &environment(&[]),
    )
    .expect("the settings load");
    assert_eq!(from_file.max_diagram_bytes, 8192);

    for bad_value in ["0", "-1", "64MiB", "1.5"] {
        let result = load_settings(
            arguments(&[]),
            &environment(&[("DBTABLESKETCH_MAX_DIAGRAM_BYTES", bad_value)]),
        );
        let Err(SettingsError::Invalid {
            setting, reason, ..
        }) = result
        else {
            panic!("{bad_value} is refused");
        };
        assert_eq!(setting, "DBTABLESKETCH_MAX_DIAGRAM_BYTES");
        assert_eq!(reason, "a whole number of bytes (1 or more)");
    }
}

// AC: SV-05.8
#[test]
fn sv_05_8_a_bad_diagram_size_bound_stops_the_binary() {
    let output = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"))
        .args(["--max-diagram-bytes", "0"])
        .output()
        .expect("the binary runs");
    assert_eq!(
        output.status.code(),
        Some(i32::from(SETTINGS_ERROR_EXIT_CODE))
    );
    let error_output = String::from_utf8_lossy(&output.stderr);
    assert!(
        error_output.contains(
            "dbtablesketch: --max-diagram-bytes: 0 is not a whole number of bytes (1 or more)"
        ),
        "stderr: {error_output}"
    );
}
