# Acceptance: Platform (CR, PF, TH, SV, TP)

Plan: [02-feature-inventory.md](../02-feature-inventory.md) section 30,
core: [09-core-interface.md](../09-core-interface.md), data:
[06-data-model.md](../06-data-model.md), UI:
[11-ui-architecture.md](../11-ui-architecture.md), decisions D11 and D12 in
[04-decisions.md](../04-decisions.md). Rules: [README.md](README.md).

## CR-01 Core protocol package

Phase 0.

- [x] CR-01.1 `packages/core-protocol` exports types for the envelope, every request, response, operation and event in `09-core-interface.md`. (#319)
- [x] CR-01.2 A conformance harness drives a core only through messages and passes against a stub core that answers `hello`. (#319)

## CR-02 Temporary TypeScript core

Phase 1.

- [x] CR-02.1 The TypeScript core runs in a Web Worker and implements every request the Phase 1 UI uses: session, `apply` with every Phase 1 operation, undo and redo, viewport and index, search, import, export, validation, clipboard.
- [x] CR-02.2 The main thread never blocks for more than 50 ms while the core imports a 1 MB SQL file.
- [x] CR-02.3 The UI never reads or changes the document directly (a lint rule forbids importing the core's internals outside `lib/core`).
- [x] CR-02.4 When the worker crashes, the app restarts it, restores the diagram from the recovery draft and tells the user the work is restored and the undo history was lost.

## CR-03 Rust core crate

Phase 1b. Plan: [09-core-interface.md](../09-core-interface.md), crates in [10-architecture.md](../10-architecture.md#folder-structure), decisions D3 and D4 in [04-decisions.md](../04-decisions.md). The TypeScript core (CR-02) is the reference the Rust core must equal.

- [ ] CR-03.1 `dbtablesketch-core` reads every fixture in `packages/file-format/fixtures/valid/` and writes it back equal to the fixture as a JSON value.
- [ ] CR-03.2 Its upgrade steps open every fixture in `packages/file-format/fixtures/upgrade/` (version 0 onward) to the same document as the TypeScript core's upgrade (CR-06.2), and the fixtures in `packages/file-format/fixtures/newer/` are reported as read-only (CR-06.3).
- [ ] CR-03.3 The conformance suite (CR-05) passes against the native Rust core, driven only through messages by a test harness in CI, with no check skipped: every Phase 1 operation, its undo and redo give the same document as the TypeScript core.
- [ ] CR-03.4 Validation reports the same issue codes, with the same object ids, as the TypeScript core on a shared set of issue fixtures that both cores' tests run (EX-12.1, EX-12.4).
- [ ] CR-03.5 SQL import reads the 13 SQL fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/` with the same counts of tables, columns, relationships and indexes as the TypeScript importer's tests, including the six `ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` statements, read by the token pre-pass.
- [ ] CR-03.6 A statement SQL import does not need or cannot parse becomes a warning naming its line, and the rest of the file is still imported; no single statement fails the whole file.
- [ ] CR-03.7 SQL export writes, byte for byte, what the TypeScript core writes for each dialect it exports, on every file format fixture and on the import fixtures' diagrams.
- [ ] CR-03.8 JSON and DBML export write, byte for byte, what the TypeScript core writes on the same diagrams.
- [ ] CR-03.9 Search returns the same results, in the same order, as the TypeScript core for the queries of its search tests.
- [ ] CR-03.10 Auto layout gives the same table positions as the TypeScript core, within 1 pixel, and lays out 200 tables natively within the PF-03.1 budget (`autoLayout` in `performance-budgets.json`).
- [ ] CR-03.11 The crate has no I/O: a CI check fails when `cargo tree -p dbtablesketch-core` lists `axum`, `sqlx`, `tokio` or another I/O crate, and the crate builds for `wasm32-unknown-unknown`.
- [ ] CR-03.12 sqlparser is pinned to an exact version (`=x.y.z`), a CI check fails on any other version requirement, and a test fails when an upgrade changes any count of CR-03.5 on the 13 fixtures.
- [ ] CR-03.13 The protocol types in `packages/core-protocol` are generated from the Rust types with `ts-rs` and committed; CI fails when a fresh generation differs from the committed files.

## CR-04 Core compiled to WASM

Phase 1b. Plan: [09-core-interface.md](../09-core-interface.md), decisions D10 and D11 in [04-decisions.md](../04-decisions.md). CR-02.2, CR-05.2, PF-03.1 and PF-03.2 were proved on the TypeScript core in Phase 1; the criteria below prove them again on the WASM core.

- [ ] CR-04.1 CI builds `crates/dbtablesketch-wasm` twice with `[profile.wasm-release]` and no `wasm-opt`: `core.wasm` without the `import` feature and `import.wasm` with only the import parsers, using the `wasm-bindgen` CLI at the crate's exact version, downloaded with its sha256 checked.
- [ ] CR-04.2 The app loads both modules by relative URL (`new URL(..., import.meta.url)`) with `WebAssembly.instantiateStreaming`, from content-hashed file names, and they load under the `/dbtablesketch/` base path of the static build.
- [ ] CR-04.3 The app's worker runs the WASM core for every request the UI uses (CR-02.1's list), and the conformance suite (CR-05) passes against it in a real Web Worker in CI with no check skipped.
- [ ] CR-04.4 Conformance checks run against both the TypeScript and the WASM core give equal results on `every-field.dbts.json` and `blog.dbts.json`: open then `serialize` equal as JSON values, `search` results equal, and PostgreSQL export equal byte for byte.
- [ ] CR-04.5 `import.wasm` is not requested before the editor has rendered and is fetched and compiled at low priority once the editor is idle; when `navigator.connection.saveData` is true it is fetched only when an import starts.
- [ ] CR-04.6 An import started before `import.wasm` is ready waits for it and succeeds (a test holds the module's response back until after the import starts).
- [ ] CR-04.7 A statement with 100,000 `1 + ` terms, which overflows the stack in `import.wasm`, is reported as a failed statement; the open diagram is unchanged, and the next import succeeds without reloading the page, on a fresh instance from the compiled module.
- [ ] CR-04.8 An import that runs past the import worker's time limit is stopped and reported as failed with a message, and the next import succeeds (a test sets a short limit).
- [ ] CR-04.9 The 1 MiB PostgreSQL import of PF-03.1 runs on the WASM core within the `import` budget of `performance-budgets.json` in Chrome in the CI performance job, with no main-thread task over 50 ms (CR-02.2's rule).
- [ ] CR-04.10 `performance-budgets.json` has a `wasm` block (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes`, gzip level 9, set from the first real build plus about 10%), `scripts/bundle-size.ts` fails the `js` job when a module is over it, and `totalGzipBytes` is never above 2,000,000.
- [ ] CR-04.11 The memory panel's core memory (PF-02.2) shows the WASM core's `wasm_memory_bytes` from the `stats` request: the linear memory of both modules, which grows when a 500-table diagram opens.
- [ ] CR-04.12 The TypeScript core is not in the app build: a CI check on the default build finds none of the `ts-core` modules in its JavaScript, and the TypeScript core runs only in tests, as the reference of CR-03 and CR-04.4.

## CR-05 Conformance test suite

Phase 1.

- [x] CR-05.1 The suite covers every Phase 1 request and operation, including undo of each operation and error codes.
- [x] CR-05.2 The suite passes against the TypeScript core in CI (and later against the WASM core, Phase 1b).

## CR-06 File format and upgrades

Phase 1.

- [x] CR-06.1 Saved documents follow `06-data-model.md` with `format: "dbtablesketch"` and `format_version: 1`; a JSON Schema for the format is published in the repository and validates every fixture. (#333)
- [x] CR-06.2 Documents with an older `format_version` are upgraded on open by ordered upgrade steps (tested with a synthetic version 0 fixture). (#333)
- [x] CR-06.3 Documents with a newer `format_version` open read-only with a warning. (#333)

## PF-01 Large diagram rendering

Phase 1.

- [x] PF-01.1 The UI renders only objects in view from the viewport subscription; the light index is sent once on open and then patched. (#591)
- [x] PF-01.2 Three levels of detail switch at about 50% and 25% zoom: full tables, name plus key columns, name only. (#591)
- [x] PF-01.3 The tables panel, search results and issue list are virtualized: with 5,000 tables the panel keeps fewer than 100 rows in the DOM. (#591)
- [x] PF-01.4 A scripted pan and zoom in headless Chromium in CI stays within the dropped-frame and long-task budgets (no main-thread task over 50 ms; dropped-frame share set in the budgets file) with 500 and 2,000 tables. The budgets are tuned by SPIKE-01 so they stand for the D11 targets (60 fps at 500 tables, at least 30 fps at 2,000), which CI runners without a GPU cannot measure directly. (#402)
- [x] PF-01.5 The PF-01.4 check runs on every pull request that changes the canvas, with the design preview's features in use (several selected tables, groups, hand-shaped lines, enum and attribute badges, presentation drawings), and stays within the same budgets at 500 and 2,000 tables (owner, 2026-12-02: stable and fast). (#591)
- [x] PF-01.6 Below 15% zoom with 500 or more tables in view (both measured and kept in the budgets file), the canvas draws tables as plain colored rectangles on one `<canvas>` from the light index, with no table nodes in Svelte Flow; a scripted pan with 5,000 tables at the lowest zoom, 10% (CV-01.2), stays within the PF-01.4 budgets, and the design preview's samples never switch (D11, owner 2026-12-10). (#529)

## PF-02 Memory and performance panel

Phase 1.

- [x] PF-02.1 The panel is off by default and turned on in settings; the choice is remembered. When on, the status bar shows a short summary (core memory and frame rate), and clicking it opens a popover with every metric (D12, owner 2026-12-10). (#523)
- [x] PF-02.2 It shows diagram size counts, frame rate, storage used and quota, and core memory; JS heap and device memory only where the browser exposes them, otherwise "not available in this browser". (#523)
- [x] PF-02.3 When memory or storage passes 80% of a known limit, the status bar summary turns amber and one toast per session suggests the simpler view or Save to file (D12, owner 2026-12-10). (#523)

## PF-03 Performance budgets in CI

Phase 1.

- [x] PF-03.1 CI measures import time for a 1 MB SQL fixture (under 1 s), auto layout of 200 tables (under 500 ms) and the app's JavaScript bundle size, and fails when a budget is exceeded. (#557)
- [x] PF-03.2 Budgets live in one config file; WASM size budgets are added in Phase 1b. (#557)

## TH-01 Light and dark theme

Phase 1.

- [x] TH-01.1 The app follows the system theme by default; View > Theme switches between System, Light and Dark, and the choice is remembered. (#581)
- [x] TH-01.2 Every screen, the canvas, table colors, note colors and dialogs pass text contrast checks (4.5:1, large text 3:1) and keep icons and lines that carry meaning at 3:1, in both themes. (Field and card outlines, WCAG 1.4.11, are left for TH-04 or a later accessibility pass; owner, 2026-12-11.) (#581)
- [x] TH-01.3 The canvas background, grid, lines and every canvas control follow the app's theme, also when it differs from the system theme (a light app on a dark system and the other way round) (owner report 2026-12-01). (#380)

## TH-04 Keyboard and screen reader support

Phase 1.

- [x] TH-04.1 Every action is reachable by keyboard; focus is always visible. (#604)
- [x] TH-04.2 On the canvas, Tab moves between tables (including tables outside the view, which the view pans to), arrow keys move the selected table one grid step (Shift for larger steps) as one undo step per run, and Enter opens it in the Tables list (reworded 2026-12-11 to the design preview). (#604)
- [x] TH-04.3 Tables, groups and notes on the canvas have accessible names ("Table users, 6 columns, 2 relationships"; lines are reached through their column, reworded 2026-12-11) and actions are announced ("Column email added"). (#604)
- [x] TH-04.4 axe finds no violations on the diagram list, the editor and every dialog. (#604)
- [x] TH-04.5 Focus is never trapped: Escape returns focus to the canvas region and the next Tab leaves it; F6 and Shift+F6 cycle between the top bar, panels, canvas and status bar. (#604)

## SV-01 Rust server

Phase 1b. Plan: [10-architecture.md](../10-architecture.md#server-patterns-dbtablesketch-server), decisions D3, D10 and D17 in [04-decisions.md](../04-decisions.md). Tests run the real router with a test `AppState` (`crates/dbtablesketch-server/tests/`) unless a criterion names the binary.

- [ ] SV-01.1 One binary serves the embedded app and the API on one listener: `GET /` answers the app's `index.html` (200, `text/html`) and `GET /api/health` answers JSON on the same address, which comes from `--host` and `--port` or `DBTABLESKETCH_HOST` and `DBTABLESKETCH_PORT`, by default `127.0.0.1:8080`.
- [ ] SV-01.2 An unknown path outside `/api/` and the built assets (`/d/some-id`, `/settings/account`) answers 200 with the app's `index.html`; an unknown `/api/` path answers 404 with `{"error":{"code":"not_found","message":...}}`; a missing file under `/_app/` answers 404, never `index.html`.
- [ ] SV-01.3 Embedded files are served with their content type (`.wasm` as `application/wasm`, `.js` as `text/javascript`), content-hashed files under `/_app/immutable/` with `Cache-Control: public, max-age=31536000, immutable`, `index.html` with `Cache-Control: no-cache`, and gzip or brotli when `Accept-Encoding` asks for it.
- [ ] SV-01.4 `GET /api/health` needs no session, works before setup and answers 200 `{"status":"ok","version":"<version>"}` while the app database answers a query, and 503 `{"status":"unavailable"}` when it does not (a test with a failing database port).
- [ ] SV-01.5 Settings come from the command line, then environment variables (`DBTABLESKETCH_...`), then a TOML file (`--config` or `DBTABLESKETCH_CONFIG`), then defaults, in that order: a test sets the port in all four places and the command line wins, then removes them one by one.
- [ ] SV-01.6 An unknown key in the settings file or an invalid value (a port of `70000`) stops the binary before it listens, with a non-zero exit code and a message naming the setting.
- [ ] SV-01.7 Every setting is documented with its environment variable and default in `dbtablesketch --help` and in `crates/dbtablesketch-server/config.example.toml`; a test checks both against the settings struct, so a new setting cannot be left out.
- [ ] SV-01.8 The binary started with no settings and a data folder that does not exist yet creates the folder and its app database, then `GET /api/health` answers 200 and `GET /` redirects to `/setup` (SV-03.1).
- [ ] SV-01.9 On SIGTERM or Ctrl+C the binary stops accepting connections, finishes the requests in flight (a test holds one open while the signal arrives, and it completes with 200) and exits with code 0 within 10 seconds.
- [ ] SV-01.10 Logs go through `tracing`: a startup line with the version, listen address and data folder, and one line per request with method, path without its query string, status and duration; `DBTABLESKETCH_LOG_FORMAT=json` writes one JSON object per line and `DBTABLESKETCH_LOG_LEVEL` sets the level (default `info`).
- [ ] SV-01.11 Every API error answers `{"error":{"code":...,"message":...}}` with a stable code; an unexpected failure answers 500 with the code `internal` and none of the cause in the body, while the log line holds the cause (a test with a failing port).
- [ ] SV-01.12 Every response carries `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.

## SV-02 Docker image

Phase 1b. Plan: [08-releases.md](../08-releases.md#workflows) (`docker.yml`, Docker tags), decision D10 in [04-decisions.md](../04-decisions.md). Self-host means this image, with every feature. Release binaries are DR-05.

- [ ] SV-02.1 `Dockerfile` at the repository root builds the app with `PUBLIC_APP_MODE=server` and the server in release mode with the app embedded; `docker.yml` builds and tests the image on every pull request and every push to `develop` and pushes no image from them (a workflow test checks that only the release job logs in and pushes).
- [ ] SV-02.2 A release publishes `ghcr.io/shibbirweb/dbtablesketch` with the tags in `08-releases.md` (beta: `beta`, `X.Y.Z-beta.N`; stable: `latest`, `X`, `X.Y`, `X.Y.Z`), worked out by one script whose tests cover a beta and a stable version, and `dbtablesketch --version` in the image prints the tag's version.
- [ ] SV-02.3 The image runs as a non-root user: `Config.User` is a numeric user id other than 0, the server process runs as it, and a fresh named volume mounted at `/data` is writable by it.
- [ ] SV-02.4 The image declares one volume, `/data`, where the server keeps everything (`DBTABLESKETCH_DATA_DIR=/data`), and listens on `0.0.0.0:8080` (`EXPOSE 8080`); a container started again on the same volume keeps the admin, sessions and diagrams (CI: set up, stop, start a new container, the session still works).
- [ ] SV-02.5 The image's `HEALTHCHECK` runs `dbtablesketch healthcheck`, which needs no shell or other tool, calls `/api/health` and exits 0 on 200 and 1 otherwise; in CI the container reports `healthy` within 30 seconds.
- [ ] SV-02.6 CI starts the built image with `docker run -p 8080:8080 -v <volume>:/data` and no other setting, and a Playwright smoke spec against it sets up the admin, signs in, creates a diagram, adds a table, imports a SQL file, reloads and finds both.
- [ ] SV-02.7 Release images are one manifest for `linux/amd64` and `linux/arm64`; the arm64 image is built and health-checked on an arm64 runner (pull requests and `develop` build `linux/amd64` only).
- [ ] SV-02.8 The image has the OCI labels `org.opencontainers.image.source` (the repository), `version`, `revision` (the commit) and `licenses` (`AGPL-3.0-only`).
- [ ] SV-02.9 `performance-budgets.json` has a `docker` block with `compressedBytes`, set from the first real image plus about 10%, and the `docker.yml` job fails when the `linux/amd64` image's compressed size is over it.

## SV-03 First-run setup

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/setup`), decisions D3 and D10 in [04-decisions.md](../04-decisions.md). The setup page uses the app's existing form components.

- [ ] SV-03.1 While no user exists, every page path (`/`, `/d/some-id`, `/login`) redirects to `/setup`, and every `/api/` request except `/api/health` and `/api/setup` answers 409 with the code `setup_required`.
- [ ] SV-03.2 `/setup` asks for a name, an email and a password; submitting it creates that user as the instance admin, signs them in (SV-04.4's cookie) and opens the dashboard (Playwright on the server build).
- [ ] SV-03.3 `POST /api/setup` with an invalid email, an empty name or a password that breaks SV-04.10 answers 422 with the field errors and creates no user.
- [ ] SV-03.4 Once a user exists, `GET /setup` redirects to `/login` (or `/` when signed in) and `POST /api/setup` answers 409 with the code `already_set_up` and changes nothing.
- [ ] SV-03.5 Two `POST /api/setup` requests sent at the same time give one 201 and one 409, and the database holds one user.
- [ ] SV-03.6 When `DBTABLESKETCH_SETUP_TOKEN` is set, the setup page asks for it and `POST /api/setup` without the same token answers 403 with the code `setup_token_invalid` and creates no user; when it is not set, setup needs no token and the server logs a warning at startup, for as long as no user exists, that anyone who can reach it can set it up.

## SV-04 Email and password accounts, sessions

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/login`), decision D3 in [04-decisions.md](../04-decisions.md) (Auth, Sessions, Sign-in rate limit). The server side of accounts: signing in, sessions and their security. Sign-up, profile and managing an account are AC-01, deleting it AC-02, and whether sign-up is open is an instance setting (SV-05).

- [ ] SV-04.1 `/login` signs a user in with email and password and opens the page they asked for (`/login?next=/d/some-id`); `next` is followed only when it is a path on this server, so `next=https://example.com` and `next=//example.com` open `/` (Playwright on the server build).
- [ ] SV-04.2 `POST /api/auth/sign-in` with a known email (matched without regard to case or surrounding spaces) and the right password answers 200 with the user's id, name, email and role and sets the session cookie; `GET /api/auth/session` answers that user while the cookie is valid and 401 with the code `unauthenticated` without it.
- [ ] SV-04.3 A wrong password and an unknown email answer the same 401 body (`invalid_credentials`, "Email or password is incorrect"), byte for byte, and an unknown email still runs one argon2id verification (a service test with a counting hasher).
- [ ] SV-04.4 The session cookie is `dbtablesketch_session` with `HttpOnly`, `SameSite=Lax`, `Path=/` and a `Max-Age` of 30 days, and has `Secure` when `DBTABLESKETCH_PUBLIC_URL` starts with `https://` (not over plain HTTP, so a local instance works).
- [ ] SV-04.5 The cookie holds a random token of 32 bytes; the `sessions` table stores only its SHA-256 hash, so no row holds the cookie's value (a test reads the table after sign-in).
- [ ] SV-04.6 Passwords are stored as argon2id PHC strings with at least `m=19456, t=2, p=1` (a test reads the stored value after setup), and no response body or log line at the `trace` level holds a password or its hash (a test captures both during setup, sign-in and a failed sign-in).
- [ ] SV-04.7 A session made before a restart still works after it: a test signs in on a SQLite file, builds a new `AppState` on the same file and `GET /api/auth/session` answers 200 with the old cookie.
- [ ] SV-04.8 A session expires 30 days after its last use; a request more than one day after the last renewal moves the expiry on; an expired session answers 401 and its row is deleted (a test with a fake clock).
- [ ] SV-04.9 `POST /api/auth/sign-out` deletes the session and clears the cookie (`Max-Age=0`), and `POST /api/auth/sign-out-everywhere` deletes every session of the user, so cookies from other browsers answer 401 too.
- [ ] SV-04.10 Every place that sets a password (setup, and AC-01's sign-up and password change) takes 12 to 128 characters and nothing else (no character class rules), and answers 422 with the code `password_length` otherwise.
- [ ] SV-04.11 After 5 failed sign-ins for one email from one client address in 15 minutes, or 20 failed sign-ins from one client address, sign-in from that address answers 429 with `Retry-After` until the 15 minutes have passed, even with the right password; a successful sign-in clears that email's count (a test with a fake clock).
- [ ] SV-04.12 The client address is the connection's address, or the first `X-Forwarded-For` address only when `DBTABLESKETCH_TRUST_PROXY=true`, so a client cannot dodge SV-04.11 by sending the header to a server not behind a proxy.
- [ ] SV-04.13 A `POST`, `PUT`, `PATCH` or `DELETE` to `/api/` whose `Origin` header is not the instance's origin (from `DBTABLESKETCH_PUBLIC_URL`, else the request's `Host`), or that has no `Origin` and `Sec-Fetch-Site: cross-site`, answers 403 with the code `cross_origin` and changes nothing; sign-in and setup are checked too.
- [ ] SV-04.14 Every `/api/` request that needs a user answers 401 with the code `unauthenticated` without a valid session, and every page path except `/login` and `/setup` redirects a signed-out visitor to `/login?next=<path>`.
