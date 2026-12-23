//! The real `dbtablesketch` binary as a running server, for the tests that start it: on a free port,
//! on another one when that was taken, killed when the test ends.

use std::io::{BufRead, BufReader};
use std::net::{SocketAddr, TcpListener};
use std::path::Path;
#[cfg(unix)]
use std::process::ExitStatus;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use dbtablesketch_server::config::SETTING_DEFINITIONS;
use serde_json::Value;

/// How long the binary may take to open its database and listen.
const STARTUP_TIMEOUT: Duration = Duration::from_secs(30);

/// How many ports a test tries when another program takes the one it found.
const PORT_ATTEMPTS: usize = 5;

/// The start of the binary's error when it cannot have its port.
const CANNOT_LISTEN_MESSAGE: &str = "cannot listen on";

/// The message of the binary's startup line.
pub const STARTUP_MESSAGE: &str = "listening";

/// A port no one listens on right now: the system picks it for a listener that is closed at once,
/// since the binary accepts only ports 1 to 65535 (SV-01.6). Another program can take it before the
/// binary does, so [`RunningServer::start`] tries more than one.
pub fn free_port() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    listener.local_addr().expect("its address").port()
}

/// The binary with JSON logs on stdout and none of the test runner's `DBTABLESKETCH_` variables.
pub fn server_command() -> Command {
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
pub struct RunningServer {
    child: Child,
    log_lines: Receiver<Value>,
    pub startup_line: Value,
    pub address: SocketAddr,
    /// The port the command was built for.
    pub port: u16,
}

impl RunningServer {
    /// Starts the command `build_command` makes for a free port and waits for its startup line,
    /// on another free port when that one was taken in the meantime.
    pub fn start(build_command: impl Fn(u16) -> Command) -> Self {
        Self::start_on_first_open_port(std::iter::repeat_with(free_port), build_command)
    }

    /// Tries `ports` in turn, at most [`PORT_ATTEMPTS`] of them, while the binary cannot listen.
    /// Any other early end fails the test at once.
    pub fn start_on_first_open_port(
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
    pub fn wait_for_log_line(&self, message_start: &str, timeout: Duration) -> Value {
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
    pub fn log_lines_until(&self, message_start: &str, timeout: Duration) -> Vec<Value> {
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

    /// Sends a signal by name (`TERM`, `INT`) with `kill`, since the tests cannot use `unsafe`.
    #[cfg(unix)]
    pub fn send_signal(&self, signal_name: &str) {
        let status = Command::new("kill")
            .arg(format!("-{signal_name}"))
            .arg(self.child.id().to_string())
            .status()
            .expect("kill runs");
        assert!(status.success(), "kill -{signal_name} failed");
    }

    /// The exit status once the binary exits, or `None` when it still runs after `timeout`.
    #[cfg(unix)]
    pub fn wait_for_exit(&mut self, timeout: Duration) -> Option<ExitStatus> {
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

/// The path as text, for a flag or a variable.
pub fn path_text(path: &Path) -> &str {
    path.to_str().expect("a Unicode path")
}

/// The command for a server on `port` of `127.0.0.1` over `data_folder`, with more flags.
pub fn data_folder_command(data_folder: &Path, port: u16, more_flags: &[&str]) -> Command {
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
