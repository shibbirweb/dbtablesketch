# Part 3: the embedded app (SV-01.1, SV-01.2, SV-01.3)

## Goal

The app's static build served from the binary: `GET /` answers `index.html` (200, `text/html`), an unknown page path (`/d/some-id`, `/settings/account`) answers `index.html` too, a missing file under `/_app/` answers 404 and never `index.html` (SV-01.2, page half), files carry their content type (`.wasm` as `application/wasm`, `.js` as `text/javascript`), `/_app/immutable/` files `Cache-Control: public, max-age=31536000, immutable`, `index.html` `Cache-Control: no-cache`, and gzip or brotli when `Accept-Encoding` asks (SV-01.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `docs/plans/04-decisions.md`, D3's row "Serving frontend" and D10's "GitHub Pages hosting details" bullets only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.1 to SV-01.3 only.
4. `crates/dbtablesketch-server/src/` (`lib.rs`, `routes.rs`, `state.rs`).

## Known facts

1. Part 2 left `AppState {}` (no fields), `routes::app_routes()` nesting `api_routes()` at `/api` with a plain 404 fallback `unknown_page` for every other path, and `build_router(state)` ending with `with_common_layers` (it must stay the last call, so its headers and request lines cover the app's files too). Replace `unknown_page` with the app.
2. The assets port: `pub trait AppAssets: Send + Sync { fn file(&self, path: &str) -> Option<AppFile>; }` with `AppFile { bytes: Cow<'static, [u8]> }` (or what rust-embed's `EmbeddedFile` gives), held in `AppState` as `assets: Arc<dyn AppAssets>`. Two implementations, both rust-embed (exact version, Rules): the binary's `EmbeddedApp` over `apps/web/build` (`#[folder = "$CARGO_MANIFEST_DIR/../../apps/web/build"]`) and the tests' fixture build `tests/fixtures/app-build/` (`index.html`, `_app/immutable/entry/start.abc123.js`, `_app/immutable/assets/core_bg.abc123.wasm`, `favicon.svg`; each over 1 KiB of text so compression applies). rust-embed reads the folder at compile time in release and from disk in debug builds; with `#[allow_missing = true]` a build without the app compiles (the rust job on three operating systems never builds the app).
3. A binary built without the app (no `index.html` in `EmbeddedApp`): page paths answer 503 with a short plain text message ("This server was built without the app: build apps/web first."), `/api/` works as usual, and part 5's startup logs a warning. Record it as a Decision; SV-02's Docker build always builds the app first with an empty base path.
4. The app's base path is `PUBLIC_BASE_PATH` (empty by default) in `apps/web/vite.config.ts`, with `adapter-static`'s `fallback: "index.html"` and absolute asset paths, so a plain `bun run build` in `apps/web` is the server's build, served from `/`. No app change is needed here.
5. Paths (SV-01.2): `/api/...` never reaches the app (part 2's nest); a path under `/_app/` is served if the file exists, else 404 (plain text, never `index.html`); any other path serves its file when one exists (`/favicon.svg`, `/robots.txt`) and `index.html` otherwise (`/`, `/d/some-id`, `/settings/account`), with 200. Only `GET` and `HEAD` (axum's `get` answers `HEAD` too); other methods on page paths answer 405. Part 4 adds the "no user yet" redirect in front of `index.html`, so keep that decision in one function (for example `serve_page(state, path)`).
6. Content types (SV-01.3) from a small table in `assets.rs`, not a crate: `.html` `text/html; charset=utf-8`, `.js` `text/javascript`, `.css` `text/css`, `.wasm` `application/wasm`, `.json` `application/json`, `.svg` `image/svg+xml`, `.png` `image/png`, `.ico` `image/x-icon`, `.woff2` `font/woff2`, `.webmanifest` `application/manifest+json`, `.txt` `text/plain; charset=utf-8`, else `application/octet-stream`. Cache: `/_app/immutable/...` gets `public, max-age=31536000, immutable`; `index.html` (served for any page path) and every other file `no-cache`.
7. Compression: tower-http's `CompressionLayer` with `gzip` and `br` (features `compression-gzip`, `compression-br`, exact versions), inside `with_common_layers` or on the app routes only (recorded). It adds `Vary: Accept-Encoding` and skips small bodies and images by its default predicate; the tests check `Content-Encoding: gzip` for `Accept-Encoding: gzip`, `br` for `br`, and none without the header, on the `.wasm` and `.js` fixtures.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `src/assets.rs`, `src/state.rs`, `src/routes.rs`, `src/lib.rs`, `tests/fixtures/app-build/...`, `tests/app.rs` (and a shared `tests/common/mod.rs` if part 2's helpers are reused), `Cargo.lock`, this plan's README.

1. `assets.rs`: the port (fact 2), `EmbeddedApp`, `content_type_for(path)`, `cache_control_for(path)`.
2. `state.rs`: `AppState { assets: Arc<dyn AppAssets> }` and `AppState::with_embedded_app()` for `main`; tests build it with the fixture.
3. `routes.rs`: the page handler (fact 5) and the 503 without an app (fact 3).
4. `tests/app.rs`, each with `// AC:` above it: `SV-01.1` `GET /` answers the fixture's `index.html`, 200, `text/html`; `SV-01.2` `/d/some-id` and `/settings/account` answer `index.html` with 200, `/_app/immutable/missing.js` answers 404 and not `index.html`, `/api/missing` still answers the JSON 404; `SV-01.3` content types for `.wasm` and `.js`, the two cache headers, gzip, br and none; plus the 503 without an app (named for its Decision, no criterion).

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.1 (app), SV-01.2 (pages and `/_app/`) and SV-01.3 tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- `/api/` paths never answer `index.html`; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the assets port, what a binary without an app build does, the base path).
