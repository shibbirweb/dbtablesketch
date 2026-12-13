# Part 1: the server build and Playwright against the real server

## Goal

The app knows its mode from the build (`PUBLIC_APP_MODE`, `static` by default, `server` for the server build), a server build of the app is one command, and Playwright tests in `apps/web/tests/server/` run against the real `dbtablesketch` binary serving that build, each test on its own fresh server (D2). A new CI job runs them and reports to the `acceptance` job. Parts 4 and 7 write their page tests on this harness. No criterion of this task yet: the smoke tests name SV-01.1 and SV-01.8, whose binary half they repeat with the real app.

## Read first

1. This plan's README (Rules, Decisions D2, Handoff).
2. `apps/web/vite.config.ts` (how `PUBLIC_BASE_PATH` and `PUBLIC_APP_CHANNEL` reach the build: `basePath`, `define`), `apps/web/src/lib/app-info.ts`, `apps/web/package.json` (scripts).
3. `apps/web/playwright.config.ts` (the static build's config, to copy its reporter, trace and project settings) and `apps/web/tests/e2e/first-visit-answered.ts`.
4. `crates/dbtablesketch-server/tests/binary.rs` (how SV-01's tests start the binary, find a free port, read the `listening` line from JSON logs and kill the child).
5. `.github/workflows/ci.yml`: the `wasm`, `e2e`, `acceptance` and `passed` jobs only; `scripts/ci/workflow-gates.ts` and its test (the rules every job follows); `scripts/ci/changes.ts` (the `rust` and `js` areas).

## Known facts

1. The mode: read `PUBLIC_APP_MODE` in `vite.config.ts` as `PUBLIC_APP_CHANNEL` is (`define: { __APP_MODE__: ... }`, declared where `__APP_CHANNEL__` is), accept only `static` and `server` (any other value stops the build with a message), and export `appMode` and `isServerMode` from `app-info.ts`. A Vitest test checks the default is `static`. Nothing in the UI reads it yet; the static build is unchanged (its e2e and parity shards prove it).
2. The server build: `PUBLIC_APP_MODE=server` with `PUBLIC_BASE_PATH` unset, so the build is served from `/` (SV-01's Handoff: no base path in the server). Add `"build:server"` to `apps/web/package.json`. The binary's debug build reads `apps/web/build` from disk at run time (rust-embed), so CI builds the app in server mode, then `cargo build -p dbtablesketch-server --locked`, then runs Playwright; the static `e2e` job's own build is separate.
3. The fixture (`apps/web/tests/server/server-fixture.ts`): a test-scoped Playwright fixture `server` that finds a free port (listen on port 0 with `node:net`, read it, close), makes a fresh data folder under the test's output folder (`testInfo.outputPath("data")`, not created), starts the binary (`DBTABLESKETCH_BINARY` or `target/debug/dbtablesketch`, `.exe` on Windows, from the repository root) with `--port`, `--data-dir` and `DBTABLESKETCH_LOG_FORMAT=json`, waits for the `listening` line (fail after 30 seconds with the process's output), gives the test `server.origin` and sets the page's `baseURL` to it, and kills the process when the test ends. Every test starts its own server, so tests never share an instance (setup is for good).
4. `apps/web/playwright.server.config.ts`: `testDir: "tests/server"`, no `webServer`, `fullyParallel`, CI retries and reporters as the static config but its JUnit file `test-results/server-e2e-junit.xml`, one `chromium` project. A package script `test:server-e2e` runs it (Node, as `test:e2e` does).
5. Smoke tests in `tests/server/server-build.spec.ts`: `SV-01.8 a fresh server redirects / to /setup and serves the app's page there` (the redirect, then 200 `text/html` with the app's shell, not SV-01's 503) and `SV-01.1 the app and /api/health answer on the server's one address`. They pass with no setup page yet: the server answers `index.html` for `/setup`, and the app's start page renders there (the app's routing of `/setup` comes in part 7).
6. The CI job `server-e2e` (name `server e2e`): `needs: [changes, wasm]`, runs when the `rust` or `js` area changed (else a no-op step, as the other jobs), steps: checkout, the pinned Rust toolchain and `Swatinem/rust-cache`, Bun and `bun install --frozen-lockfile`, the `wasm-modules` artifact into `apps/web/src/lib/core/wasm-modules`, `bun run build:server` in `apps/web`, `cargo build -p dbtablesketch-server --locked`, Node from `.nvmrc`, Playwright's Chromium with its system packages (as `e2e` installs them), the tests, then the JUnit file uploaded as `junit-server-e2e` (the `acceptance` job downloads `junit-*`; add `server-e2e` to its `needs` and to `passed`'s `needs`). Keep `workflow-gates.ts`'s rules (its test lists them). Say in Handoff that the job was added: the adviser runs `sync-required-checks.ts` once the pull request's checks pass.

## Code

Files: `apps/web/vite.config.ts`, `apps/web/src/lib/app-info.ts` (and where `__APP_CHANNEL__` is declared), a Vitest test for the mode, `apps/web/package.json`, `apps/web/playwright.server.config.ts`, `apps/web/tests/server/server-fixture.ts`, `apps/web/tests/server/server-build.spec.ts`, `.github/workflows/ci.yml`, `scripts/ci/workflow-gates.test.ts` if it lists jobs, this plan's README.

1. The mode (fact 1) and the server build script (fact 2).
2. The Playwright config, fixture and smoke tests (facts 3 to 5).
3. The CI job (fact 6).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; `bun run check`, `bun run test`, `bunx --bun vitest run` for the mode test in `apps/web`, the app's `vite build` in both modes (`bun run build` and `bun run build:server`), and `bun scripts/ci/workflow-gates.ts` if it runs standalone. No Playwright locally, no Rust change.
3. Commit (`feat:[#266] ...`, `ci:[#266] ...`, `test:[#266] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs with the new job) and fix what this part broke.

## Done when

- When the `server e2e` job runs both smoke tests against the real binary in CI and they pass, `acceptance` reads their JUnit file, the static build's e2e and parity shards still pass, and every check on the head commit passes.

## Review before ending

- The static build has no server-only change; every test starts its own server; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (the mode's names, the fixture's API for parts 4 and 7, the job's name and that it was added).
