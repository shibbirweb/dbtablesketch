//! Tests that start the real `dbtablesketch` binary: the one listen address (SV-01.1), the first
//! run (SV-01.8), the startup line (SV-01.10), the startup warning without a setup token (SV-03.6)
//! the database the startup line names (SV-07.8) and graceful shutdown (SV-01.9). The binary writes
//! JSON logs to stdout, the tests read its startup line for the address and talk HTTP over a plain
//! `TcpStream`.

mod common;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
#[cfg(unix)]
use std::process::ExitStatus;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use common::{
    TestDatabaseKind, fresh_data_folder, test_database, test_setup_token, valid_password,
};
use dbtablesketch_server::assets::{AppAssets, EmbeddedApp, INDEX_FILE};
use dbtablesketch_server::config::SETTING_DEFINITIONS;
use dbtablesketch_server::infrastructure::db::{POSTGRES_MIGRATOR, SQLITE_MIGRATOR};
use dbtablesketch_server::routes::APP_NOT_BUILT_MESSAGE;
use serde_json::Value;
use serde_json::json;

/// How long the binary may take to open its database and listen.
const STARTUP_TIMEOUT: Duration = Duration::from_secs(30);

/// How many ports a test tries when another program takes the one it found.
const PORT_ATTEMPTS: usize = 5;

/// The start of the binary's error when it cannot have its port.
const CANNOT_LISTEN_MESSAGE: &str = "cannot listen on";

/// The message of the binary's startup line.
const STARTUP_MESSAGE: &str = "listening";

/// The startup warning while no user exists and no setup token is set (SV-03.6).
const NO_SETUP_TOKEN_WARNING: &str =
    "No setup token is set: anyone who can reach this server can set it up.";

/// The message of the line the binary logs for each answered request (SV-01.10).
const REQUEST_LINE_MESSAGE: &str = "request answered";

/// The start of the message the binary logs when a shutdown signal arrives.
#[cfg(unix)]
const SHUTDOWN_MESSAGE_START: &str = "shutting down";

/// A port no one listens on right now: the system picks it for a listener that is closed at once,
/// since the binary accepts only ports 1 to 65535 (SV-01.6). Another program can take it before the
/// binary does, so [`RunningServer::start`] tries more than one.
fn free_port() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    listener.local_addr().expect("its address").port()
}

/// The binary with JSON logs on stdout and none of the test runner's `DBTABLESKETCH_` variables.
fn server_command() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dbtablesketch"));
    for setting in SETTING_DEFINITIONS {
        command.env_remove(setting.variable);
    }
    command
        .env("DBTABLESKETCH_LOG_FORMAT", "json")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    command
}

/// Collects what the binary writes to stderr until it ends, and shows each line in the test
/// run's own output as it comes.
fn read_error_text(child: &mut Child) -> JoinHandle<String> {
    let stderr = child.stderr.take().expect("the binary's stderr");
    std::thread::spawn(move || {
        let mut error_text = String::new();
        for line in BufReader::new(stderr).lines() {
            let Ok(line) = line else { break };
            eprintln!("{line}");
            error_text.push_str(&line);
            error_text.push('\n');
        }
        error_text
    })
}

/// A running binary, killed when the test ends however it ends.
struct RunningServer {
    child: Child,
    log_lines: Receiver<Value>,
    startup_line: Value,
    address: SocketAddr,
    /// The port the command was built for.
    port: u16,
}

impl RunningServer {
    /// Starts the command `build_command` makes for a free port and waits for its startup line,
    /// on another free port when that one was taken in the meantime.
    fn start(build_command: impl Fn(u16) -> Command) -> Self {
        Self::start_on_first_open_port(std::iter::repeat_with(free_port), build_command)
    }

    /// Tries `ports` in turn, at most [`PORT_ATTEMPTS`] of them, while the binary cannot listen.
    /// Any other early end fails the test at once.
    fn start_on_first_open_port(
        ports: impl Iterator<Item = u16>,
        build_command: impl Fn(u16) -> Command,
    ) -> Self {
        let mut last_error = String::new();
        for port in ports.take(PORT_ATTEMPTS) {
            match Self::try_start(build_command(port), port) {
                Ok(server) => return server,
                Err(error_text) => {
                    assert!(
                        error_text.contains(CANNOT_LISTEN_MESSAGE),
                        "the binary ended before its startup line, stderr: {error_text}"
                    );
                    last_error = error_text;
                }
            }
        }
        panic!("no port was open after {PORT_ATTEMPTS} attempts, stderr: {last_error}");
    }

    /// Starts the command and waits for its startup line, or answers with what the binary wrote
    /// to stderr when it ended before that line.
    fn try_start(mut command: Command, port: u16) -> Result<Self, String> {
        let mut child = command.spawn().expect("the binary starts");
        let error_reader = read_error_text(&mut child);
        let stdout = child.stdout.take().expect("the binary's stdout");
        let (line_sender, log_lines) = channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                let log_line = serde_json::from_str(&line)
                    .unwrap_or_else(|error| panic!("not a JSON log line ({error}): {line}"));
                if line_sender.send(log_line).is_err() {
                    break;
                }
            }
        });
        let mut server = Self {
            child,
            log_lines,
            startup_line: Value::Null,
            address: SocketAddr::from(([127, 0, 0, 1], 0)),
            port,
        };
        server.startup_line = match server.find_log_line(STARTUP_MESSAGE, STARTUP_TIMEOUT) {
            Ok(startup_line) => startup_line,
            Err(RecvTimeoutError::Timeout) => {
                panic!("no startup line within {STARTUP_TIMEOUT:?}")
            }
            Err(RecvTimeoutError::Disconnected) => {
                // Ends the binary, so its stderr closes and the reader finishes.
                drop(server);
                return Err(error_reader.join().expect("the stderr reader"));
            }
        };
        let address = server.startup_line["address"]
            .as_str()
            .expect("the startup line names the address");
        server.address = address.parse().expect("the address is host:port");
        Ok(server)
    }

    /// The next log line whose message starts with `message_start`, skipping the others, or why
    /// there is none.
    fn find_log_line(
        &self,
        message_start: &str,
        timeout: Duration,
    ) -> Result<Value, RecvTimeoutError> {
        let deadline = Instant::now() + timeout;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            let log_line = self.log_lines.recv_timeout(remaining)?;
            let message = log_line["message"].as_str().unwrap_or_default();
            if message.starts_with(message_start) {
                return Ok(log_line);
            }
        }
    }

    /// The next log line whose message starts with `message_start`; the test fails without one.
    fn wait_for_log_line(&self, message_start: &str, timeout: Duration) -> Value {
        match self.find_log_line(message_start, timeout) {
            Ok(log_line) => log_line,
            Err(RecvTimeoutError::Timeout) => {
                panic!("no log line starting with {message_start:?} within {timeout:?}")
            }
            Err(RecvTimeoutError::Disconnected) => {
                panic!("the binary closed its stdout before logging {message_start:?}")
            }
        }
    }

    /// Every log line up to and including the next one whose message starts with
    /// `message_start`.
    fn log_lines_until(&self, message_start: &str, timeout: Duration) -> Vec<Value> {
        let deadline = Instant::now() + timeout;
        let mut log_lines = Vec::new();
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            let log_line = self.log_lines.recv_timeout(remaining).unwrap_or_else(|_| {
                panic!("no log line starting with {message_start:?} within {timeout:?}")
            });
            let is_last = log_line["message"]
                .as_str()
                .unwrap_or_default()
                .starts_with(message_start);
            log_lines.push(log_line);
            if is_last {
                return log_lines;
            }
        }
    }

    /// The log lines from the startup line to the first request's line: health is asked once,
    /// so every line the startup writes after its startup line is in them.
    fn startup_log_lines(&self) -> Vec<Value> {
        assert_health_answers(self.address);
        self.log_lines_until(REQUEST_LINE_MESSAGE, Duration::from_secs(5))
    }

    /// Sends a signal by name (`TERM`, `INT`) with `kill`, since the tests cannot use `unsafe`.
    #[cfg(unix)]
    fn send_signal(&self, signal_name: &str) {
        let status = Command::new("kill")
            .arg(format!("-{signal_name}"))
            .arg(self.child.id().to_string())
            .status()
            .expect("kill runs");
        assert!(status.success(), "kill -{signal_name} failed");
    }

    /// The exit status once the binary exits, or `None` when it still runs after `timeout`.
    #[cfg(unix)]
    fn wait_for_exit(&mut self, timeout: Duration) -> Option<ExitStatus> {
        let deadline = Instant::now() + timeout;
        while Instant::now() < deadline {
            if let Some(status) = self.child.try_wait().expect("the binary's status") {
                return Some(status);
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        None
    }
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        // The binary may have exited already; then there is nothing to kill.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// An HTTP answer: the status, the header lines in lower case and the body as text.
struct HttpAnswer {
    status: u16,
    headers: Vec<(String, String)>,
    body: String,
}

impl HttpAnswer {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(header_name, _)| header_name == name)
            .map(|(_, value)| value.as_str())
    }
}

/// Opens a connection and sends `GET path` on it, asking the server to close it after answering.
fn send_get(address: SocketAddr, path: &str) -> TcpStream {
    let mut stream = TcpStream::connect(address).expect("the server accepts the connection");
    stream
        .set_read_timeout(Some(Duration::from_secs(20)))
        .expect("a read timeout");
    write!(
        stream,
        "GET {path} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n"
    )
    .expect("the request is sent");
    stream
}

/// Reads the whole answer from a connection [`send_get`] opened. The answers in these tests are
/// small and never compressed (no `Accept-Encoding`); a chunked body is kept as it arrives.
fn read_answer(mut stream: TcpStream) -> HttpAnswer {
    let mut raw_answer = Vec::new();
    stream
        .read_to_end(&mut raw_answer)
        .expect("the answer is read");
    let raw_answer = String::from_utf8(raw_answer).expect("a text answer");
    let (head, body) = raw_answer
        .split_once("\r\n\r\n")
        .expect("a head and a body");
    let mut head_lines = head.split("\r\n");
    let status_line = head_lines.next().expect("a status line");
    let status = status_line
        .split(' ')
        .nth(1)
        .and_then(|status| status.parse().ok())
        .unwrap_or_else(|| panic!("a status in {status_line:?}"));
    let headers = head_lines
        .filter_map(|line| line.split_once(':'))
        .map(|(name, value)| (name.trim().to_lowercase(), value.trim().to_owned()))
        .collect();
    HttpAnswer {
        status,
        headers,
        body: body.to_owned(),
    }
}

fn http_get(address: SocketAddr, path: &str) -> HttpAnswer {
    read_answer(send_get(address, path))
}

/// Sends `POST path` with a JSON body and reads the answer.
fn http_post_json(address: SocketAddr, path: &str, body: &Value) -> HttpAnswer {
    let body = body.to_string();
    let mut stream = TcpStream::connect(address).expect("the server accepts the connection");
    stream
        .set_read_timeout(Some(Duration::from_secs(20)))
        .expect("a read timeout");
    write!(
        stream,
        "POST {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\n\
         Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .expect("the request is sent");
    read_answer(stream)
}

/// The health endpoint answers 200 with JSON on `address` (SV-01.4).
fn assert_health_answers(address: SocketAddr) {
    let health = http_get(address, "/api/health");
    assert_eq!(health.status, 200, "health body: {}", health.body);
    assert_eq!(health.header("content-type"), Some("application/json"));
    let health_body: Value = serde_json::from_str(&health.body).expect("health answers JSON");
    assert_eq!(health_body["status"], "ok");
    assert_eq!(health_body["version"], env!("CARGO_PKG_VERSION"));
}

/// On a fresh database every page path but `/setup` redirects there (SV-01.8).
fn assert_first_run_redirect(address: SocketAddr) {
    let page = http_get(address, "/");
    assert_eq!(page.status, 303, "body: {}", page.body);
    assert_eq!(page.header("location"), Some("/setup"));
}

/// The app answers on `address`: `/setup` (never redirected) serves `index.html`, or, when this
/// build has no app (the rust job never builds `apps/web`), the 503 of decision D8.
fn assert_app_answers(address: SocketAddr) {
    let setup_page = http_get(address, "/setup");
    if EmbeddedApp::new().file(INDEX_FILE).is_some() {
        assert_eq!(setup_page.status, 200);
        assert_eq!(
            setup_page.header("content-type"),
            Some("text/html; charset=utf-8")
        );
    } else {
        assert_eq!(setup_page.status, 503);
        assert_eq!(setup_page.body, APP_NOT_BUILT_MESSAGE);
    }
}

fn path_text(path: &Path) -> &str {
    path.to_str().expect("a Unicode path")
}

/// A server on a free port of `127.0.0.1` with a fresh data folder, set with flags.
fn start_with_flags(test_name: &str) -> (RunningServer, PathBuf, u16) {
    let data_folder = fresh_data_folder(test_name);
    let server = start_on_data_folder(&data_folder, &[]);
    let port = server.port;
    (server, data_folder, port)
}

/// A server on a free port of `127.0.0.1` over `data_folder`, with more flags.
fn start_on_data_folder(data_folder: &Path, more_flags: &[&str]) -> RunningServer {
    RunningServer::start(|port| data_folder_command(data_folder, port, more_flags))
}

/// The command for a server on `port` of `127.0.0.1` over `data_folder`, with more flags.
fn data_folder_command(data_folder: &Path, port: u16, more_flags: &[&str]) -> Command {
    let mut command = server_command();
    command.args([
        "--host",
        "127.0.0.1",
        "--port",
        &port.to_string(),
        "--data-dir",
        path_text(data_folder),
    ]);
    command.args(more_flags);
    command
}

/// Whether one of the log lines is the warning of SV-03.6, at the warn level.
fn has_no_setup_token_warning(log_lines: &[Value]) -> bool {
    log_lines.iter().any(|log_line| {
        log_line["message"] == NO_SETUP_TOKEN_WARNING && log_line["level"] == "WARN"
    })
}

#[test]
fn a_server_whose_port_is_taken_starts_on_another_one() {
    let data_folder = fresh_data_folder("binary-taken-port");
    let taken_port_listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let taken_port = taken_port_listener
        .local_addr()
        .expect("its address")
        .port();
    let server = RunningServer::start_on_first_open_port(
        std::iter::once(taken_port).chain(std::iter::repeat_with(free_port)),
        |port| data_folder_command(&data_folder, port, &[]),
    );
    assert_ne!(server.port, taken_port);
    assert_eq!(server.address.port(), server.port);
    assert_health_answers(server.address);
}

// AC: SV-01.1
#[test]
fn sv_01_1_the_api_and_the_app_answer_on_the_address_from_the_flags() {
    let (server, _data_folder, port) = start_with_flags("binary-address-flags");
    assert_eq!(server.address, SocketAddr::from(([127, 0, 0, 1], port)));
    assert_health_answers(server.address);
    assert_app_answers(server.address);
    assert_first_run_redirect(server.address);
}

// AC: SV-01.1
#[test]
fn sv_01_1_the_api_and_the_app_answer_on_the_address_from_the_environment() {
    let data_folder = fresh_data_folder("binary-address-environment");
    let server = RunningServer::start(|port| {
        let mut command = server_command();
        command
            .env("DBTABLESKETCH_HOST", "127.0.0.1")
            .env("DBTABLESKETCH_PORT", port.to_string())
            .args(["--data-dir", path_text(&data_folder)]);
        command
    });
    assert_eq!(
        server.address,
        SocketAddr::from(([127, 0, 0, 1], server.port))
    );
    assert_health_answers(server.address);
    assert_app_answers(server.address);
}

// AC: SV-01.8
#[test]
fn sv_01_8_a_first_run_creates_the_default_data_folder_and_redirects_to_setup() {
    // Only the port is set (8080 may be taken); the data folder is the default, `data` in the
    // working directory, which does not exist yet.
    let data_folder = fresh_data_folder("binary-first-run");
    let working_folder = data_folder.parent().expect("the data folder's parent");
    std::fs::create_dir_all(working_folder).expect("the working folder");
    let server = RunningServer::start(|port| {
        let mut command = server_command();
        command
            .current_dir(working_folder)
            .env("DBTABLESKETCH_PORT", port.to_string());
        command
    });
    assert!(
        data_folder.join("dbtablesketch.sqlite3").is_file(),
        "the app database is in {}",
        data_folder.display()
    );
    assert_health_answers(server.address);
    assert_first_run_redirect(server.address);
}

// AC: SV-01.10
#[test]
fn sv_01_10_the_startup_line_names_the_version_the_address_and_the_data_folder() {
    let (server, data_folder, port) = start_with_flags("binary-startup-line");
    let startup_line = &server.startup_line;
    assert_eq!(startup_line["level"], "INFO");
    assert_eq!(startup_line["version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(startup_line["address"], format!("127.0.0.1:{port}"));
    assert_eq!(startup_line["data_dir"], path_text(&data_folder));
    // The binary's request lines go to the same JSON log.
    assert_health_answers(server.address);
    let request_line = server.wait_for_log_line("request answered", Duration::from_secs(5));
    assert_eq!(request_line["method"], "GET");
    assert_eq!(request_line["path"], "/api/health");
    assert_eq!(request_line["status"], 200);
}

// AC: SV-07.8
#[test]
fn sv_07_8_the_startup_line_names_the_sqlite_database_and_its_file() {
    let (server, data_folder, _port) = start_with_flags("binary-startup-database");
    assert_eq!(server.startup_line["database"], "sqlite");
    assert_eq!(
        server.startup_line["database_address"],
        path_text(&data_folder.join("dbtablesketch.sqlite3"))
    );
    drop(server);

    let elsewhere = data_folder
        .parent()
        .expect("the data folder's parent")
        .join("elsewhere")
        .join("app.sqlite3");
    let sqlite_url = format!("sqlite://{}", path_text(&elsewhere));
    let server = start_on_data_folder(&data_folder, &["--database-url", &sqlite_url]);
    assert_eq!(server.startup_line["database"], "sqlite");
    assert_eq!(
        server.startup_line["database_address"],
        path_text(&elsewhere)
    );
    assert!(
        elsewhere.is_file(),
        "the app database is at the sqlite:// path"
    );
}

// AC: SV-07.2
// AC: SV-07.8
#[tokio::test]
async fn sv_07_2_the_binary_serves_on_the_test_database_and_names_it_without_its_password() {
    let database = test_database("binary-test-database").await;
    database.database.close().await;
    let server = RunningServer::start(|port| {
        let mut command = server_command();
        command
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .envs(database.binary_environment());
        command
    });

    let expected_kind = match database.kind() {
        TestDatabaseKind::Sqlite => "sqlite",
        TestDatabaseKind::Postgres => "postgres",
    };
    assert_eq!(server.startup_line["database"], expected_kind);
    assert_eq!(server.startup_line["database_address"], database.address());
    assert_health_answers(server.address);
    assert_first_run_redirect(server.address);
    let setup = http_post_json(
        server.address,
        "/api/setup",
        &json!({ "name": "Ada Lovelace", "email": "ada@example.com", "password": valid_password() }),
    );
    assert_eq!(setup.status, 201, "setup body: {}", setup.body);
    let log_lines = server.startup_log_lines();
    if let Some(database_password) = database.database_password() {
        for log_line in std::iter::once(&server.startup_line).chain(&log_lines) {
            assert!(
                !log_line.to_string().contains(&database_password),
                "a log line holds the database password"
            );
        }
    }
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_database_migrated_by_a_newer_version_stops_the_binary_with_exit_1() {
    let database = test_database("binary-newer-database").await;
    let (newer_migration_row, migrator) = match database.kind() {
        TestDatabaseKind::Sqlite => (
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) \
             VALUES (9999, 'from a newer version', TRUE, x'00', 0)",
            &SQLITE_MIGRATOR,
        ),
        TestDatabaseKind::Postgres => (
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) \
             VALUES (9999, 'from a newer version', TRUE, decode('00', 'hex'), 0)",
            &POSTGRES_MIGRATOR,
        ),
    };
    assert_eq!(database.execute(newer_migration_row, &[]).await, 1);
    database.database.close().await;

    let mut command = server_command();
    command
        .args(["--host", "127.0.0.1", "--port", &free_port().to_string()])
        .envs(database.binary_environment());
    let output = command.output().expect("the binary runs");

    assert_eq!(output.status.code(), Some(1));
    let newest_known = migrator
        .iter()
        .max_by_key(|migration| migration.version)
        .expect("the build has migrations");
    let error_text = String::from_utf8_lossy(&output.stderr);
    let log_text = String::from_utf8_lossy(&output.stdout);
    if let Some(database_password) = database.database_password() {
        assert!(
            !error_text.contains(&database_password) && !log_text.contains(&database_password),
            "the output holds the database password"
        );
    }
    assert!(
        error_text.contains(&format!(
            "was migrated by a newer version of DBTableSketch (migration 9999); \
             this build knows migrations up to {} ({})",
            newest_known.version, newest_known.description
        )),
        "stderr: {error_text}"
    );
    assert!(
        !log_text.contains(STARTUP_MESSAGE),
        "the binary listened: {log_text}"
    );
}

/// Holds a slow request open, sends the signal, then checks that new connections are refused, the
/// slow request completes with 200 and the binary exits 0 within 10 seconds (SV-01.9).
#[cfg(unix)]
fn assert_graceful_shutdown_on(signal_name: &str, test_name: &str) {
    let (mut server, _data_folder, _port) = start_with_flags(test_name);
    let address = server.address;
    let slow_request = send_get(address, "/api/test/slow/3000");
    let slow_answer = std::thread::spawn(move || read_answer(slow_request));
    // Time for the server to accept the connection and start the handler.
    std::thread::sleep(Duration::from_millis(1000));

    let signal_sent = Instant::now();
    server.send_signal(signal_name);
    let shutdown_line = server.wait_for_log_line(SHUTDOWN_MESSAGE_START, Duration::from_secs(5));
    let expected_signal = if signal_name == "INT" {
        "Ctrl+C"
    } else {
        "SIGTERM"
    };
    assert_eq!(shutdown_line["signal"], expected_signal);

    let refused_deadline = Instant::now() + Duration::from_secs(1);
    while TcpStream::connect(address).is_ok() {
        assert!(
            Instant::now() < refused_deadline,
            "new connections are still accepted after the signal"
        );
        std::thread::sleep(Duration::from_millis(20));
    }

    let slow_answer = slow_answer.join().expect("the slow request's thread");
    assert_eq!(slow_answer.status, 200, "body: {}", slow_answer.body);
    assert_eq!(slow_answer.body, "slow answer");

    let remaining = Duration::from_secs(10).saturating_sub(signal_sent.elapsed());
    let status = server
        .wait_for_exit(remaining)
        .expect("the binary exits within 10 seconds of the signal");
    assert_eq!(status.code(), Some(0));
}

// AC: SV-01.9
#[cfg(unix)]
#[test]
fn sv_01_9_sigterm_finishes_the_request_in_flight_and_exits_0() {
    assert_graceful_shutdown_on("TERM", "binary-sigterm");
}

// AC: SV-01.9
#[cfg(unix)]
#[test]
fn sv_01_9_ctrl_c_finishes_the_request_in_flight_and_exits_0() {
    assert_graceful_shutdown_on("INT", "binary-ctrl-c");
}

// AC: SV-03.6
#[test]
fn sv_03_6_without_a_setup_token_the_binary_warns_at_startup_until_a_user_exists() {
    let data_folder = fresh_data_folder("binary-no-setup-token");
    let server = start_on_data_folder(&data_folder, &[]);
    assert!(
        has_no_setup_token_warning(&server.startup_log_lines()),
        "the startup warns that anyone can set the server up"
    );

    let setup_body = serde_json::json!({
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "password": valid_password(),
    });
    let setup_answer = http_post_json(server.address, "/api/setup", &setup_body);
    assert_eq!(setup_answer.status, 201);
    drop(server);

    let restarted_server = start_on_data_folder(&data_folder, &[]);
    assert!(
        !has_no_setup_token_warning(&restarted_server.startup_log_lines()),
        "once a user exists the startup does not warn"
    );
}

// AC: SV-03.6
#[test]
fn sv_03_6_with_a_setup_token_the_binary_does_not_warn_or_log_the_token() {
    let setup_token = test_setup_token("binary-setup-token-");
    let data_folder = fresh_data_folder("binary-setup-token");
    let server = start_on_data_folder(&data_folder, &["--setup-token", &setup_token]);
    let mut log_lines = vec![server.startup_line.clone()];
    log_lines.extend(server.startup_log_lines());
    assert!(!has_no_setup_token_warning(&log_lines));

    let setup_status = http_get(server.address, "/api/setup");
    assert_eq!(setup_status.status, 200);
    assert_eq!(setup_status.body, r#"{"token_required":true}"#);
    let wrong_setup = serde_json::json!({
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "password": valid_password(),
        "setup_token": test_setup_token("wrong-token-"),
    });
    let wrong_answer = http_post_json(server.address, "/api/setup", &wrong_setup);
    assert_eq!(wrong_answer.status, 403);
    log_lines.extend(server.log_lines_until(REQUEST_LINE_MESSAGE, Duration::from_secs(5)));
    log_lines.extend(server.log_lines_until(REQUEST_LINE_MESSAGE, Duration::from_secs(5)));
    let is_token_logged = log_lines
        .iter()
        .any(|log_line| log_line.to_string().contains(&setup_token));
    assert!(!is_token_logged, "no log line holds the setup token");
}
