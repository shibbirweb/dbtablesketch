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
- [x] Part 2 Dockerfile (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8)
- [x] Part 3 Docker workflow (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8)
- [ ] Part 4 Smoke spec (SV-02.6)
- [x] Part 5 Release images (SV-02.2, SV-02.7)
- [ ] Part 6 Size budget and ready (SV-02.9)

## Decisions

- D1 (2026-12-16, adviser): the release images come from `docker.yml`'s release job, triggered by a published GitHub release (`release: published`) and by hand (`workflow_dispatch` with `dry_run`, default `true`); `release.yml` (DR-05, the binaries) is a separate task, so this one does not wait for it. A by-hand dry run builds and health-checks both architectures without logging in or pushing; the adviser runs it once on this branch before the merge, since no release happens in this task.
- D2 (2026-12-16, adviser): the runtime image has no shell (SV-02.5's health check needs none): a distroless or `scratch`-based image with a static (musl) or glibc-matched binary, chosen in part 2 by size and by what the binary needs (TLS roots for SV-08's GitHub request later), recorded there. The user is a numeric id other than 0 (65532, distroless's `nonroot`, unless part 2 records another).
- D3 (2026-12-16, adviser): the image's version is the repository's version (`Cargo.toml`, which Prepare release writes), so `dbtablesketch --version` prints the tag's version on a release; pull requests and `develop` build with the same version and their commit in the `revision` label.
- D4 (2026-12-16, adviser): the Docker workflow's jobs become required checks once they pass on this pull request (the adviser syncs them, as for `server tests (PostgreSQL 15)`).
- D5 (2026-12-16, part 1): `dbtablesketch healthcheck` exits 1 on a bad setting or a usage error too, not the binary's usual 2, since SV-02.5 asks for 1 on any failure and Docker keeps exit code 2 for itself. The command is not known until the arguments parse, so on a failed parse `main.rs` looks for the word `healthcheck` among the arguments; `--help` and `--version` still exit 0. The code lives in `src/healthcheck.rs` (not under `features/health/`, since it is a client of the endpoint, not part of it), and the server's `tokio` gains the `io-util` feature for the read and write (no new crate).
- D6 (2026-12-16, part 2): the runtime is `gcr.io/distroless/cc-debian12:nonroot` (glibc, CA certificates, user 65532, no shell) with the builder on `rust:1.100.1-slim-bookworm`, as Known fact 2 recommends. The first local build (linux/arm64): 53.5 MB unpacked, about 15.9 MB gzip (`docker save | gzip | wc -c`). A static musl build was not tried: the laptop takes one build per part, and it would save only part of distroless's few MB of glibc while needing a musl C toolchain for the bundled SQLite.
- D7 (2026-12-16, part 2): `scripts/ci/wasm-bindgen-version.ts` gains the Linux arm64 archive (`aarch64-unknown-linux-musl`, sha256 `99ffc93c...`, the release's `.sha256sum` equal to a download's `shasum -a 256`), since the image's build stage runs `install-wasm-bindgen.ts` on the build platform: Docker on Apple silicon and part 5's arm64 runner are Linux arm64. Its test checks the lookup.
- D8 (2026-12-16, part 2): the `Dockerfile` takes `ARG APP_CHANNEL=dev`, passed to the app build as `PUBLIC_APP_CHANNEL`, so part 5's release images can build as `beta` or `stable` (the stable channel leaves out the design preview); pull requests and `develop` keep `dev`.
- D9 (2026-12-16, part 3): `scripts/ci/changes.ts` gains a `docker` area (the core, server and wasm crates, `apps/web/`, `packages/`, the Cargo and Bun manifests and locks, `rust-toolchain.toml`, `.cargo/`, `tsconfig.base.json`, `website/package.json`, `Dockerfile`, `.dockerignore`, the WebAssembly build scripts and `docker-image-checks.ts`; `.md` files excluded; a workflow change runs it, as every area). The `revision` label is `github.sha`, the commit the job checks out and builds (a pull request's merge commit). The run check publishes on `127.0.0.1:<port>` (`--port`, default 8080) and reads the process user with `docker top <container> -o pid,uid` (docker top needs the pid column) and the database file's owner from `docker cp <container>:/data/dbtablesketch.sqlite3 -`'s tar header, since the image has no shell.
- D10 (2026-12-16, adviser, changes D1): Publish beta and Publish stable create releases with the workflow token, and GitHub starts no workflow from an event that token causes, so `release: published` never reaches `docker.yml`. Instead `docker.yml` has `on: workflow_call` and each publish workflow calls it after publishing; its release jobs run as a dry run (no login, no push) on pull requests that change the image's release files. Part 5 runs before part 4: the smoke spec creates a diagram through the start page, which the `server-saving` task replaces with the launchpad, so part 4 waits for that task to merge and brings `develop` in first.

- D11 (2026-12-16, part 5): how the release jobs are wired. (a) A new `dockerRelease` area in `scripts/ci/changes.ts` (not the `docker` area, so app and core changes do not pay for two more image builds on every pull request): `docker.yml`, `beta-publish.yml`, `stable-publish.yml`, `Dockerfile`, `.dockerignore`, `scripts/release/docker-tags.ts` and the image and wasm-bindgen scripts; unlike the other areas, a change to another workflow does not set it. (b) `docker.yml`'s `workflow_call` takes a fourth input, `revision` (the release commit, which the release jobs check out and label), next to `version`, `channel` and `dry_run` (default `true`); a call with an empty `version` builds nothing, and a call skips the `docker image` job (its `docker` output is `false`). (c) `workflow_dispatch` on `docker.yml` (no inputs) is always a dry run of both architectures on the branch's own version, for the adviser's by-hand run. (d) `scripts/release/docker-tags.ts plan` makes the decision (tested); `tags <version> --channel <channel>` prints the references and refuses a version of the other channel. (e) Each architecture builds and loads `dbtablesketch:release`, runs the configuration and `--run` checks, then (not a dry run) builds again from the cache and pushes by digest (`provenance: false`, `sbom: false`, so the list holds exactly the two platforms); the digests go to the manifest job as artifacts `docker-digest-<architecture>`. (f) The publish workflows' `publish` job gains outputs `docker_version` (the version when there is one to publish) and `is_published`; their new `docker` job calls `docker.yml` with `dry_run: is_published != 'true'`, so a by-hand dry run with a version pending builds and checks both images without pushing. (g) `docker-image-checks.ts`'s configuration checks also run `<image> --version` (SV-02.2), in the `docker image` job too. (h) The arm64 runner: `ubuntu-24.04-arm` is listed among the standard GitHub-hosted runners for public repositories (docs.github.com, Actions, GitHub-hosted runners reference, read 2026-12-16).
- D12 (2026-12-16, part 5): `server tests (PostgreSQL 15)` failed twice on `2104703d` (a re-run too), each time on different tests (`sv_02_5_the_port_comes_from_the_environment_too`, then `sv_01_8_...` and `sv_01_9_...`): `fresh_data_folder` asserted that `target/tmp/<test>-<process id>/data` did not exist, but the job's restored `target/` cache keeps the folders of an earlier successful run, and a fresh runner's process ids repeat. No part caused it; part 5's workflow change only made the job run. Fixed here because it blocks every check passing: `crates/dbtablesketch-server/tests/common/mod.rs`'s `fresh_data_folder` removes such a leftover folder first (one test per name runs per process, so a folder with its own name and process id can only be left from an earlier run).

## Handoff

- Done: part 5. CI on `ff735d42`: all 38 check runs pass (`rust (macos-latest)` was not picked up by a macOS runner and passed on one re-run; `server tests (PostgreSQL 15)` passes with the D12 fix). On `2104703d` every Docker job had passed already, including the dry run of both release jobs (below). `scripts/release/docker-tags.ts` (`dockerTags`, `imageReferences`, `releaseChannelOf`, `releaseImagePlan`; CLI `tags` and `plan`) with `docker-tags.test.ts` (SV-02.2 beta `0.2.0-beta.3`, stable `1.4.2`, refused `1.4`; SV-02.7 and SV-02.1 plan cases). `docker.yml`: `workflow_dispatch`, `workflow_call` (D11), the release plan in `docker changes`, jobs `release` (matrix, names `docker release (linux/amd64)` on `ubuntu-24.04` and `docker release (linux/arm64)` on `ubuntu-24.04-arm`) and `release-manifest` (`docker release manifest`), both in `docker passed`'s `needs`; login and push only in them and only when `release_dry_run != 'true'` (tested). `beta-publish.yml` and `stable-publish.yml`: new `docker` job calling `docker.yml` (names `publish beta docker image`, `publish stable docker image`), in their `passed` gates. Local: `bun test scripts/ci scripts/release` 175 pass, format, lint and the root typecheck pass (the app typecheck fails only for the unbuilt WebAssembly modules), `actionlint` clean on the three workflows. No local `docker build` (the `Dockerfile` did not change; CI builds both architectures as this pull request's dry run). Rust: only the D12 test helper; `cargo clippy -p dbtablesketch-server --all-targets --locked -- -D warnings` and `cargo test -p dbtablesketch-server --locked` pass, `cargo clean` ran.
- Dry run on `2104703d` (pull request merge commit `32c0f0d5`, version `0.0.0`, channel `stable`): `docker release (linux/amd64)` 5 min 1 s and `docker release (linux/arm64)` 5 min 26 s, each built, every image check passed (`--version` printed `dbtablesketch 0.0.0`), healthy after 5.4 s and 5.2 s (amd64), 5.3 s and 5.2 s (arm64), the login, push and digest steps skipped; `docker release manifest` 8 s, printed the four tags a release would give.
- For the adviser (D4): new required checks once they pass: `docker release (linux/amd64)`, `docker release (linux/arm64)`, `docker release manifest`. This pull request changes `docker.yml`, so its own CI runs the dry run; a by-hand run is `gh workflow run docker.yml --ref feat/docker-image`.
- For part 4: unchanged from part 3's notes (start the image after the run check in `docker image` or a new `docker ...` job gated on `needs.changes.outputs.docker == 'true'`, joined to `docker passed`; Playwright jobs on ubuntu-24.04, `workflow-gates.test.ts` counts 5 Chromium jobs). On a call from a publish workflow `docker image` is skipped by design (D11 b).
- For part 6: the size check belongs in `docker image` (linux/amd64); the release jobs need not repeat it.
- Left: parts 4 and 6.
- Decisions: D11, D12.
- Files: `scripts/release/docker-tags.ts` and its test, `.github/workflows/docker.yml`, `beta-publish.yml`, `stable-publish.yml`, `scripts/release/release-workflows.test.ts`, `scripts/ci/docker-workflow.test.ts`, `scripts/ci/docker-image-checks.ts` and its test, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`, `crates/dbtablesketch-server/tests/common/mod.rs` (D12), this README. New CI jobs: `docker release (linux/amd64)`, `docker release (linux/arm64)`, `docker release manifest`.
- For the adviser: commit `ff735d42` also carries your uncommitted draft of `part-06-size-budget-and-ready.md` (its Code section), which `git add -A` picked up from the worktree while this part ran; it is unchanged, and history was not rewritten. That draft cites "D12" for part 4 running after part 6, but D12 is now this part's test folder fix: give that decision the next free number (D13) and update the draft's references.
- Open questions: none.
