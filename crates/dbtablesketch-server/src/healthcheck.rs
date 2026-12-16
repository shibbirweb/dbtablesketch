//! `dbtablesketch healthcheck` (SV-02.5): asks the running server's `GET /api/health` over a plain
//! TCP connection, so a shell-less image's `HEALTHCHECK` needs no shell, `curl` or other tool. It
//! never opens the database: the server's own health answer says whether the database answers.

use std::fmt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::Duration;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

use crate::config::Settings;

/// How long the health check waits for the whole answer. Docker's own `--timeout` is the outer
/// bound; this one keeps a check run by hand from hanging.
pub const HEALTHCHECK_TIMEOUT: Duration = Duration::from_secs(5);

/// The health endpoint's path (SV-01.4).
const HEALTH_PATH: &str = "/api/health";

/// The most of the answer read while looking for its status line.
const STATUS_LINE_LIMIT: usize = 1024;

/// Why the health check failed. Displays as the end of `the server at <address> ...`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HealthcheckProblem {
    /// The connection was refused or closed, or the answer was not HTTP.
    NoAnswer,
    /// The server answered with a status other than 200.
    Status(u16),
    /// No full status line arrived within the timeout.
    TimedOut,
}

impl fmt::Display for HealthcheckProblem {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoAnswer => write!(formatter, "did not answer"),
            Self::Status(status) => write!(formatter, "answered {status}"),
            Self::TimedOut => write!(formatter, "did not answer in time"),
        }
    }
}

/// The address the health check asks: the settings' host and port, with an unspecified host
/// (`0.0.0.0` or `::`, which the server listens on but no one connects to) replaced by the
/// loopback address of the same family.
pub fn healthcheck_address(settings: &Settings) -> SocketAddr {
    let host = match settings.host {
        IpAddr::V4(host) if host.is_unspecified() => IpAddr::V4(Ipv4Addr::LOCALHOST),
        IpAddr::V6(host) if host.is_unspecified() => IpAddr::V6(Ipv6Addr::LOCALHOST),
        host => host,
    };
    SocketAddr::new(host, settings.port)
}

/// Sends `GET /api/health` to `address` and reads the status line: `Ok` on 200, otherwise why not.
pub async fn check_health(
    address: SocketAddr,
    timeout: Duration,
) -> Result<(), HealthcheckProblem> {
    match tokio::time::timeout(timeout, health_status(address)).await {
        Ok(Ok(200)) => Ok(()),
        Ok(Ok(status)) => Err(HealthcheckProblem::Status(status)),
        Ok(Err(problem)) => Err(problem),
        Err(_elapsed) => Err(HealthcheckProblem::TimedOut),
    }
}

/// The status code of the server's health answer.
async fn health_status(address: SocketAddr) -> Result<u16, HealthcheckProblem> {
    let mut stream = TcpStream::connect(address)
        .await
        .map_err(|_| HealthcheckProblem::NoAnswer)?;
    let request =
        format!("GET {HEALTH_PATH} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n");
    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|_| HealthcheckProblem::NoAnswer)?;
    let mut answer = Vec::new();
    let mut chunk = [0_u8; 256];
    while !answer.windows(2).any(|pair| pair == b"\r\n") && answer.len() < STATUS_LINE_LIMIT {
        let read_count = stream
            .read(&mut chunk)
            .await
            .map_err(|_| HealthcheckProblem::NoAnswer)?;
        if read_count == 0 {
            break;
        }
        answer.extend_from_slice(&chunk[..read_count]);
    }
    status_code(&answer).ok_or(HealthcheckProblem::NoAnswer)
}

/// The status code of an HTTP/1 answer's status line (`HTTP/1.1 200 OK`), when it has one.
fn status_code(answer: &[u8]) -> Option<u16> {
    let line_end = answer.windows(2).position(|pair| pair == b"\r\n")?;
    let status_line = std::str::from_utf8(&answer[..line_end]).ok()?;
    let mut parts = status_line.split(' ');
    let version = parts.next()?;
    if !version.starts_with("HTTP/1.") {
        return None;
    }
    let status = parts.next()?;
    if status.len() != 3 {
        return None;
    }
    status.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: SV-02.5
    #[test]
    fn the_status_code_comes_from_an_http_status_line_only() {
        assert_eq!(status_code(b"HTTP/1.1 200 OK\r\n"), Some(200));
        assert_eq!(
            status_code(b"HTTP/1.0 503 Service Unavailable\r\nx: y\r\n"),
            Some(503)
        );
        assert_eq!(status_code(b"HTTP/1.1 200 OK"), None);
        assert_eq!(status_code(b"SSH-2.0-OpenSSH\r\n"), None);
        assert_eq!(status_code(b"HTTP/1.1 20 OK\r\n"), None);
        assert_eq!(status_code(b""), None);
    }
}
