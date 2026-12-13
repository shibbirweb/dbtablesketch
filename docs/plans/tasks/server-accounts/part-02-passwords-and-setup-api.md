# Part 2: Passwords and the setup API (SV-03.3, SV-03.5, SV-04.10, SV-04.6)

## Goal

The password rule (12 to 128 characters, nothing else, 422 `password_length`, SV-04.10), argon2id hashing at least `m=19456, t=2, p=1` stored as a PHC string (SV-04.6, the stored value), the users repository, and `POST /api/setup` with name, email and password creating the instance admin: 201, 422 with field errors for an invalid email, an empty name or a bad password and no user created (SV-03.3), and two requests at the same time giving one 201 and one 409 with one user stored (SV-03.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-03.3, SV-03.5, SV-04.6 (the stored hash), SV-04.10 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The ports (D4): `PasswordHasher` (`hash`, `verify`; the argon2 adapter and a counting fake that part 3's SV-04.3 test needs), `Clock` (`now`; system and fake), `UserRepository` (create the first user only when none exists, atomically: a single `INSERT ... SELECT ... WHERE NOT EXISTS` on the one writer connection, or a transaction, so SV-03.5 holds; find by email, matched without regard to case or surrounding spaces). A migration adds what SV-03 needs (`name`), never editing `0001_users.sql`. Roles: `admin` now, `member` later; ids as UUID v7 text. The setup response body for 201 and the session cookie come with part 3 (setup signs the admin in); here 201 answers the user (id, name, email, role).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.3, SV-03.5, SV-04.6 (the stored hash), SV-04.10 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
