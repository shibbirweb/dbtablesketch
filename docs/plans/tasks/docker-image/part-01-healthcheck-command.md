# Part 1: the healthcheck command

## Goal

`dbtablesketch healthcheck` asks the running server's `GET /api/health` and exits 0 on 200 and 1 otherwise (no answer, a refused connection, a timeout, any other status), with no shell, no `curl` and no other tool, so the image's `HEALTHCHECK` can run it in a shell-less image (the binary half of SV-02.5).

## Read first

1. This plan's README (Rules, Decisions D2).
2. `docs/plans/acceptance/07-platform.md`, SV-02.5.
3. `crates/dbtablesketch-server/src/main.rs` lines 30 to 80 (the command dispatch: `ServerCommand::Serve`, `ResetPassword`, the log subscriber per command, the exit codes).
4. `crates/dbtablesketch-server/src/config.rs`: `CommandLineSubcommand` (lines 365 to 380), `ServerCommand` and `ResetPasswordArguments`, where the subcommand becomes a `ServerCommand`, and `Settings.host`, `Settings.port`.
5. `crates/dbtablesketch-server/src/features/health/{handlers.rs, routes.rs}` (what `/api/health` answers).
6. `crates/dbtablesketch-server/tests/binary.rs` lines 1 to 120 (how a test starts the binary on a free port and waits for it) and `tests/reset_password.rs` lines 1 to 60 (a subcommand's test).

## Known facts

1. Checked 2026-12-16 on `ee88ae6a`: the subcommands are clap's (`CommandLineSubcommand::ResetPassword`), every setting flag is `global = true` (server-accounts D19), so `dbtablesketch healthcheck --port 9000` and `DBTABLESKETCH_PORT=9000 dbtablesketch healthcheck` both work; the settings are read the same way as for the server.
2. The address: the settings' host and port; a host of `0.0.0.0` (the image's, SV-02.4) or `::` is asked on the loopback address of the same family (`127.0.0.1`, `::1`), since an unspecified address is not one to connect to.
3. No new HTTP client crate: one `GET /api/health HTTP/1.1` with `Host` and `Connection: close` over `tokio::net::TcpStream`, reading the status line, inside a timeout (5 seconds, recorded; Docker's own `--timeout` is the outer bound), is enough and keeps the binary and the license list as they are. The health check never opens the database, never runs migrations and never needs setup (`/api/health` is open before setup).
4. Output: nothing on success; on failure one line on stderr naming why (`dbtablesketch: the server at 127.0.0.1:8080 did not answer`, `... answered 503`), exit code 1. Logs go to stderr for this command, as `reset-password`'s do.
5. A server that is up but not set up yet answers 200 on `/api/health` (SV-01.11), so a fresh container is healthy before setup, which part 3's "healthy within 30 seconds" needs.

## Code

Files: `crates/dbtablesketch-server/src/config.rs` (`CommandLineSubcommand::Healthcheck` with its `--help` line: "Check that the server at the configured address answers its health endpoint; exits 0 when it does, 1 otherwise."; `ServerCommand::Healthcheck`), new `crates/dbtablesketch-server/src/healthcheck.rs` (or under `features/health/`, recorded), `src/lib.rs`, `src/main.rs`, new `tests/healthcheck.rs`, `scripts/ci/server-tests-on-both-databases.ts` (`healthcheck` in `otherTestFiles` if it opens no database, else `databaseTestFiles`), this plan's README.

1. `pub async fn check_health(address: SocketAddr, timeout: Duration) -> Result<(), HealthcheckProblem>` (`HealthcheckProblem { NoAnswer, Status(u16), TimedOut }` with a `Display` for fact 4), and `pub fn healthcheck_address(settings: &Settings) -> SocketAddr` (fact 2).
2. `main.rs`: `ServerCommand::Healthcheck` logs to stderr, runs `check_health(healthcheck_address(&settings), HEALTHCHECK_TIMEOUT)` and maps it to `ExitCode::SUCCESS` or `ExitCode::FAILURE`.
3. `tests/healthcheck.rs` (`// AC: SV-02.5` above each): the binary started on a free port, then `dbtablesketch healthcheck --port <port>` exits 0 and prints nothing on stdout; with nothing listening on a free port it exits 1 with one stderr line; a tiny `tokio` listener answering `HTTP/1.1 503` gives exit 1 naming 503; a listener that never answers gives exit 1 within the timeout; `healthcheck_address` turns `0.0.0.0` into `127.0.0.1`. `--help` lists the subcommand.

## Steps

1. `git pull` on `feat/docker-image`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-02.5 binary tests pass in CI on Linux, macOS and Windows and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
