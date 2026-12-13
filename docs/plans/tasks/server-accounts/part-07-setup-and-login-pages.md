# Part 7: The setup and login pages (SV-03.2, SV-04.1)

## Goal

The app's `/setup` (name, email, password, and the setup token when the server asks for one) and `/login` (email, password, `next` followed only when it is a path on this server) pages in the server build, built from the app's existing form components, tested with Playwright on part 1's harness: setup creates the admin, signs them in and opens `/` (SV-03.2, D3); sign-in opens the page asked for and `next=https://example.com` and `next=//example.com` open `/` (SV-04.1); the page halves of SV-03.4 and SV-03.6. The CHANGELOG line, the pull request description and ready.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-03.2, SV-04.1 (and the page halves of SV-03.4, SV-03.6) only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Routes `apps/web/src/routes/setup/` and `login/` (`11-ui-architecture.md`, Folder structure), rendered only in the server build (`isServerMode`, part 1); a small auth API client in `apps/web/src/lib/`; the server already redirects page paths (parts 4 and SV-01). The app learns whether the setup token is needed from the server (an endpoint or a field part 4 adds, recorded). Copy text is plain and short; no other product named. CHANGELOG under `## [Unreleased]`: one line for self-hosters, only what works.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.2, SV-04.1 (and the page halves of SV-03.4, SV-03.6) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
