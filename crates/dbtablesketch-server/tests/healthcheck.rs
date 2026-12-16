//! `dbtablesketch healthcheck` (SV-02.5) run as the real binary: exit 0 and nothing on stdout when
//! the server's health endpoint answers 200, exit 1 and one line on stderr otherwise (nothing
//! listening, another status, no answer in time, a bad setting). The address it asks comes from
//! the same settings as the server's, with an unspecified host asked on the loopback address.

mod common;

use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener};
use std::path::Path;
use std::process::{Child, Command, Output, Stdio};
use std::time::{Duration, Instant};

use common::fresh_data_folder;
use dbtablesketch_server::config::{SETTING_DEFINITIONS, ServerCommand, load_startup};
use dbtablesketch_server::healthcheck::{HEALTHCHECK_TIMEOUT, healthcheck_address};

/// The message of the server's startup line.
const STARTUP_MESSAGE: &str = "\"listening\"";

/// How long the server may take to open its database and listen.
const STARTUP_TIMEOUT: Duration = Duration::from_secs(30);

/// A port no one listens on right now: the system picks it for a listener that is closed at once.
fn free_port() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    listener.local_addr().expect("its address").port()
}

/// The binary without any of the test runner's `DBTABLESKETCH_` variables.
fn binary_command() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"));
    for setting in SETTING_DEFINITIONS {
        command.env_remove(setting.variable);
    }
    command.stdin(Stdio::null());
    command
}

/// `dbtablesketch healthcheck` with `flags`, run to its end.
fn run_healthcheck(flags: &[&str]) -> Output {
    binary_command()
        .arg("healthcheck")
        .args(flags)
        .output()
        .expect("the binary runs")
}

/// The one line a failed health check prints on stderr.
fn the_one_stderr_line(output: &Output) -> String {
    let stderr = String::from_utf8_lossy(&output.stderr).into_owned();
    let lines: Vec<&str> = stderr.lines().collect();
    assert_eq!(lines.len(), 1, "one stderr line, got {stderr:?}");
    lines[0].to_owned()
}

/// A running server, killed when the test ends however it ends.
struct RunningServer {
    child: Child,
}

impl RunningServer {
    /// Starts the server on `port` of `127.0.0.1` over `data_folder` and waits for its startup
    /// line.
    fn start(data_folder: &Path, port: u16) -> Self {
        let mut child = binary_command()
            .env("DBTABLESKETCH_LOG_FORMAT", "json")
            .args([
                "--host",
                "127.0.0.1",
                "--port",
                &port.to_string(),
                "--data-dir",
                data_folder.to_str().expect("a Unicode path"),
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()
            .expect("the server starts");
        let stdout = child.stdout.take().expect("the server's stdout");
        let (line_sender, log_lines) = std::sync::mpsc::channel::<String>();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                if line_sender.send(line).is_err() {
                    break;
                }
            }
        });
        let server = Self { child };
        let deadline = Instant::now() + STARTUP_TIMEOUT;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            let line = log_lines
                .recv_timeout(remaining)
                .expect("the server logs its startup line in time");
            if line.contains(STARTUP_MESSAGE) {
                return server;
            }
        }
    }
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        // The server may have exited already; then there is nothing to kill.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// A listener on a free port of `127.0.0.1` that answers every request with `status_line` and
/// closes the connection.
fn answer_every_request_with(status_line: &'static str) -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let address = listener.local_addr().expect("its address");
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut request = [0_u8; 1024];
            let _ = stream.read(&mut request);
            let answer = format!("{status_line}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            let _ = stream.write_all(answer.as_bytes());
        }
    });
    address
}

/// The settings `arguments` load with no environment, checking they name the health check.
fn healthcheck_settings(arguments: &[&str]) -> SocketAddr {
    let arguments = ["dbtablesketch", "healthcheck"]
        .iter()
        .chain(arguments)
        .map(OsString::from);
    let startup = load_startup(arguments, &Default::default()).expect("the settings load");
    assert_eq!(startup.command, ServerCommand::Healthcheck);
    healthcheck_address(&startup.settings)
}

// AC: SV-02.5
#[test]
fn sv_02_5_a_running_server_is_healthy_with_exit_code_0_and_nothing_printed() {
    let data_folder = fresh_data_folder("healthcheck-running-server");
    let port = free_port();
    let _server = RunningServer::start(&data_folder, port);
    let output = run_healthcheck(&["--port", &port.to_string()]);
    assert_eq!(output.status.code(), Some(0), "{output:?}");
    assert!(output.stdout.is_empty(), "{output:?}");
}

// AC: SV-02.5
#[test]
fn sv_02_5_the_port_comes_from_the_environment_too() {
    let data_folder = fresh_data_folder("healthcheck-port-environment");
    let port = free_port();
    let _server = RunningServer::start(&data_folder, port);
    let output = binary_command()
        .arg("healthcheck")
        .env("DBTABLESKETCH_PORT", port.to_string())
        .output()
        .expect("the binary runs");
    assert_eq!(output.status.code(), Some(0), "{output:?}");
    assert!(output.stdout.is_empty(), "{output:?}");
}

// AC: SV-02.5
#[test]
fn sv_02_5_nothing_listening_exits_1_with_one_line_naming_the_address() {
    let port = free_port();
    let output = run_healthcheck(&["--port", &port.to_string()]);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert!(output.stdout.is_empty(), "{output:?}");
    assert_eq!(
        the_one_stderr_line(&output),
        format!("dbtablesketch: the server at 127.0.0.1:{port} did not answer")
    );
}

// AC: SV-02.5
#[test]
fn sv_02_5_an_answer_other_than_200_exits_1_naming_the_status() {
    let address = answer_every_request_with("HTTP/1.1 503 Service Unavailable");
    let output = run_healthcheck(&["--port", &address.port().to_string()]);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert_eq!(
        the_one_stderr_line(&output),
        format!("dbtablesketch: the server at {address} answered 503")
    );
}

// AC: SV-02.5
#[test]
fn sv_02_5_an_answer_that_is_not_http_exits_1() {
    let address = answer_every_request_with("SSH-2.0-not-a-web-server");
    let output = run_healthcheck(&["--port", &address.port().to_string()]);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert_eq!(
        the_one_stderr_line(&output),
        format!("dbtablesketch: the server at {address} did not answer")
    );
}

// AC: SV-02.5
#[test]
fn sv_02_5_a_server_that_never_answers_exits_1_within_the_timeout() {
    // The system accepts the connection into the listener's backlog; nothing ever answers.
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let address = listener.local_addr().expect("its address");
    let started = Instant::now();
    let output = run_healthcheck(&["--port", &address.port().to_string()]);
    let elapsed = started.elapsed();
    drop(listener);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert_eq!(
        the_one_stderr_line(&output),
        format!("dbtablesketch: the server at {address} did not answer in time")
    );
    assert!(elapsed >= HEALTHCHECK_TIMEOUT, "waited {elapsed:?}");
    assert!(
        elapsed < HEALTHCHECK_TIMEOUT + Duration::from_secs(10),
        "waited {elapsed:?}"
    );
}

// AC: SV-02.5
#[test]
fn sv_02_5_a_bad_setting_exits_1_not_2() {
    let output = run_healthcheck(&["--port", "0"]);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert!(output.stdout.is_empty(), "{output:?}");
    let output = run_healthcheck(&["--no-such-flag"]);
    assert_eq!(output.status.code(), Some(1), "{output:?}");
}

// AC: SV-02.5
#[test]
fn sv_02_5_an_unspecified_host_is_asked_on_the_loopback_address() {
    assert_eq!(
        healthcheck_settings(&["--host", "0.0.0.0", "--port", "8080"]),
        SocketAddr::from(([127, 0, 0, 1], 8080))
    );
    assert_eq!(
        healthcheck_settings(&["--host", "::", "--port", "8080"]),
        "[::1]:8080".parse().expect("an address")
    );
    assert_eq!(
        healthcheck_settings(&["--host", "127.0.0.2", "--port", "9000"]),
        SocketAddr::from(([127, 0, 0, 2], 9000))
    );
}

// AC: SV-02.5
#[test]
fn sv_02_5_help_lists_the_healthcheck_subcommand() {
    let output = binary_command()
        .arg("--help")
        .output()
        .expect("the binary runs");
    assert_eq!(output.status.code(), Some(0), "{output:?}");
    let help = String::from_utf8_lossy(&output.stdout);
    // clap puts the description on the subcommand's line or, when it is long, on the next one.
    assert!(
        help.lines()
            .any(|line| line.trim_start().starts_with("healthcheck")),
        "{help}"
    );
    assert!(
        help.contains(
            "Check that the server at the configured address answers its health endpoint; exits 0 when it does, 1 otherwise"
        ),
        "{help}"
    );
}
