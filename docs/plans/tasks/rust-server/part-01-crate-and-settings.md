# Part 1: the server crate and its settings (SV-01.5, SV-01.6, SV-01.7)

## Goal

`crates/dbtablesketch-server` exists as a library plus a `dbtablesketch` binary, with its dependencies pinned exactly. Its settings come from the command line, then `DBTABLESKETCH_...` environment variables, then a TOML file, then defaults (SV-01.5); an unknown key in the file or an invalid value stops the binary with a non-zero exit code and a message naming the setting (SV-01.6); every setting is documented with its environment variable and default in `dbtablesketch --help` and in `config.example.toml`, and a test checks both against the settings, so a new one cannot be left out (SV-01.7). Nothing listens yet (part 5).

## Read first

1. This plan's README (Rules, Decisions D2, D3, Handoff).
2. `docs/plans/10-architecture.md`, the sections "Server patterns" and "Rust server: `crates/dbtablesketch-server/`" only.
3. `docs/plans/04-decisions.md`, D3's table row "Command line, settings and logs" and D6's "Configuration" bullet only.
4. `docs/plans/acceptance/07-platform.md`, SV-01.5 to SV-01.7, SV-01.10's environment variables and SV-02.4's `DBTABLESKETCH_DATA_DIR` only.
5. `Cargo.toml` (workspace, lints), `crates/dbtablesketch-core/Cargo.toml` (how a member crate takes the workspace's package fields and lints).
6. `scripts/ci/crate-licenses.ts` (what it checks), `.github/workflows/ci.yml`, the `rust` job only.

## Known facts

1. The settings in SV-01 (with D2, D3): `host` (default `127.0.0.1`), `port` (default `8080`, 1 to 65535), `data_dir` (default `data`, D2), `database_url` (no default: not set means `dbtablesketch.sqlite3` in the data folder; only `sqlite://` accepted until SV-07, D3), `log_format` (`text` or `json`, default `text`), `log_level` (default `info`; the `tracing` level names). Plus `config` (`--config`, `DBTABLESKETCH_CONFIG`), the file path itself, which is not a key inside the file. Each has a flag (`--host`, `--data-dir`, ...), a variable (`DBTABLESKETCH_HOST`, `DBTABLESKETCH_DATA_DIR`, ...) and a file key (`host`, `data_dir`, ...).
2. Order: flag, then variable, then file, then default. clap's `env` attribute gives flag-then-variable in one step; the file comes under both, so clap's own `default_value` cannot be used (it would hide the file). Parse clap into a struct of `Option`s, read the file (when given) into a `#[serde(deny_unknown_fields)]` struct of `Option`s, and merge field by field with the defaults written once (for example a `SettingDefaults` constant the help text and the example file test read too).
3. SV-01.6's message names the setting the way the person set it: the file key for the file (`port in dbtablesketch.toml: 70000 is not a port (1 to 65535)`, an unknown key `colour is not a setting`), the flag or variable otherwise (clap's own error already names the flag; a variable with a bad value names the variable). Exit code: clap's usage errors exit 2; use 2 for every settings error, recorded.
4. SV-01.7: the help shows each setting's variable and default (clap's `[env: ...]` comes from the `env` attribute; add the default to each argument's help text from the same constant). The test reads `Settings::command()` (clap's `CommandFactory`) for the list of arguments and checks: each non-`config` argument has an `env` named `DBTABLESKETCH_<KEY>`, its rendered help names that default, and `config.example.toml` has the key (commented out, with the variable and default in the comment above it, so the example file changes nothing when copied); and the example file names no key that is not an argument.
5. SV-01.5's test sets the port in all four places (flag, variable, file, default) and removes them one by one, checking 8080 last. Environment variables are process-wide and Rust tests run in parallel: pass the environment into the loader as a map (`load_settings(arguments, environment)`, with `main` passing `std::env::vars()`), never `std::env::set_var` in tests (it is `unsafe` in edition 2024, and the workspace forbids `unsafe_code`). clap reads variables from the process; to keep it testable, read flags with clap only (no `env` attribute at parse time) and the variables from the map yourself, while the help still shows `[env: ...]` (for example `Arg::env` for display with parsing done from the map, or the variable named in the help text; pick one, record it).
6. Dependencies, exact versions (Rules), the newest each when added: `clap` (derive), `serde` (derive), `toml`, and what the binary test needs. Later parts add axum, tokio, tower-http, sqlx, rust-embed, tracing. The crate takes `version.workspace = true` and the workspace lints (`missing_docs` warns: document public items).
7. The binary is named `dbtablesketch` (`[[bin]] name = "dbtablesketch"`, `src/main.rs`), so `cargo run -p dbtablesketch-server -- --help` and tests' `env!("CARGO_BIN_EXE_dbtablesketch")` work. Until part 5 `main` loads the settings, prints the error and exits 2 on a bad one, and otherwise exits 0 without listening.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `src/lib.rs`, `src/main.rs`, `src/config.rs`, `config.example.toml`, `tests/settings.rs`, `Cargo.lock`, this plan's README.

1. `config.rs`:

   ```rust
   pub struct Settings { pub host: IpAddr, pub port: u16, pub data_dir: PathBuf, pub database_url: Option<String>, pub log_format: LogFormat, pub log_level: LogLevel }
   #[derive(clap::Parser)] struct CommandLine { #[arg(long)] host: Option<String>, ..., #[arg(long)] config: Option<PathBuf> }
   #[derive(serde::Deserialize)] #[serde(deny_unknown_fields)] struct SettingsFile { host: Option<String>, ... }
   pub enum SettingsError { Usage(clap::Error), File { path, reason }, Invalid { setting: String, value: String, reason: String } }
   pub fn load_settings(arguments: impl IntoIterator<Item = OsString>, environment: &HashMap<String, String>) -> Result<Settings, SettingsError>;
   pub fn command() -> clap::Command; // for --help and the SV-01.7 test
   ```

   Validate every value after the merge (the port range, the log names, `database_url` starting with `sqlite://`), naming where it came from (fact 3).
2. `main.rs`: `load_settings(std::env::args_os(), &std::env::vars().collect())`; on `Usage` let clap print and exit (it handles `--help` and `--version`); on any other error print `dbtablesketch: <message>` to stderr and exit 2.
3. `config.example.toml`: one commented block per setting (fact 4), ordered as `--help` lists them.
4. `tests/settings.rs`: `SV-01.5` (the four places, one by one), `SV-01.6` (a file with an unknown key; `port = 70000` in the file; `DBTABLESKETCH_PORT=70000`; `--port 70000`; each names its setting; one more test runs the real binary with `--port 70000` and checks exit code 2 and the message), `SV-01.7` (fact 4). Each with `// AC: SV-01.x` above it.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; `cargo fmt --all --check`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, `bun scripts/acceptance.ts` (the SV-01.5 to SV-01.7 tests counted), then `cargo clean`.
3. Commit (`feat:[#263] ...`, `test:[#263] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke (the rust job runs on Linux, macOS and Windows).

## Done when

- When the SV-01.5, SV-01.6 and SV-01.7 tests pass in CI on all three operating systems, `crate-licenses.ts` passes, and every check on the head commit passes.

## Review before ending

- Every dependency pinned with `=`; no `unsafe`, no `set_var`; `dbtablesketch-core` untouched; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the settings' names and defaults, how the environment reaches the loader, the exit code, the dependency versions, what part 2 builds on).
