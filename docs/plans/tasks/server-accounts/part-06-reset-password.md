# Part 6: reset-password (SV-04.15)

## Goal

`dbtablesketch reset-password --email <email>` asks for the new password twice on the terminal (or reads one line from standard input with `--password-stdin`), applies SV-04.10, stores the new argon2id hash, deletes that user's sessions and exits 0; an unknown email exits non-zero with a message naming it; a test runs the real binary on a SQLite file with `--password-stdin`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-04.15 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. A clap subcommand next to the server's default run (SV-01's `main.rs` and `config.rs`; `dbtablesketch` alone still serves), reading the same settings (data folder, database URL) and opening the database without listening. Terminal input without echo needs a small crate (for example `rpassword`, exact) or reading standard input when it is not a terminal; record the choice.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.15 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
