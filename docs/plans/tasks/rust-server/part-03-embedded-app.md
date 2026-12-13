# Part 3: the embedded app (SV-01.1, SV-01.2, SV-01.3)

## Goal

The app's static build served from the binary: `GET /` answers `index.html` (200, `text/html`), an unknown page path (`/d/some-id`, `/settings/account`) answers `index.html` too, a missing file under `/_app/` answers 404 and never `index.html` (SV-01.2, page half), files carry their content type (`.wasm` as `application/wasm`, `.js` as `text/javascript`), `/_app/immutable/` files `Cache-Control: public, max-age=31536000, immutable`, `index.html` `Cache-Control: no-cache`, and gzip or brotli when `Accept-Encoding` asks (SV-01.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `docs/plans/04-decisions.md`, D3's row "Serving frontend" and D10's "GitHub Pages hosting details" bullets only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.1 to SV-01.3 only.
4. `crates/dbtablesketch-server/src/` (`lib.rs`, `routes.rs`, `state.rs`).

## Known facts

1. Detailed by the adviser just before this part starts. Outline: rust-embed (exact version) behind an assets port (`AppAssets` in `AppState`), so router tests serve a small fixture build (`tests/fixtures/app-build/`: `index.html`, a `_app/immutable/` script and a `.wasm`) and the binary embeds `apps/web/build`. The rust job does not build the app on its three operating systems, so the embedded folder may be missing at compile time (rust-embed's `allow_missing`); what the binary does with no embedded app is a decision to record (for example app paths answer 503 with a plain message and the startup log warns), and SV-02's Docker build always builds the app first. Compression through tower-http (`gzip` and `br`) or precompressed files; the static build's base path in server mode is `/` (check `apps/web`'s `paths.base` setting and how it is chosen, and record what the server build needs).

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.1 (app), SV-01.2 (pages and `/_app/`) and SV-01.3 tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- `/api/` paths never answer `index.html`; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the assets port, what a binary without an app build does, the base path).
