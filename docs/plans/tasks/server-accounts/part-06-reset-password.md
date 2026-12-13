# Part 6: reset-password (SV-04.15)

## Goal

`dbtablesketch reset-password --email <email>` asks for the new password twice on the terminal (or reads one line from standard input with `--password-stdin`), applies SV-04.10, stores the new argon2id hash, deletes that user's sessions and exits 0; an unknown email exits non-zero with a message naming it; a test runs the real binary on a SQLite file with `--password-stdin`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 5 left).
2. `docs/plans/acceptance/07-platform.md`, SV-04.10 and SV-04.15 only; `docs/plans/04-decisions.md`, D6's Email bullet (the operator resets a forgotten password).
3. `crates/dbtablesketch-server/src/`: `main.rs`, `config.rs` (`CommandLine`, `load_settings`, `command()`), `features/auth/password.rs` (`password_field_error`), `features/accounts/repository.rs`, `features/auth/repository.rs` (`SessionRepository::delete_user_sessions`), `infrastructure/db/sqlite.rs`.
4. `crates/dbtablesketch-server/tests/binary.rs` (how the real binary is started and its output read) and `tests/settings.rs` (SV-01.7's checks of `--help` and the example file).

## Known facts

1. `dbtablesketch` alone still starts the server; `dbtablesketch reset-password --email <email> [--password-stdin]` is a clap subcommand that reads the same settings (flags, variables, file, defaults: the data folder and database URL decide which database) and never listens. SV-01.7's checks cover settings, not subcommand flags; keep them passing (they read `SETTING_DEFINITIONS`), and make `--help` list the subcommand. Record how the subcommand fits `CommandLine` and `load_settings` (for example `load_settings` returns the settings plus the chosen command).
2. The new password: with `--password-stdin`, one line from standard input (the trailing `\n` or `\r\n` removed, nothing else trimmed); otherwise, when standard input is a terminal, ask "New password: " and "Repeat the new password: " without echo (`rpassword`, exact, or what the part finds smaller, recorded), and stop with "The passwords do not match." when they differ; when standard input is not a terminal and the flag is missing, stop with a message saying to pass `--password-stdin`. Apply `password_field_error` (SV-04.10) and print its message on failure. The password is never printed, logged or kept after hashing.
3. Applying it: open the database as the server does (`open_sqlite_database`, which also runs migrations), find the user by email (trimmed, case-insensitive, as sign-in), hash with `Argon2PasswordHasher`, store it (a new `UserRepository::set_password_hash(user_id, hash, now)` that also sets `updated_at`), delete that user's sessions, print "Reset the password of <email> and signed out its sessions." and exit 0. An unknown email prints "No user has the email <email>." to standard error and exits 1; a bad password or a database error exits 1; settings and usage errors keep exit 2.
4. Tests (`tests/reset_password.rs`, `// AC:` above each), the real binary on a fresh SQLite folder: create the admin and a session through the library (`open_sqlite_database`, `SetupService` or the users repository, `SessionService::start_session`) so the test needs no listener; run `reset-password --email <EMAIL in other case> --password-stdin` with a valid new password on standard input: exit 0, the stored hash verifies the new password and not the old one, the user has no sessions left; an unknown email exits non-zero naming it; an 11-character password exits non-zero with the length message and changes nothing; the output never holds either password (SV-04.6's rule). Passwords built at run time (D8).

## Code

Files: `crates/dbtablesketch-server/Cargo.toml` (if a crate is added), `src/main.rs`, `src/config.rs`, `src/features/accounts/{mod.rs, repository.rs}`, a small `src/features/accounts/reset_password.rs` (the command's rules, no terminal code) or similar, `src/infrastructure/db/sqlite.rs`, `tests/common/mod.rs` (the fake repository gains the new method), `tests/reset_password.rs`, `tests/settings.rs` if `--help` changes what it reads, `Cargo.lock`, this plan's README.

1. The subcommand and its settings (fact 1).
2. Reading the password (fact 2) in `main.rs` or a small module; the rules (fact 3) in the accounts feature.
3. The tests (fact 4).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.15 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
