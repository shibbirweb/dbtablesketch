# docker-image The Docker image (#264, SV-02)

SV-02: self-hosting means this image, with every feature (owner, 2026-12-12). A repository root `Dockerfile` builds the WebAssembly core, the app's server build and the release `dbtablesketch` binary with the app embedded, into a small image that runs as a non-root user with one volume, `/data`, a health check that needs no shell, and OCI labels. `docker.yml` builds and tests it on every pull request and push to `develop` (no push), and a release publishes the multi-arch image to `ghcr.io/shibbirweb/dbtablesketch` with the tags of `08-releases.md`. It covers SV-02.1 to SV-02.9 in `docs/plans/acceptance/07-platform.md`.

`docs/plans/08-releases.md` (Workflows: `docker.yml`, `release.yml`; What each channel publishes: the Docker tags) and decision D10 in `04-decisions.md` set the shape. The server so far: `docs/plans/archive/rust-server/` (SV-01: settings, the app embedded with rust-embed from `apps/web/build`), `server-accounts`, `server-postgres`, `server-storage` and the SV-05 and AC-01 task. The release workflows: `docs/plans/archive/release-workflows/` (Prepare release, Publish beta, Promote stable, Publish stable; `scripts/release/`).

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docker-image part N from docs/plans/tasks/docker-image/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/docker-image` (the only feature worktree) | 2026-12-16 |
| Branch | `feat/docker-image` from `origin/develop` at `ee88ae6a`; each part pulls it first | 2026-12-16 |
| Commits | `<type>:[#264] summary` | 2026-12-16 |
| Pull request | #765 (draft; part 6 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #264 (SV-02); part sub-issues #759 to #764 (label `part`) | 2026-12-16 |
| Criteria | SV-02.1 to SV-02.9 (tests name them; the adviser ticks them at the fold) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/docker-image`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 32 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1 (the 1 MiB import at about 1,100 to 1,200 ms on a slower runner kind), RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and the core's auto layout timing test on macOS. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Dependencies pinned `=x.y.z`, only the features needed, `scripts/ci/crate-licenses.ts` passes. The server reads documents with `dbtablesketch-core` built without its `import` feature (D4).
- Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`; Vitest and Playwright tests name them in the title.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- Docker: never log in to a registry or push an image outside the release job (SV-02.1). The `Dockerfile` pins its base images by digest (`image:tag@sha256:...`) and uses the toolchain `rust-toolchain.toml` names and the wasm-bindgen CLI `scripts/ci/install-wasm-bindgen.ts` checks. Every action is pinned by commit SHA as in `ci.yml`. On the laptop at most one `docker build` and a short `docker run` at a time, never Playwright; CI runs the image tests.
- A part that adds or renames a CI job or workflow says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass.
- No user-visible change until part 6, which adds the `CHANGELOG.md` line. Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/docker-image/`.

## Shared result files

- `Dockerfile` and `.dockerignore` at the repository root.
- `.github/workflows/docker.yml`.
- `performance-budgets.json` (part 6 adds the `docker` block).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-healthcheck-command.md` | opus | #759 | `dbtablesketch healthcheck`: calls `/api/health` on the configured address with no shell or other tool, exits 0 on 200 and 1 otherwise (the binary half of SV-02.5) |
| 2 | `part-02-dockerfile.md` | opus | #760 | The `Dockerfile` and `.dockerignore`: WebAssembly, the server build of the app, the release binary with it embedded, a non-root runtime image with `/data`, port 8080, the health check and the OCI labels (SV-02.1 build half, SV-02.3, SV-02.4, SV-02.5, SV-02.8) |
| 3 | `part-03-docker-workflow.md` | opus | #761 | `docker.yml`: build on pull requests and `develop` (amd64, no push), the non-root and label checks, healthy within 30 seconds, a restart on the same volume keeping the admin, session and diagrams; a workflow test that only the release job logs in and pushes (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8 in CI) |
| 4 | `part-04-smoke-spec.md` | opus | #762 | A Playwright smoke spec against the running image (setup, sign in, a diagram, a table, a SQL import, a reload) in `docker.yml` (SV-02.6) |
| 5 | `part-05-release-images.md` | opus | #763 | The release job: tags worked out by one tested script, one manifest for amd64 and arm64 with the arm64 image built and health-checked on an arm64 runner, `--version` printing the tag's version, and a by-hand dry run that builds both without pushing (SV-02.2, SV-02.7) |
| 6 | `part-06-size-budget-and-ready.md` | opus | #764 | The `docker` size budget in `performance-budgets.json` and its check in `docker.yml`, the CHANGELOG line and the pull request ready (SV-02.9) |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Healthcheck command (SV-02.5)
- [ ] Part 2 Dockerfile (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8)
- [ ] Part 3 Docker workflow (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8)
- [ ] Part 4 Smoke spec (SV-02.6)
- [ ] Part 5 Release images (SV-02.2, SV-02.7)
- [ ] Part 6 Size budget and ready (SV-02.9)

## Decisions

- D1 (2026-12-16, adviser): the release images come from `docker.yml`'s release job, triggered by a published GitHub release (`release: published`) and by hand (`workflow_dispatch` with `dry_run`, default `true`); `release.yml` (DR-05, the binaries) is a separate task, so this one does not wait for it. A by-hand dry run builds and health-checks both architectures without logging in or pushing; the adviser runs it once on this branch before the merge, since no release happens in this task.
- D2 (2026-12-16, adviser): the runtime image has no shell (SV-02.5's health check needs none): a distroless or `scratch`-based image with a static (musl) or glibc-matched binary, chosen in part 2 by size and by what the binary needs (TLS roots for SV-08's GitHub request later), recorded there. The user is a numeric id other than 0 (65532, distroless's `nonroot`, unless part 2 records another).
- D3 (2026-12-16, adviser): the image's version is the repository's version (`Cargo.toml`, which Prepare release writes), so `dbtablesketch --version` prints the tag's version on a release; pull requests and `develop` build with the same version and their commit in the `revision` label.
- D4 (2026-12-16, adviser): the Docker workflow's jobs become required checks once they pass on this pull request (the adviser syncs them, as for `server tests (PostgreSQL 15)`).
- D5 (2026-12-16, part 1): `dbtablesketch healthcheck` exits 1 on a bad setting or a usage error too, not the binary's usual 2, since SV-02.5 asks for 1 on any failure and Docker keeps exit code 2 for itself. The command is not known until the arguments parse, so on a failed parse `main.rs` looks for the word `healthcheck` among the arguments; `--help` and `--version` still exit 0. The code lives in `src/healthcheck.rs` (not under `features/health/`, since it is a client of the endpoint, not part of it), and the server's `tokio` gains the `io-util` feature for the read and write (no new crate).

## Handoff

- Done: part 1. `dbtablesketch healthcheck` (`src/healthcheck.rs`: `check_health(address, timeout)`, `healthcheck_address(&settings)`, `HealthcheckProblem { NoAnswer, Status(u16), TimedOut }`, `HEALTHCHECK_TIMEOUT` of 5 seconds) sends one `GET /api/health HTTP/1.1` over `tokio::net::TcpStream` and reads the status line. It reads the same settings as the server (flags, `DBTABLESKETCH_*`, the settings file), asks `0.0.0.0` and `::` on `127.0.0.1` and `::1`, never opens the database, prints nothing on success and one stderr line on failure (`dbtablesketch: the server at 127.0.0.1:8080 did not answer`, `... answered 503`, `... did not answer in time`), exit 0 or 1 (D5). `tests/healthcheck.rs` has 9 SV-02.5 tests (listed in `otherTestFiles`), plus one unit test of the status line parser. Locally: fmt, clippy, `cargo test -p dbtablesketch-server` (all pass), `bun test scripts/ci`, `crate-licenses.ts`, prettier and lint pass; the web typecheck fails locally only because this worktree has no generated WASM modules (CI builds them).
- Left: parts 2 to 6. Part 2's `HEALTHCHECK` is `["CMD", "/usr/local/bin/dbtablesketch", "healthcheck"]` (or wherever the binary lands) with the image's `DBTABLESKETCH_HOST=0.0.0.0` and port 8080 in its environment, so the check needs no flags.
- Decisions: D5.
- Files: `crates/dbtablesketch-server/src/healthcheck.rs`, `src/config.rs` (`ServerCommand::Healthcheck`, `CommandLineSubcommand::Healthcheck`), `src/lib.rs`, `src/main.rs`, `Cargo.toml` (`tokio` `io-util`), `tests/healthcheck.rs`, `scripts/ci/server-tests-on-both-databases.ts`. No CI job added or renamed.
- Open questions: none.
