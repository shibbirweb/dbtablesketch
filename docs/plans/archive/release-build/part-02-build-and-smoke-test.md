# Part 2: release.yml builds and smoke-tests every target

## Goal

`release.yml` builds the app and WASM once (D2), then the server in release mode for each of the five targets on its own runner (D1), packs it with part 1's script and smoke-tests the archive there: unpacked, with an empty data folder the binary starts, `/api/health` answers 200 within 30 seconds, `/` answers the app's HTML and one hashed script file answers 200, `--version` prints the tag's version, and the Linux binaries are statically linked; the tag check runs before any build; a pull request that changes `release.yml` or its scripts runs it as a dry run (DR-05.1, DR-05.2, DR-05.3, DR-05.9).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05.
3. `scripts/release/release-assets.ts` (part 1's CLI, see Handoff), `.github/workflows/docker.yml` (the pattern to copy: the `changes` job with `scripts/ci/changes.ts` and a plan step, steps guarded by `if:`, the `docker passed` gate with `scripts/ci/gate.ts`), `scripts/release/docker-tags.ts` (its `plan` command: called, by hand, pull request), `scripts/ci/changes.ts` (`dockerReleasePatterns`, `areasFor`) and its test.
4. `.github/workflows/ci.yml`: the `wasm` job (pinned wasm-bindgen, `build:wasm`, the `wasm-modules` artifact) and the `server e2e` job's `build:server` step; `crates/dbtablesketch-server/src/assets.rs` (rust-embed reads `apps/web/build` at compile time).

## Known facts

1. Nothing is published from this branch (Rules); the publish half is proven by the workflow tests and the dry run.
2. Checked 2026-12-17: `rust-toolchain.toml` lists only `wasm32-unknown-unknown`, so each build job adds its own target (`rustup target add <target>`); the server embeds `apps/web/build` when it compiles, so that folder must be in place before `cargo build`. The server's C code (`ring`, bundled SQLite) builds with the target's C compiler: on Linux `musl-tools` gives `musl-gcc` (the `cc` crate picks it for `*-linux-musl`), on macOS and Windows the runner's own.
3. The source-code-link task (SV-09, in parallel) reads `DBTABLESKETCH_COMMIT` and `DBTABLESKETCH_RELEASE_TAG` at the server's build and `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG` at the app's build; the update-check task's `DBTABLESKETCH_CHANNEL` and `PUBLIC_APP_CHANNEL` are on `develop`. Set all of them here (harmless before SV-09 merges): channel `dev` on a dry run and the release's channel when called; commit the built commit; release tag `v<version>` only when called for a release.

## Code

Files: new `.github/workflows/release.yml`, new `scripts/release/smoke-test-binary.ts` and its test, `scripts/release/release-assets.ts` (a `plan` command if the plan logic does not fit `docker-tags.ts`'s), `scripts/ci/changes.ts` and its test, `scripts/release/release-workflows.test.ts`, this README.

1. `changes.ts`: a `binaryRelease` area: `^\.github/workflows/release\.yml$` and `^scripts/release/(release-assets|smoke-test-binary)\.ts$` and `^scripts/release/schemas/` (DR-05.9: only release.yml and its scripts), its own test case like `dockerRelease`.
2. `release.yml`, triggers `pull_request`, `workflow_call` (inputs `version`, `channel`, `revision`, `dry_run`, as `docker.yml` takes them) and `workflow_dispatch` (input `tag`, for part 4's rebuild; in this part a dispatch is a dry run). Top-level `permissions: contents: read`; concurrency per release or per pull request as `docker.yml`. Jobs:
   - `changes` (`release changes`): `changes.ts`, then a plan step that outputs `should_build` (called, dispatched, or a pull request with `binaryRelease`), `is_dry_run` (everything but a non-dry call), `version` (the call's version, else the workspace version), `channel` (the call's, else `dev`), `revision` (the call's, else `github.sha`), `release_tag` (`v<version>` only for a call); and `bun scripts/release/release-assets.ts check-tag v<version>` when called (DR-05.3: stops before any build). The matrix from `release-assets.ts targets`.
   - `app` (`release app`, `ubuntu-24.04`, only when `should_build`): pinned toolchain, wasm-bindgen as `ci.yml`, `build:wasm`, `bun run build:server` with `PUBLIC_APP_CHANNEL`, `PUBLIC_APP_COMMIT`, `PUBLIC_APP_RELEASE_TAG` through `env:`; upload `apps/web/build` as artifact `release-app` (D2).
   - `build` (`release build (${{ matrix.target }})`, `runs-on: ${{ matrix.runner }}`, `strategy.fail-fast: false`, matrix `fromJSON(needs.changes.outputs.matrix)`): checkout, toolchain, `rustup target add`, `musl-tools` on Linux, `Swatinem/rust-cache` keyed by target, download `release-app` into `apps/web/build`, `cargo build -p dbtablesketch-server --release --locked --target <target>` with `DBTABLESKETCH_CHANNEL`, `DBTABLESKETCH_COMMIT`, `DBTABLESKETCH_RELEASE_TAG` (and on Linux `RUSTFLAGS=-C target-feature=+crt-static` only if the musl default is not already static; check and record); `release-assets.ts pack`; then `smoke-test-binary.ts <archive> --version <version> [--static]` on the same runner (D1); upload the archive as artifact `release-archive-<target>` (`retention-days: 1` on a dry run).
   - `passed` (`release passed`, `if: always()`, needs every job, `scripts/ci/gate.ts` as `docker passed`), so the pull request has one result to read; skipped builds pass it.
   Every action pinned by hash with its version comment, `persist-credentials: false`, no `${{ }}` inside `run:`, no registry login and no `contents: write` anywhere in this part.
3. `smoke-test-binary.ts <archive> --version <v> [--static]` (DR-05.2, DR-05.3): unpack into a new temp folder (`tar -xzf`, or `System32\tar.exe -xf` for the zip), check `dbtablesketch --version` prints the version (fails naming what it printed), start the binary with an empty `DBTABLESKETCH_DATA_DIR` in the temp folder, `DBTABLESKETCH_HOST=127.0.0.1` and a free `DBTABLESKETCH_PORT`, poll `/api/health` until 200 within 30 seconds, `GET /` answers HTML, one hashed script path read from that HTML (`/_app/immutable/...js`) answers 200; with `--static`, `file <binary>` says statically linked (or `ldd` says not a dynamic executable); always stop the server and remove the folder. Pure helpers (the version line check, the script path from HTML, the static-link answer) unit-tested in `smoke-test-binary.test.ts` with `test("DR-05.2 ...")` and `test("DR-05.3 ...")`.
4. `release-workflows.test.ts`: `release` joins the workflows it reads; tests `DR-05.9 a pull request run publishes nothing` (no job has `contents: write`, `packages: write`, `id-token: write`, `attestations: write`, and no step logs in, in this part), `DR-05.1 every target builds and packs` (the build job uses the `targets` matrix), `DR-05.2 every archive is smoke-tested on its own runner` (the smoke step is in the build job after pack), `DR-05.3 the tag check runs before the builds` (`app` and `build` need `changes`).
5. CI jobs added: `release changes`, `release app`, `release build (<target>)` x5, `release passed`. Say so in Handoff; the adviser syncs required checks at the merge (only `release passed` should be required, D6 below in Decisions if you agree, else say why).

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the dry run of `release.yml` on this pull request builds and smoke-tests all five targets, the new script tests pass and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
