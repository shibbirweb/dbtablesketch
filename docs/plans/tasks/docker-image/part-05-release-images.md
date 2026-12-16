# Part 5: the release images

## Goal

The release job in `docker.yml` (D1: a published release, or by hand with `dry_run`): the tags worked out by one script (`scripts/release/docker-tags.ts` or beside the release scripts) with tests for a beta and a stable version (beta: `beta`, `X.Y.Z-beta.N`; stable: `latest`, `X`, `X.Y`, `X.Y.Z`); `linux/amd64` and `linux/arm64` built on their own runners (the arm64 one on an arm64 runner) and each health-checked, then one manifest; `dbtablesketch --version` in the image printing the tag's version; the registry login and push only when not a dry run. The adviser runs the dry run once on this branch.

## Read first

1. This plan's README (Rules, Decisions D1, D3, D4, D6 to D10, Handoff: part 3's workflow).
2. `docs/plans/acceptance/07-platform.md`, SV-02.2 and SV-02.7; `docs/plans/08-releases.md` (Workflows; What each channel publishes: beta `beta`, `X.Y.Z-beta.N`; stable `latest`, `X`, `X.Y`, `X.Y.Z`).
3. `.github/workflows/docker.yml` (part 3: `docker changes`, `docker image`, `docker passed`), `scripts/ci/docker-workflow.test.ts`, `scripts/ci/docker-image-checks.ts` (its `--run` checks, reused for each architecture's health check).
4. `.github/workflows/beta-publish.yml` and `stable-publish.yml` (how a release is published, the `passed` gate, the dry run by hand), `scripts/release/` (`grep -n "export function" scripts/release/*.ts`: how the version and channel are read) and `scripts/version.ts` (`workspaceVersion`).
5. `Dockerfile` (build arguments `VERSION`, `REVISION`, `APP_CHANNEL`, D8).

## Known facts

1. Checked 2026-12-16 on `ac845061`: Publish beta and Publish stable create the GitHub release with the workflow token (`GH_TOKEN: ${{ github.token }}`), and GitHub starts no workflow from an event that token causes, so `release: published` never reaches `docker.yml`. D10: `docker.yml` gains `on: workflow_call` (inputs `version`, `channel` `beta` or `stable`, `dry_run`), and each publish workflow calls it after the release is published (a job with `uses: ./.github/workflows/docker.yml` and `secrets: inherit` or the token it needs, `permissions: packages: write` on that job only). A dry run runs on pull requests that change `docker.yml`, the `Dockerfile` or the tags script (a `docker-release` area in `changes.ts`, or the existing `docker` area if simpler, recorded) and never logs in or pushes.
2. The tags script, `scripts/release/docker-tags.ts` (beside the release scripts, with `docker-tags.test.ts`): `dockerTags(version)` gives beta `["beta", "X.Y.Z-beta.N"]` and stable `["latest", "X", "X.Y", "X.Y.Z"]` for `ghcr.io/shibbirweb/dbtablesketch`; a version that is neither is an error. Tests named `SV-02.2` cover `0.2.0-beta.3` and `1.4.2`, and a refused `1.4`.
3. SV-02.7: one job per architecture on its own runner (`ubuntu-24.04` for `linux/amd64`, `ubuntu-24.04-arm` for `linux/arm64`; check the arm runner label is offered to this public repository on the day and record the source), each builds the image with `VERSION` (the release version), `REVISION` (the release commit), `APP_CHANNEL` (`beta` or `stable`, D8), runs `docker-image-checks.ts` (configuration and `--run` health), checks `docker run --rm <image> --version` prints `dbtablesketch <version>` (SV-02.2, D3), and, unless a dry run, pushes the image by digest; a last job (`needs` both) makes one manifest list with `docker buildx imagetools create`, tagged with every tag of fact 2, and inspects it (two platforms). Pull requests and `develop` keep building `linux/amd64` only in `docker image`.
4. Login and push only in the release jobs keyed `release` or `release-*` (`docker-workflow.test.ts` allows only those; widen the test's rule to that prefix and keep its other checks); the workflow's default permissions stay `contents: read`; `docker/login-action` with `registry: ghcr.io`, `username: ${{ github.actor }}`, `password: ${{ secrets.GITHUB_TOKEN }}`.
5. The new jobs' names start with `docker` (for example `docker release (linux/amd64)`, `docker release (linux/arm64)`, `docker release manifest`); they report as no-ops when neither a call nor a dry-run change runs them, and join `docker passed`'s `needs` (D4).
6. Nothing is published in this task (no release happens). The adviser checks the dry run on this pull request: both architectures built and healthy, the version printed, no login.

## Code

Files: `.github/workflows/docker.yml`, `.github/workflows/beta-publish.yml` and `stable-publish.yml` (the call), `scripts/release/docker-tags.ts` and its test, `scripts/ci/docker-workflow.test.ts`, `scripts/ci/changes.ts` if an area is added, `scripts/ci/workflow-gates.test.ts` if it counts jobs, this plan's README.

1. The tags script and tests (fact 2).
2. `docker.yml`'s `workflow_call` and the release jobs (facts 1, 3 to 5); the publish workflows' call (fact 1); their own tests (`scripts/release/*.test.ts` or `website-workflow.test.ts`-style checks) updated so the call is expected.
3. `docker-workflow.test.ts` (fact 4), titles `SV-02.1 ...`, `SV-02.7 ...`.
4. Handoff: the dry run's result on this pull request's head (both architectures, times), the new job names for D4, and the arm runner's source.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.2 and SV-02.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
