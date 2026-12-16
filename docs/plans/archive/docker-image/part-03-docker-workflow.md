# Part 3: the Docker workflow

## Goal

`.github/workflows/docker.yml` on pull requests, pushes to `develop` and releases (the release job is part 5's): build the `linux/amd64` image, never log in or push; check `Config.User` is numeric and not 0, the labels, `VOLUME` and `EXPOSE`; start it with a fresh named volume and no other setting and see `healthy` within 30 seconds; set up the admin through the API, store a diagram, stop, start a new container on the same volume and find the session and the diagram still there; a Bun workflow test that only the release job logs in and pushes. The new jobs follow `ci.yml`'s rules (a `changes` gate or always-run no-op, a `passed` job, `workflow-gates.ts`).

## Read first

1. This plan's README (Rules, Decisions D1, D4, D6 to D8, Handoff: part 2's image and build arguments).
2. `docs/plans/acceptance/07-platform.md`, SV-02.1, SV-02.3 to SV-02.5 and SV-02.8.
3. `.github/workflows/website.yml` (a second workflow with its own `changes`, named jobs `website ...` and its gate `website passed`: the pattern to copy) and `.github/workflows/ci.yml` lines 1 to 50 (triggers, `changes`, pinned actions).
4. `scripts/ci/workflow-gates.ts` and its test (every workflow: no path filters, no job-level `if` but the gate's, a gate that waits for every job), `scripts/ci/website-workflow.test.ts` (a workflow test to copy), `scripts/ci/changes.ts` (how a workflow decides what changed).
5. `Dockerfile` (part 2) and `crates/dbtablesketch-server/tests/fixtures/` (a small diagram document for the restart check).

## Known facts

1. Checked 2026-12-16 on `fcef79e9`: the image builds from the root `Dockerfile` with `--build-arg VERSION=<workspace version from Cargo.toml>` and `--build-arg REVISION=<commit>` (part 2's Handoff); it is about 53.5 MB unpacked.
2. Job names must not clash with `ci.yml`'s or `website.yml`'s, since required checks are matched by name: prefix every job with `docker` (for example `docker changes`, `docker image`, `docker passed`), as `website.yml` does. D4: the adviser syncs the required checks once they pass.
3. When to build: every pull request and push to `develop` whose changes could change the image (the server crate, the core, the app, `packages/`, `Dockerfile`, `.dockerignore`, `bun.lock`, `Cargo.lock`, `rust-toolchain.toml`, the workflow itself); otherwise the jobs report as no-ops (`changes` outputs, steps gated, no job-level `if`), as `ci.yml` does. Use Docker Buildx with the GitHub Actions cache (`cache-from`/`cache-to: type=gha`), `push: false`, `load: true`, `platforms: linux/amd64`. No `docker/login-action` and no push anywhere in this part (SV-02.1; part 5 adds the release job).
4. The checks on the built image, in one Bun script (`scripts/ci/docker-image-checks.ts <image>`, with a test of its pure parts), each printing what it checked: `docker image inspect` gives `Config.User` numeric and not 0 (SV-02.3), `Config.Volumes` exactly `/data`, `Config.ExposedPorts` `8080/tcp`, `Config.Env` holding `DBTABLESKETCH_DATA_DIR=/data` (SV-02.4), the `Healthcheck` naming `dbtablesketch healthcheck` (SV-02.5) and the four OCI labels with `revision` equal to the commit and `licenses` `AGPL-3.0-only` (SV-02.8).
5. The run checks: `docker run -d -p 8080:8080 -v <fresh volume>:/data <image>` with no other setting; within 30 seconds `docker inspect --format '{{.State.Health.Status}}'` is `healthy` (SV-02.5); the server's process user (`docker top <container> -o uid` or `/proc` read from the host) is the image's user, and the volume took a file (`dbtablesketch.sqlite3`) (SV-02.3); then the admin is set up with `POST /api/setup` (a password built at run time), a diagram is stored with `POST /api/diagrams`, the container is stopped and removed, a new one starts on the same volume, and the same session cookie answers `GET /api/auth/session` and `GET /api/diagrams/<id>` gives the stored document (SV-02.4). These steps can live in the same script (`--run`) or a second one; never print the cookie or the password.
6. `scripts/ci/docker-workflow.test.ts`: parses `docker.yml` and fails when any job but one named for the release uses a login action, sets `push: true` or runs `docker push` (SV-02.1); until part 5 there is no release job, so today it checks that no job logs in or pushes.

## Code

Files: new `.github/workflows/docker.yml`, new `scripts/ci/docker-image-checks.ts` and its test, new `scripts/ci/docker-workflow.test.ts`, `scripts/ci/workflow-gates.test.ts` if it lists workflows, this plan's README.

1. `docker.yml` (facts 2, 3): `docker changes`, `docker image` (build, fact 4's checks, fact 5's run) and `docker passed` (`gate.ts`); triggers `pull_request` and `push` to `develop`; permissions `contents: read`; every action pinned by commit SHA with its version in a comment.
2. The scripts and tests (facts 4 to 6); test titles name the criteria (`SV-02.1 ...`, `SV-02.3 ...`).
3. Handoff: the new job names for D4, the build time on a GitHub runner, the amd64 image size (for part 6).

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.1, SV-02.3, SV-02.4, SV-02.5 and SV-02.8 (workflow) tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
