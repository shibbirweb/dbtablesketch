# Part 2: SV-01 to SV-04 and D3

## Goal

`docs/plans/acceptance/07-platform.md` has SV-01 (Rust server), SV-02 (Docker image), SV-03 (first-run setup) and SV-04 (email and password accounts, sessions) with numbered, testable Phase 1b criteria, and every row of D3 in `docs/plans/04-decisions.md` has a decision or a named later phase.

## Read first

- `README.md` (rules, D1 to D8) and the Handoff.
- `docs/plans/acceptance/07-platform.md`: the file's first 10 lines and `## CR-04` (the style part 1 used), and where `## SV-` sections would go (after the PF, TH sections? keep ID order within the file: grep `^## `).
- `docs/plans/acceptance/README.md` lines 95 to 125 (status values, the status table's first rows; part 1's D7: add your rows and update the counts line).
- `docs/plans/02-feature-inventory.md` lines 630 to 650 (SV-01 to SV-09) and lines 540 to 550 (AC-01, AC-02: part 4 writes them; SV-04 is the server side of the same accounts, so keep the line between them clear).
- `docs/plans/04-decisions.md` lines 47 to 90 (D3), D10 (grep `Server mode`, the deployment lines) and D17 if present (grep `## D17`).
- `docs/plans/10-architecture.md` lines 10 to 53 (research on Axum), 100 to 122 (server patterns) and 207 to 242 (the server's folders).
- `docs/plans/11-ui-architecture.md` lines 70 to 90 (routes: `/login`, `/setup`, `/settings/...`; server mode answers unknown non-API paths with `index.html`).
- `docs/plans/08-releases.md` lines 100 to 125 (`release.yml`, `docker.yml`, Docker tags) and 130 to 145 (the update check, for the boundary with SV-08 in part 3).

## Known facts

- (2026-12-12, adviser) No server code exists yet: no `crates/dbtablesketch-server`, no Dockerfile, no `docker.yml`. The app build (`apps/web`) is static (`PUBLIC_APP_MODE=static`); server mode builds it with `PUBLIC_APP_MODE=server` and embeds it (`assets.rs`, rust-embed).
- (2026-12-12, adviser) The owner, 2026-12-12: Self-host means the Docker image with every feature; the landing page gets its Self-host button when the image ships (part 6 writes that criterion). WS-05.2 (Install with AI prompt) also waits for the image.
- (2026-12-12, adviser) D3's rows and their phase: HTTP framework (Axum on Tokio), database access and migrations (SQLx), auth (argon2, session cookies; `openidconnect` for SSO), serving the frontend (rust-embed), SQL DDL parsing (decided by spike #306), real-time (yrs, Phase 3, SPIKE-05), API docs (utoipa, Phase 4, AP-11), image and PDF export (browser for images; server PDF, later). AGENTS.md (Architecture) already names Axum and sqlx for the server; D6 (part 3) decides the databases.
- (2026-12-12, adviser) All features free (AGENTS.md): sign-up is open or closed by an instance setting (SV-05, part 3), never gated by a plan. Security basics that a test can prove belong in SV-04: password hashing with argon2id, session cookie flags (`HttpOnly`, `SameSite=Lax`, `Secure` behind HTTPS), sign-in rate limiting, no user enumeration in error messages, CSRF protection for cookie-authenticated writes.

## Code

Files: `docs/plans/acceptance/07-platform.md`, `docs/plans/acceptance/README.md` (status rows for SV-01 to SV-04, counts line), `docs/plans/04-decisions.md` (D3), any plan doc a decision here changes (`10-architecture.md`), this plan's README.

1. D3: for each row, decide (the candidate, unless the plan docs give a reason against it) or name the phase that decides it. Write a `Status:` line that replaces the current one, listing what is decided on 2026-12-12 and what waits for which phase, and add the session approach (for example a `sessions` table through SQLx with an opaque random token in the cookie, or a crate such as `tower-sessions`; pick one and give the reason). Keep the spike #306 paragraph as it is.
2. `## SV-01 Rust server`, `Phase 1b.` with a plan link (`10-architecture.md`, D3, D10), criteria covering: one binary serves the embedded app and the API on one port (configurable by environment and command line); unknown non-API paths answer the app's `index.html`, `/api/...` unknown paths a JSON 404; a health endpoint for Docker; configuration from environment and a file with documented defaults; graceful shutdown on SIGTERM; structured logs; the binary starts with no configuration and a fresh data folder. Each a test can run against the real router (`tests/`, real router, test `AppState`).
3. `## SV-02 Docker image`, criteria covering: `ghcr.io/shibbirweb/dbtablesketch` built by `docker.yml` on every pull request and `develop` push, published only from a release with the tags in `08-releases.md`; runs as a non-root user; one volume for data; the container's health check uses SV-01's endpoint; `docker run` with one port and one volume gives a working editor with every Phase 1b feature (a CI smoke test); images for `linux/amd64` and `linux/arm64`; a size ceiling if you can justify one (or leave size out and say why).
4. `## SV-03 First-run setup`, criteria covering: with no users, every page redirects to `/setup`; `/setup` creates the instance admin (name, email, password) and signs them in; once an admin exists `/setup` answers 404 or redirects; two setup requests at once create one admin; optional setup token from the environment for instances exposed before setup (decide whether to require it; record it).
5. `## SV-04 Email and password accounts, sessions`, the server side: sign in and sign out; passwords hashed with argon2id and never logged or returned; sessions survive a server restart; session expiry and "sign out everywhere" if you take it (decide); the security points in Known facts, each its own criterion; sign-up itself is AC-01 (part 4) and the sign-up toggle SV-05 (part 3), so say so in a line rather than writing their criteria here.
6. Add the four status rows (`Phase 1b`, `Not started`) and update the counts line, as part 1 did. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `07-platform.md` has SV-01 to SV-04 with unticked, numbered criteria, D3 has a Status line for every row, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs.

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
