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

- [x] CR-03.1 `dbtablesketch-core` reads every fixture in `packages/file-format/fixtures/valid/` and writes it back equal to the fixture as a JSON value. (#663)
- [x] CR-03.2 Its upgrade steps open every fixture in `packages/file-format/fixtures/upgrade/` (version 0 onward) to the same document as the TypeScript core's upgrade (CR-06.2), and the fixtures in `packages/file-format/fixtures/newer/` are reported as read-only (CR-06.3). (#663)
- [x] CR-03.3 The conformance suite (CR-05) passes against the native Rust core, driven only through messages by a test harness in CI, with no check skipped: every Phase 1 operation, its undo and redo give the same document as the TypeScript core. (#693)
- [x] CR-03.4 Validation reports the same issue codes, with the same object ids, as the TypeScript core on a shared set of issue fixtures that both cores' tests run (EX-12.1, EX-12.4). (#675)
- [x] CR-03.5 SQL import reads the 13 SQL fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/` with the same counts of tables, columns, relationships and indexes as the TypeScript importer's tests, including the six `ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` statements, read by the token pre-pass. (#681)
- [x] CR-03.6 A statement SQL import does not need or cannot parse becomes a warning naming its line, and the rest of the file is still imported; no single statement fails the whole file. (#681)
- [x] CR-03.7 SQL export writes, byte for byte, what the TypeScript core writes for each dialect it exports, on every file format fixture and on the import fixtures' diagrams. (#686)
- [x] CR-03.8 JSON and DBML export write, byte for byte, what the TypeScript core writes on the same diagrams. (#686)
- [x] CR-03.9 Search returns the same results, in the same order, as the TypeScript core for the queries of its search tests. (#675)
- [x] CR-03.10 Auto layout gives the same table positions as the TypeScript core, within 1 pixel, and lays out 200 tables natively within the PF-03.1 budget (`autoLayout` in `performance-budgets.json`). (#693)
- [x] CR-03.11 The crate has no I/O: a CI check fails when `cargo tree -p dbtablesketch-core` lists `axum`, `sqlx`, `tokio` or another I/O crate, and the crate builds for `wasm32-unknown-unknown`. (#663)
- [x] CR-03.12 sqlparser is pinned to an exact version (`=x.y.z`), a CI check fails on any other version requirement, and a test fails when an upgrade changes any count of CR-03.5 on the 13 fixtures. (#681)
- [x] CR-03.13 The protocol types in `packages/core-protocol` are generated from the Rust types with `ts-rs` and committed; CI fails when a fresh generation differs from the committed files. (#693)

## CR-04 Core compiled to WASM

Phase 1b. Plan: [09-core-interface.md](../09-core-interface.md), decisions D10 and D11 in [04-decisions.md](../04-decisions.md). CR-02.2, CR-05.2, PF-03.1 and PF-03.2 were proved on the TypeScript core in Phase 1; the criteria below prove them again on the WASM core.

- [x] CR-04.1 CI builds `crates/dbtablesketch-wasm` four times with `[profile.wasm-release]` and no `wasm-opt`: `core.wasm` without a feature, `import.wasm` with only the SQL and Rails parsers, `dbml.wasm` with only the DBML parser and `export.wasm` with only the exports but our own file and DBML, using the `wasm-bindgen` CLI at the crate's exact version, downloaded with its sha256 checked. (#713)
- [x] CR-04.2 The app loads both modules by relative URL (`new URL(..., import.meta.url)`) on the page with `WebAssembly.compileStreaming` and hands the compiled modules to its workers, from content-hashed file names, and they load under the `/dbtablesketch/` base path of the static build. (#713)
- [x] CR-04.3 The app's worker runs the WASM core for every request the UI uses (CR-02.1's list), and the conformance suite (CR-05) passes against it in a real Web Worker in CI with no check skipped. (#713)
- [x] CR-04.4 Conformance checks run against both the TypeScript and the WASM core give equal results on `every-field.dbts.json` and `blog.dbts.json`: open then `serialize` equal as JSON values, `search` results equal, and PostgreSQL export equal byte for byte. (#713)
- [x] CR-04.5 `import.wasm` is not requested before the editor has rendered and is fetched and compiled at low priority once the editor is idle; when `navigator.connection.saveData` is true it is fetched only when an import starts. (#713)
- [x] CR-04.6 An import started before `import.wasm` is ready waits for it and succeeds (a test holds the module's response back until after the import starts). (#713)
- [x] CR-04.7 A statement with 100,000 `1 + ` terms, which overflows the stack in `import.wasm`, is reported as a failed statement; the open diagram is unchanged, and the next import succeeds without reloading the page, on a fresh instance from the compiled module. (#713)
- [x] CR-04.8 An import that runs past the import worker's time limit is stopped and reported as failed with a message, and the next import succeeds (a test sets a short limit). (#713)
- [x] CR-04.9 The 1 MiB PostgreSQL import of PF-03.1 runs on the WASM core within the `import` budget of `performance-budgets.json` in Chrome in the CI performance job, with no main-thread task over 50 ms (CR-02.2's rule). (#713)
- [x] CR-04.10 `performance-budgets.json` has a `wasm` block (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes`, gzip level 9, set from the first real build plus about 10%), `scripts/bundle-size.ts` fails the `js` job when a module is over it, and `totalGzipBytes` is never above 2,000,000. (#713)
- [x] CR-04.11 The memory panel's core memory (PF-02.2) shows the WASM core's `wasm_memory_bytes` from the `stats` request: the linear memory of both modules, which grows when a 500-table diagram opens. (#713)
- [x] CR-04.12 The TypeScript core is not in the app build: a CI check on the default build finds none of the `ts-core` modules in its JavaScript, and the TypeScript core runs only in tests, as the reference of CR-03 and CR-04.4. (#713)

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
- [x] PF-01.2 With Optimized view on (CV-25), three levels of detail switch at about 50% and 25% zoom: full tables, name plus key columns, name only. (#591)
- [x] PF-01.3 The tables panel, search results and issue list are virtualized: with 5,000 tables the panel keeps fewer than 100 rows in the DOM. (#591)
- [x] PF-01.4 With Optimized view on (CV-25), a scripted pan and zoom in headless Chromium in CI stays within the dropped-frame and long-task budgets (no main-thread task over 50 ms; dropped-frame share set in the budgets file) with 500 and 2,000 tables, except the 2,000-table pans at 15% and 35% zoom, whose budgets are their own in the budgets file, set from the worst CI measurements (owner, 2026-12-17 and 2026-12-18, #694). The budgets are tuned by SPIKE-01 so they stand for the D11 targets (60 fps at 500 tables, at least 30 fps at 2,000), which CI runners without a GPU cannot measure directly. (#402)
- [x] PF-01.5 The PF-01.4 check, with Optimized view on, runs on every pull request that changes the canvas, with the design preview's features in use (several selected tables, groups, hand-shaped lines, enum and attribute badges, presentation drawings), and stays within the same budgets at 500 and 2,000 tables, the 2,000-table 15% and 35% exceptions included (owner, 2026-12-02: stable and fast; 2026-12-17 and 2026-12-18, #694). (#591)
- [x] PF-01.6 With Optimized view on (CV-25), below 15% zoom with 500 or more tables in view (both measured and kept in the budgets file), the canvas draws tables as plain colored rectangles on one `<canvas>` from the light index, with no table nodes in Svelte Flow; a scripted pan with 5,000 tables at the lowest zoom, 10% (CV-01.2), stays within the PF-01.4 budgets, and the design preview's samples never switch (D11, owner 2026-12-10). (#529)

## PF-02 Memory and performance panel

Phase 1.

- [x] PF-02.1 The panel is off by default and turned on in settings; the choice is remembered. When on, the status bar shows a short summary (core memory and frame rate), and clicking it opens a popover with every metric (D12, owner 2026-12-10). (#523)
- [x] PF-02.2 It shows diagram size counts, frame rate, storage used and quota, and core memory; JS heap and device memory only where the browser exposes them, otherwise "not available in this browser". (#523)
- [x] PF-02.3 When memory or storage passes 80% of a known limit, the status bar summary turns amber and one toast per session suggests the simpler view or Save to file (D12, owner 2026-12-10). (#523)

## PF-03 Performance budgets in CI

Phase 1.

- [x] PF-03.1 CI measures import time for a 1 MB SQL fixture (within the import budget in the budgets file, set from the worst CI measurements; under 1 s until the owner's choice on 2026-12-18, #694), auto layout of 200 tables (under 500 ms) and the app's JavaScript bundle size, and fails when a budget is exceeded. (#557)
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

Phase 1b. Plan: [10-architecture.md](../10-architecture.md#folder-structure), decisions D3, D10 and D17 in [04-decisions.md](../04-decisions.md). Tests run the real router with a test `AppState` (`crates/dbtablesketch-server/tests/`) unless a criterion names the binary.

- [x] SV-01.1 One binary serves the embedded app and the API on one listener: `GET /` answers the app's `index.html` (200, `text/html`) and `GET /api/health` answers JSON on the same address, which comes from `--host` and `--port` or `DBTABLESKETCH_HOST` and `DBTABLESKETCH_PORT`, by default `127.0.0.1:8080`. (#720)
- [x] SV-01.2 An unknown path outside `/api/` and the built assets (`/d/some-id`, `/settings/account`) answers 200 with the app's `index.html`; an unknown `/api/` path answers 404 with `{"error":{"code":"not_found","message":...}}`; a missing file under `/_app/` answers 404, never `index.html`. (#720)
- [x] SV-01.3 Embedded files are served with their content type (`.wasm` as `application/wasm`, `.js` as `text/javascript`), content-hashed files under `/_app/immutable/` with `Cache-Control: public, max-age=31536000, immutable`, `index.html` with `Cache-Control: no-cache`, and gzip or brotli when `Accept-Encoding` asks for it. (#720)
- [x] SV-01.4 `GET /api/health` needs no session, works before setup and answers 200 `{"status":"ok","version":"<version>"}` while the app database answers a query, and 503 `{"status":"unavailable"}` when it does not (a test with a failing database port). (#720)
- [x] SV-01.5 Settings come from the command line, then environment variables (`DBTABLESKETCH_...`), then a TOML file (`--config` or `DBTABLESKETCH_CONFIG`), then defaults, in that order: a test sets the port in all four places and the command line wins, then removes them one by one. (#720)
- [x] SV-01.6 An unknown key in the settings file or an invalid value (a port of `70000`) stops the binary before it listens, with a non-zero exit code and a message naming the setting. (#720)
- [x] SV-01.7 Every setting is documented with its environment variable and default in `dbtablesketch --help` and in `crates/dbtablesketch-server/config.example.toml`; a test checks both against the settings struct, so a new setting cannot be left out. (#720)
- [x] SV-01.8 The binary started with no settings and a data folder that does not exist yet creates the folder and its app database, then `GET /api/health` answers 200 and `GET /` redirects to `/setup` (SV-03.1). (#720)
- [x] SV-01.9 On SIGTERM or Ctrl+C the binary stops accepting connections, finishes the requests in flight (a test holds one open while the signal arrives, and it completes with 200) and exits with code 0 within 10 seconds. (#720)
- [x] SV-01.10 Logs go through `tracing`: a startup line with the version, listen address and data folder, and one line per request with method, path without its query string, status and duration; `DBTABLESKETCH_LOG_FORMAT=json` writes one JSON object per line and `DBTABLESKETCH_LOG_LEVEL` sets the level (default `info`). (#720)
- [x] SV-01.11 Every API error answers `{"error":{"code":...,"message":...}}` with a stable code; an unexpected failure answers 500 with the code `internal` and none of the cause in the body, while the log line holds the cause (a test with a failing port). (#720)
- [x] SV-01.12 Every response carries `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. (#720)

## SV-02 Docker image

Phase 1b. Plan: [08-releases.md](../08-releases.md#workflows) (`docker.yml`, Docker tags), decision D10 in [04-decisions.md](../04-decisions.md). Self-host means this image, with every feature. Release binaries are DR-05.

- [x] SV-02.1 `Dockerfile` at the repository root builds the app with `PUBLIC_APP_MODE=server` and the server in release mode with the app embedded; `docker.yml` builds and tests the image on every pull request and every push to `develop` and pushes no image from them (a workflow test checks that only the release job logs in and pushes). (#765)
- [x] SV-02.2 A release publishes `ghcr.io/shibbirweb/dbtablesketch` with the tags in `08-releases.md` (beta: `beta`, `X.Y.Z-beta.N`; stable: `latest`, `X`, `X.Y`, `X.Y.Z`), worked out by one script whose tests cover a beta and a stable version, and `dbtablesketch --version` in the image prints the tag's version. (#765)
- [x] SV-02.3 The image runs as a non-root user: `Config.User` is a numeric user id other than 0, the server process runs as it, and a fresh named volume mounted at `/data` is writable by it. (#765)
- [x] SV-02.4 The image declares one volume, `/data`, where the server keeps everything (`DBTABLESKETCH_DATA_DIR=/data`), and listens on `0.0.0.0:8080` (`EXPOSE 8080`); a container started again on the same volume keeps the admin, sessions and diagrams (CI: set up, stop, start a new container, the session still works). (#765)
- [x] SV-02.5 The image's `HEALTHCHECK` runs `dbtablesketch healthcheck`, which needs no shell or other tool, calls `/api/health` and exits 0 on 200 and 1 otherwise; in CI the container reports `healthy` within 30 seconds. (#765)
- [x] SV-02.6 CI starts the built image with `docker run -p 8080:8080 -v <volume>:/data` and no other setting, and a Playwright smoke spec against it sets up the admin, signs in, creates a diagram, adds a table, imports a SQL file, reloads and finds both. (#765)
- [x] SV-02.7 Release images are one manifest for `linux/amd64` and `linux/arm64`; the arm64 image is built and health-checked on an arm64 runner (pull requests and `develop` build `linux/amd64` only). (#765)
- [x] SV-02.8 The image has the OCI labels `org.opencontainers.image.source` (the repository), `version`, `revision` (the commit) and `licenses` (`AGPL-3.0-only`). (#765)
- [x] SV-02.9 `performance-budgets.json` has a `docker` block with `compressedBytes`, set from the first real image plus about 10%, and the `docker.yml` job fails when the `linux/amd64` image's compressed size is over it. (#765)

## SV-03 First-run setup

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/setup`), decisions D3 and D10 in [04-decisions.md](../04-decisions.md). The setup page uses the app's existing form components.

- [x] SV-03.1 While no user exists, every page path (`/`, `/d/some-id`, `/login`) redirects to `/setup`, and every `/api/` request except `/api/health` and `/api/setup` answers 409 with the code `setup_required`. (#729)
- [x] SV-03.2 `/setup` asks for a name, an email and a password; submitting it creates that user as the instance admin, signs them in (SV-04.4's cookie) and opens the dashboard (Playwright on the server build). (#729)
- [x] SV-03.3 `POST /api/setup` with an invalid email, an empty name or a password that breaks SV-04.10 answers 422 with the field errors and creates no user. (#729)
- [x] SV-03.4 Once a user exists, `GET /setup` redirects to `/login` (or `/` when signed in) and `POST /api/setup` answers 409 with the code `already_set_up` and changes nothing. (#729)
- [x] SV-03.5 Two `POST /api/setup` requests sent at the same time give one 201 and one 409, and the database holds one user. (#729)
- [x] SV-03.6 When `DBTABLESKETCH_SETUP_TOKEN` is set, the setup page asks for it and `POST /api/setup` without the same token answers 403 with the code `setup_token_invalid` and creates no user; when it is not set, setup needs no token and the server logs a warning at startup, for as long as no user exists, that anyone who can reach it can set it up. (#729)

## SV-04 Email and password accounts, sessions

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/login`), decision D3 in [04-decisions.md](../04-decisions.md) (Auth, Sessions, Sign-in rate limit). The server side of accounts: signing in, sessions and their security. Sign-up, profile and managing an account are AC-01, deleting it AC-02, and whether sign-up is open is an instance setting (SV-05).

- [x] SV-04.1 `/login` signs a user in with email and password and opens the page they asked for (`/login?next=/d/some-id`); `next` is followed only when it is a path on this server, so `next=https://example.com` and `next=//example.com` open `/` (Playwright on the server build). (#729)
- [x] SV-04.2 `POST /api/auth/sign-in` with a known email (matched without regard to case or surrounding spaces) and the right password answers 200 with the user's id, name, email and role and sets the session cookie; `GET /api/auth/session` answers that user while the cookie is valid and 401 with the code `unauthenticated` without it. (#729)
- [x] SV-04.3 A wrong password and an unknown email answer the same 401 body (`invalid_credentials`, "Email or password is incorrect"), byte for byte, and an unknown email still runs one argon2id verification (a service test with a counting hasher). (#729)
- [x] SV-04.4 The session cookie is `dbtablesketch_session` with `HttpOnly`, `SameSite=Lax`, `Path=/` and a `Max-Age` of 30 days, and has `Secure` when `DBTABLESKETCH_PUBLIC_URL` starts with `https://` (not over plain HTTP, so a local instance works). (#729)
- [x] SV-04.5 The cookie holds a random token of 32 bytes; the `sessions` table stores only its SHA-256 hash, so no row holds the cookie's value (a test reads the table after sign-in). (#729)
- [x] SV-04.6 Passwords are stored as argon2id PHC strings with at least `m=19456, t=2, p=1` (a test reads the stored value after setup), and no response body or log line at the `trace` level holds a password or its hash (a test captures both during setup, sign-in and a failed sign-in). (#729)
- [x] SV-04.7 A session made before a restart still works after it: a test signs in on a SQLite file, builds a new `AppState` on the same file and `GET /api/auth/session` answers 200 with the old cookie. (#729)
- [x] SV-04.8 A session expires 30 days after its last use; a request more than one day after the last renewal moves the expiry on; an expired session answers 401 and its row is deleted (a test with a fake clock). (#729)
- [x] SV-04.9 `POST /api/auth/sign-out` deletes the session and clears the cookie (`Max-Age=0`), and `POST /api/auth/sign-out-everywhere` deletes every session of the user, so cookies from other browsers answer 401 too. (#729)
- [x] SV-04.10 Every place that sets a password (setup, and AC-01's sign-up and password change) takes 12 to 128 characters and nothing else (no character class rules), and answers 422 with the code `password_length` otherwise. (#729)
- [x] SV-04.11 After 5 failed sign-ins for one email from one client address in 15 minutes, or 20 failed sign-ins from one client address, sign-in from that address answers 429 with `Retry-After` until the 15 minutes have passed, even with the right password; a successful sign-in clears that email's count (a test with a fake clock). (#729)
- [x] SV-04.12 The client address is the connection's address, or the last `X-Forwarded-For` address (the one the trusted proxy added) only when `DBTABLESKETCH_TRUST_PROXY=true`, so a client cannot dodge SV-04.11 by sending the header, behind a proxy or not. An IPv6 address counts by its first 64 bits, and an IPv4-mapped one as its IPv4 address. (#729)
- [x] SV-04.13 A `POST`, `PUT`, `PATCH` or `DELETE` to `/api/` whose `Origin` header is not the instance's origin (from `DBTABLESKETCH_PUBLIC_URL`, else the request's `Host`), or that has no `Origin` and `Sec-Fetch-Site: cross-site`, answers 403 with the code `cross_origin` and changes nothing; sign-in and setup are checked too. (#729)
- [x] SV-04.14 Every `/api/` request that needs a user answers 401 with the code `unauthenticated` without a valid session, and every page path except `/login`, `/sign-up` (AC-01.4) and `/setup` redirects a signed-out visitor to `/login?next=<path>`. (#729)
- [x] SV-04.15 A forgotten password is reset by the operator with `dbtablesketch reset-password --email <email>`, which asks for the new password twice (or reads it from standard input with `--password-stdin`), applies SV-04.10, deletes that user's sessions and exits 0; an unknown email exits non-zero with a message naming it (a test runs the command on a SQLite file). (#729)

## SV-05 Instance settings

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/settings/...`), decision D6 in [04-decisions.md](../04-decisions.md). Instance settings are the ones the admin changes while the server runs; they live in the app database. Startup settings (address, data folder, database URL) stay in SV-01.5's flags, variables and file. Email is not sent in Phase 1b (D6, Email).

- [x] SV-05.1 `/settings/instance` shows the instance settings to the instance admin (SV-03.2) and saves them; the settings navigation shows Instance only to the admin, and a signed-in user who is not the admin opening `/settings/instance` is sent to `/settings/account` (Playwright on the server build). (#757)
- [x] SV-05.2 `GET /api/instance/settings` and `PUT /api/instance/settings` answer 403 with the code `forbidden` for a signed-in user who is not the admin and change nothing, and 401 (SV-04.14) without a session. (#757)
- [x] SV-05.3 `PUT /api/instance/settings` with an unknown key or a value of the wrong type or outside its list (`update_check: "hourly"`) answers 422 with the field errors and changes nothing. (#757)
- [x] SV-05.4 A saved instance setting survives a restart: a test saves it on a SQLite file, builds a new `AppState` on the same file and `GET /api/instance/settings` answers the saved value. (#757)
- [x] SV-05.5 Public sign-up is off on a new instance (`sign_up_open: false`) and the admin can turn it on. (#757)
- [x] SV-05.6 While sign-up is off, `POST /api/auth/sign-up` answers 403 with the code `sign_up_closed` and creates no user, `/login` shows no link to create an account, and AC-01's sign-up page says "Sign-up is closed on this instance. Ask its admin for an account."; while it is on, the link shows and sign-up works (AC-01). (#757)
- [x] SV-05.7 `GET /api/instance/public` needs no session and answers only what the signed-out pages need (`sign_up_open` and the source link of SV-09.3), never another setting. (#757)
- [x] SV-05.8 A request body larger than `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (default 64 MiB, a safety bound well above the largest supported diagram, not a feature limit) answers 413 with the code `diagram_too_large`; the editor shows that message and keeps the unsaved changes. (#757)

Later: whether email is on and the name of the provider's button in SV-05.7's answer, which `/login` needs, and nothing more of either (Phase 3, AC-05.1 and TM-08.2). Later: SMTP settings and email: invites, notifications and password reset by email (Phase 3, SV-11, TM-09, AC-05, AC-06). Later: user management by the admin (Phase 3, SV-10).

## SV-06 Server storage with autosave

Phase 1b. Plan: [06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document), decisions D6 and D7 in [04-decisions.md](../04-decisions.md). The server side of saving: storing diagrams, the API the editor saves through and what happens when two tabs save. The Save button, the autosave toggle and its interval are DM-03 and DM-05; the dashboard's list is DM-01. Tests run the real router with a test `AppState` unless a criterion names Playwright.

- [x] SV-06.1 `POST /api/diagrams` with a D7 document creates the diagram under the document's `id` for the signed-in user and answers 201 with `id`, `revision` (1) and `updated_at`; an `id` that already exists answers 409 with the code `diagram_exists` and changes nothing. (#747)
- [x] SV-06.2 `GET /api/diagrams/{diagram_id}` answers 200 with `revision`, `updated_at` and the document exactly as it was last saved: a test saves the online shop fixture and compares the bytes it gets back. (#747)
- [x] SV-06.3 `PUT /api/diagrams/{diagram_id}` with `base_revision` equal to the stored revision saves the document and answers 200 with the next revision and a new `updated_at`. (#747)
- [x] SV-06.4 `PUT` with a `base_revision` older than the stored one answers 409 with the code `revision_conflict` and the stored revision, and changes nothing; two `PUT` requests sent at the same time with the same `base_revision` give one 200 and one 409. (#747)
- [x] SV-06.5 `DELETE /api/diagrams/{diagram_id}` answers 204, and afterwards `GET`, `PUT` and `DELETE` on that id answer 404 with the code `not_found`. (#747)
- [x] SV-06.6 `GET /api/diagrams` lists only the signed-in user's diagrams, newest `updated_at` first, with at least `id`, `name`, `dialect`, `revision` and `updated_at` and without the documents; another user's diagram id answers 404 to `GET`, `PUT` and `DELETE`, the same body as an id that does not exist. (#747)
- [x] SV-06.7 A body that is not a D7 document (not JSON, `format` not `dbtablesketch`, a missing `schema`) answers 422 with the code `invalid_document`, and a `format_version` newer than the server's core reads answers 422 with the code `format_too_new`; neither is stored. The server reads the document with the Rust core (CR-03). (#747)
- [x] SV-06.8 A diagram saved through the editor reopens the same after a reload and after a server restart: Playwright edits the online shop diagram (adds a table, renames a column, moves a table), saves, reloads and finds all three, and a Rust test builds a new `AppState` on the same SQLite file and gets the same bytes. (#747)
- [x] SV-06.9 In server mode the editor saves through the server storage adapter with the revision it opened or last saved, and autosave (DM-03) sends the same request only when the diagram has unsaved changes, and at once when the tab is hidden with unsaved changes. (#747)
- [x] SV-06.10 When a save answers 409 `revision_conflict`, the editor pauses autosave and shows "This diagram was changed in another tab or browser." with Reload (opens the stored version, dropping this tab's changes) and Save as a copy (creates a new diagram with a new id from this tab's document and opens it); Playwright opens one diagram in two pages, saves in the first, edits and saves in the second, and the server still holds the first page's document until a choice is made. (#747)
- [x] SV-06.11 A failed save (network error or a 5xx) shows "Not saved" in the save status with the reason, keeps the unsaved changes, and is tried again at the next autosave or Save; closing the tab with unsaved changes asks for confirmation (as PG-08.4). (#747)
- [x] SV-06.12 `GET /api/diagrams` also gives each diagram's `description`, `created_at`, `table_count`, `thumbnail_revision` (null without a thumbnail) and `is_favorite` for the signed-in user (DM-10.1); the server reads the name, description, dialect and table count from the document with the Rust core when it is saved, so the list never loads documents (a test saves a fixture with 7 tables and a description and finds both in the list). (#747)
- [x] SV-06.13 `PUT /api/diagrams/{diagram_id}/thumbnail?revision=<n>` with an `image/webp` body of at most 256 KiB stores it as the thumbnail of revision `n` and answers 204; another content type answers 415, a larger body 413, and a revision older than the stored thumbnail's answers 409 `thumbnail_outdated` and keeps the stored one, so a slow upload never replaces a newer thumbnail. (#747)
- [x] SV-06.14 `GET /api/diagrams/{diagram_id}/thumbnail` answers the stored image with `Content-Type: image/webp`, and 404 `not_found` when the diagram has none; another user's diagram id answers 404 to both thumbnail requests, and deleting the diagram (SV-06.5) deletes its thumbnail. (#747)

Later: sharing and visibility (Phase 2, SH-01 and DM-09). Later: version history snapshots (Phase 2, VH-01). Later: folders (Phase 3, DM-02) and diagrams shared inside a team (Phase 3, TM-03). Later: real-time editing in place of revision conflicts (Phase 3, RT-01 and RT-07).

## SV-07 SQLite by default, PostgreSQL optional

Phase 1b. Plan: [10-architecture.md](../10-architecture.md#folder-structure) (`migrations/`), decisions D3 and D6 in [04-decisions.md](../04-decisions.md). Both databases go through SQLx behind the same repository ports. Switching databases moves no data: a new database starts at setup (SV-03.1).

- [x] SV-07.1 With no database setting the server creates `dbtablesketch.sqlite3` in the data folder (`DBTABLESKETCH_DATA_DIR`), applies every migration and opens it in WAL mode; a test reads `PRAGMA journal_mode` and the applied migration list. (#735)
- [x] SV-07.2 `DBTABLESKETCH_DATABASE_URL` picks the database: `postgres://` or `postgresql://` uses PostgreSQL, `sqlite://` a SQLite file at that path, and any other value stops the binary before it listens with a non-zero exit code and a message naming the setting (as SV-01.6). (#735)
- [x] SV-07.3 The server applies its migrations at startup from `migrations/sqlite/` or `migrations/postgres/`, each in a transaction; a second start applies none; and a database migrated by a newer version (a migration the binary does not have) stops the binary with a message naming the newest migration it knows. (#735)
- [x] SV-07.4 `migrations/sqlite/` and `migrations/postgres/` hold the same migration versions with the same names, and a test fails when one folder has a migration the other lacks. (#735)
- [x] SV-07.5 The server's repository and API tests run on SQLite and on PostgreSQL from one test list: CI runs them a second time against a PostgreSQL service container (the oldest major version PostgreSQL still supports, D6), and a test that runs on only one database fails the check. (#735)
- [x] SV-07.6 On SQLite, 50 saves of different diagrams sent at the same time all answer 200 (no "database is locked" error), through a busy timeout and one writer connection. (#747)
- [x] SV-07.7 When PostgreSQL cannot be reached at startup, the server tries again for `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (default 30), then exits with a non-zero code and a message naming the database host; it never prints the password. (#735)
- [x] SV-07.8 The startup log line (SV-01.10) names the database kind and its address with any password replaced by `***`; a test captures the line for a PostgreSQL URL with a password. (#735)

## SV-08 Update check

Phase 1b. Plan: [08-releases.md](../08-releases.md#in-app-version-and-update-check), decision D6 in [04-decisions.md](../04-decisions.md). The mode is an instance setting (SV-05). Tests use a fake HTTP client port that records requests and a fake clock.

- [x] SV-08.1 The update check mode is `off` on a new instance, and the admin picks `off`, `manual` or `daily` in `/settings/instance`. (#781)
- [x] SV-08.2 While the mode is `off` the server makes no outgoing request: a test starts it, moves the fake clock on three days and opens the instance settings, and the recording client holds no request; the Updates section shows only the running version and channel. (#781)
- [x] SV-08.3 In `manual` mode, Check for updates (`POST /api/instance/update-check`) makes one unauthenticated `GET` to `https://api.github.com/repos/shibbirweb/dbtablesketch/releases` with a `User-Agent` of `dbtablesketch/<version>` and a 10 second timeout; a second check within 24 hours answers the cached result with no new request, and one after 24 hours makes a new request. (#781)
- [x] SV-08.4 In `daily` mode the server checks once soon after it starts and then at most once every 24 hours (a test moves the fake clock on three days and counts 3 requests), and stops when the mode changes to `off`. (#781)
- [x] SV-08.5 A stable install is offered only the newest stable release newer than it; a beta install the newest of the beta and stable releases newer than it; drafts are never offered; a development build makes no request and says "Update check works on release builds". A unit test covers: `0.2.0` with `0.3.0-beta.1` and `0.2.1` offers `0.2.1`; `0.3.0-beta.1` with `0.3.0-beta.2` and `0.2.1` offers `0.3.0-beta.2`; `0.3.0-beta.2` with `0.3.0` offers `0.3.0`; the newest version offers nothing and says "You are on the latest version". (#781)
- [x] SV-08.6 An offered update shows its version, date, release notes (Markdown shown as text, never as HTML), a link to the release, and the upgrade command for the install method: `docker pull ghcr.io/shibbirweb/dbtablesketch:latest` (or `:beta` on a beta install) when the image sets `DBTABLESKETCH_INSTALL_METHOD=docker`, else a link to the release's binaries (DR-05). (#781)
- [x] SV-08.7 When GitHub cannot be reached or answers anything but 200 with a release list (a network error, 403, 429, invalid JSON), the section shows "Could not check for updates" with the time of the attempt, and the server does not try again before the next Check for updates click or the next daily check (a test counts one request in the 23 hours after a failure). (#781)
- [x] SV-08.8 Only the admin sees update information: `POST /api/instance/update-check` and the update result answer 403 `forbidden` to other users, and no page shows them to anyone else. (#781)

## SV-09 Source code link

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#editor-layout) (Help > About), [08-releases.md](../08-releases.md#in-app-version-and-update-check), decision D1 (AGPL-3.0) in [04-decisions.md](../04-decisions.md). The AGPL asks a server to offer its users the source of the version they use. Help > About already links the source (PG-10.3); SV-09 makes it the exact version and adds it where no editor is open.

- [x] SV-09.1 The source link points to the running version's source: `https://github.com/shibbirweb/dbtablesketch/tree/v<version>` for a release build and `https://github.com/shibbirweb/dbtablesketch/tree/<commit>` (the full commit hash the build was made from) for any other build; a unit test covers a stable, a beta and a development build. (#795)
- [x] SV-09.2 Help > About shows the source link in static mode and in server mode, and in server mode the dashboard, `/login` and `/setup` show it in their footer, so a visitor who has not signed in sees it too (Playwright on both builds checks the link's `href`). (#795)
- [x] SV-09.3 When `DBTABLESKETCH_SOURCE_URL` is set (for a modified build), every source link in server mode points there instead, and `GET /api/instance/public` answers it as `source_url`. (#795)

## SV-10 User management

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions), decision: [D24](../04-decisions.md#d24-teams-and-access) (row C2). The instance admin manages accounts at `/settings/users`. It gives no access to anybody's diagrams or teams (TM-03.7). The design preview gets the page first for the owner's look.

- [ ] SV-10.1 `GET /api/instance/users` answers the accounts by name, 50 at a time with a cursor and a search over name and email: id, name, email, role, `suspended`, created and last sign-in, and never a password hash, a diagram's name or a team's; every request of this feature answers 403 `forbidden` to a user who is not an instance admin and changes nothing, and 401 without a session (a Rust test).
- [ ] SV-10.2 Invite a person makes a link as TM-01.2 does, without a team; its Create account works whatever sign-up (SV-05.5) and `invitations_create_accounts` say, and gives the role `member`. `invitations_create_accounts` is on `/settings/instance`, on by default.
- [ ] SV-10.3 Suspend ends the person's sessions at once, so their next request answers 401; signing in with the right password answers 403 `account_suspended` and with a wrong one SV-04.3's 401; their diagrams, grants and teams stay as they are, and Unsuspend lets them sign in again (a Rust test).
- [ ] SV-10.4 An admin makes another user an instance admin and takes it back; the last admin who is not suspended cannot be demoted, suspended or deleted (409 `last_admin`), also when two admins demote each other at the same moment. With a second such admin, an admin can delete their own account as AC-02.2, and AC-02.5 holds for the last one.
- [ ] SV-10.5 Delete account by the admin asks for the user's email typed out, says how many personal diagrams go, and follows AC-02.2 and TM-01.9; where the person is the only owner of a team with other members the dialog asks for a new owner among those members, and without one it answers 409 `last_owner` and deletes nothing. That dialog names only those teams and the names of their members, and is the one place where an instance admin sees a team they are not in (TM-03.7). The admin can name themself only when they are already in that team.
- [ ] SV-10.6 `/settings/users` works by keyboard, keeps fewer than 60 rows in the DOM with 500 accounts, and axe finds no violations; Users shows in the settings navigation only to an instance admin, and another user opening the page is sent to `/settings/account` (Playwright, as SV-05.1).

Later: accounts from an identity provider (Phase 3, TM-08).

## SV-11 Email over SMTP

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). Email is off until an admin sets it up, and nothing else needs it: every invitation is a link to copy (D24) and a password can be reset by the operator (SV-04.15). The mails themselves are TM-09, AC-05 and AC-06. The design preview gets the settings section first for the owner's look.

- [ ] SV-11.1 `/settings/instance` has an Email section with host, port, security (`starttls`, `tls` or `none`), username, password, sender address and sender name; `GET` and `PUT /api/instance/email` answer 403 `forbidden` to a user who is not an instance admin, a wrong value answers 422 with the field errors, and turning email on without `DBTABLESKETCH_PUBLIC_URL` answers 422 `public_url_required`. With email turned off again, the server behaves as one where it was never set up.
- [ ] SV-11.2 The password is never answered: `GET` says only `password_set`; no answer or log line at the `trace` level holds it, and the table holds it encrypted with the instance key (a Rust test reads all three). Leaving it out of a `PUT` keeps it, but changing host, port or security then answers 422 `password_required`, so a stored password cannot be sent to another server.
- [ ] SV-11.3 `DBTABLESKETCH_SMTP_*` variables set the same values and win over the page, which shows them as set by the environment; `PUT` on them answers 409 `set_by_environment`. The instance key is `DBTABLESKETCH_SECRET_KEY` or the file `secret.key`, made once with mode 0600; with another key the server starts, email is off, and the page says the password must be entered again (a Rust test).
- [ ] SV-11.4 Send a test email sends to the admin's own address with the saved settings and answers 200, or 502 `email_failed` with the step (`connect`, `tls`, `sign_in`, `send`) and the mail server's reply, never the password; it gives up after 10 seconds and takes no other address.
- [ ] SV-11.5 The mail server's certificate is checked with `starttls` and `tls`; with a wrong certificate, or a server that offers no STARTTLS, neither the username nor a mail is sent. `none` with a username answers 422 `insecure_sign_in` (a Rust test counts what the fake server receives).
- [ ] SV-11.6 No request but the test waits for the mail server: with one that never answers, an invitation still answers 201 within 1 second. A temporary failure is tried again after 1, 5 and 15 minutes, a 5xx reply is not; the queue holds 1000 mails and drops the newest with a warning beyond that, and no table or log holds a mail's text or token (a Rust test with a fake clock).
- [ ] SV-11.7 Every mail has a text and an HTML part with the same content; names people chose are escaped in HTML, and one with a line break cannot add a header or a recipient; a mail loads nothing from any server (a Rust test over every kind of mail).
- [ ] SV-11.8 The tests send to a fake SMTP server that runs inside the test and keeps the mails, over plain, STARTTLS and TLS connections; no test needs the network (CI).

## SV-12 Audit log

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). Who did what with access, teams, accounts and settings. The design preview gets the page first for the owner's look.

- [ ] SV-12.1 Each successful request that changes something in the rows A4 and A5 on a team's diagram, B5, B6 and C2 writes one event with the time, the person, the kind, what it was done to and the old and new value of a level, role or setting; a refused one and one that only reads (`GET`, but SV-12.8's export) write none. A Rust test walks the route table of TM-03.1 and TM-02.1 and fails for a `POST`, `PUT`, `PATCH` or `DELETE` route of these rows without a kind.
- [ ] SV-12.2 Sign-in, a failed sign-in to an existing account, sign out everywhere, and a changed or reset password, email or identity write an instance event with the client address (SV-04.12) and the way of signing in; a failed sign-in with an unknown email stores no email. The operator's `reset-password` writes one too. Teams' members changed by the provider (TM-10) write team events.
- [ ] SV-12.3 No event holds a password, a token, a secret (a changed one says only that it changed) or anything from inside a diagram (a Rust test reads every event the other tests wrote).
- [ ] SV-12.4 The event is written in the transaction of its change: a test that makes writing it fail finds the change undone. No route changes or deletes an event.
- [ ] SV-12.5 `GET /api/instance/audit` answers instance events to an instance admin, 403 `forbidden` to others, and no team's events: of a deleted team it knows only the id. `GET /api/teams/{team_id}/audit` answers the team's events to its owners and admins, 403 to a member and 404 to anyone outside, an instance admin included, and holds no client address (a Rust test with the five kinds of person).
- [ ] SV-12.6 Events are kept 365 days, or what `audit_days` says (30 to 3650, else 422), and older ones are deleted once a day; a team's go with the team, and a deleted account shows as "Deleted account" with none of its name or email left in the table (a Rust test with a fake clock).
- [ ] SV-12.7 `/settings/audit` and `/settings/teams/<team id>/audit` show the newest first, 50 at a time with a cursor, filtered by person, kind and dates; they work by keyboard and axe finds no violations (Playwright).
- [ ] SV-12.8 Export gives the filtered events as CSV or JSON to the same people; it is streamed, writes an event of its own, and in CSV a cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a `'` in front, so a spreadsheet runs nothing (a Rust test).
