# Part 2: PostgreSQL over TLS

## Goal

A hosted PostgreSQL can hold the server's data.

## Read first

1. This plan's README and part 1's Handoff.
2. SV-07 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. `docs/wiki/self-hosting/database.md`.
4. The files the Code section names.

## Known facts

- `sqlx` 0.9.1 in `crates/dbtablesketch-server/Cargo.toml` has no TLS feature; `crates/dbtablesketch-server/src/infrastructure/db/postgres.rs` builds `PgConnectOptions` from the address, which reads `sslmode` and `sslrootcert`.
- The Linux binaries are static (musl), so rustls fits and OpenSSL does not. The image has no shell; whether it has root certificates has to be looked up.
- Part 1 was reviewed and nothing is open from it. `core.wasm` has 1,886 bytes left, and part 2 should not touch it.
- The server's image size is in CI's `docker image` job: write it before and after TLS in Handoff.
- Prefer the root certificates built into the binary, as the part file says, and check their crates' licenses against the repository's license check before you add them.
- `cargo` and `bun run check` do not fit in memory together: run them one after the other, then `cargo clean`.
- Begin with the check runs of the branch's newest commit (the handover after `5fd2da9a`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-server/src/infrastructure/db/postgres.rs`, `crates/dbtablesketch-server/tests/`, `.github/workflows/ci.yml` only if a step is needed, `docs/wiki/self-hosting/database.md`.

1. **The feature**: read sqlx's own documentation for the names and which root certificates each one takes; the crates' licenses have to fit AGPL-3.0. Prefer the certificates built into the binary, so the image and the static files work alike.
2. **`sslmode`**: what each value does, and what happens without one (sqlx's default tries TLS first). A local database without TLS has to go on working.
3. **A certificate of one's own** by `sslrootcert`.
4. **The test** in CI against PostgreSQL with a certificate made in the test: `require` connects, `verify-full` with the right one connects and with a wrong one is refused with a message that names the reason and not the password.

## Steps

1. `git pull` on `feat/before-the-beta`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `sslmode=require` and `verify-full` have tests in CI.
- The binary's growth is in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every release target still builds, Windows and ARM too.
- Tick this part in README Status and rewrite README Handoff.
