# Part 4: the publish workflows call release.yml, and the pull request ready

## Goal

Publish beta and Publish stable call `release.yml` for their new release, built from the tag's commit, and `release.yml` calls `docker.yml` for the image tags of SV-02.2 so the image push also needs every build and smoke test; a run by hand for an existing tag rebuilds and replaces its assets; the workflow tests; the CHANGELOG line; the pull request description and `gh pr ready` (DR-05.7, DR-05.8).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05.
3. `.github/workflows/release.yml` (all jobs, the `workflow_call` and `workflow_dispatch` inputs, `verify_image`), `.github/workflows/beta-publish.yml` and `stable-publish.yml` (the `publish` job's outputs and the `docker` job that calls `docker.yml` today), `.github/workflows/docker.yml` (`workflow_call` inputs; which ref its jobs check out), `scripts/release/release-assets.ts` (`plan`, `binaryReleasePlan`), `scripts/release/release-workflows.test.ts`.

## Known facts

1. Nothing is published from this branch (Rules); the publish half is proven by the workflow tests and the dry run.
2. Checked 2026-12-17: Publish beta and Publish stable each have a `docker` job that calls `docker.yml` with `version`, `channel`, `revision` (`github.event.workflow_run.head_sha || github.sha`) and `dry_run`, granting `contents: read`, `packages: write`, `id-token: write`, `attestations: write` (D11). A called workflow's job gets no more permissions than its caller's job.
3. `develop` now has the update check (`DBTABLESKETCH_CHANNEL`, #781); this branch is based on the commit before it. Merge `develop` first (Rules: the merge message), so the binaries read the channel; the source-code-link task (SV-09, not merged yet) adds `DBTABLESKETCH_COMMIT` and `DBTABLESKETCH_RELEASE_TAG`, which `release.yml` already sets.

## Code

Files: `.github/workflows/{release.yml, beta-publish.yml, stable-publish.yml}`, `scripts/release/release-assets.ts` and its test, `scripts/release/release-workflows.test.ts`, `CHANGELOG.md`, this README.

1. `git fetch && git merge origin/develop -m "chore:[#276] merge develop into feat/release-build"`.
2. `release.yml` calls `docker.yml` (DR-05.7, DR-05.8): a job `docker` (`release docker image`) with `needs: [changes, app, build]` (so the image push also waits for every build and smoke test), the four permissions of D11, `uses: ./.github/workflows/docker.yml` with `version`, `channel`, `revision` and `dry_run` from `needs.changes.outputs`; `verify` then `needs` it too and passes the image check (`verify_image` true only when the image was pushed in this run). `passed.needs` gains `docker`. On a pull request dry run the called workflow's release jobs do what they do today on a dry run (build and check, no push).
3. Publish beta and Publish stable: the `docker` job becomes a `release` job calling `release.yml` (not `docker.yml`) with `version`, `channel`, `revision` (the tag's commit) and `dry_run` (true when nothing was published), granting everything the called jobs ask for (`contents: write`, `packages: write`, `id-token: write`, `attestations: write`). Their `passed` jobs need it. Keep each workflow's other behavior and its tests as they are.
4. Every job of `release.yml` that checks out code checks out `revision` (`ref:`) when called or dispatched, so the binaries, the archives and the image are all built from the tag's commit (DR-05.7).
5. A run by hand for an existing tag (DR-05.8): `workflow_dispatch` with `tag` (for example `v0.2.0-beta.1`) is a real rebuild: `release-assets.ts plan` reads it (version from the tag, channel `beta` for `-beta.N` else `stable`, revision the tag's commit from `git rev-parse "$TAG^{commit}"`, not a dry run, release tag the input), `check-tag` runs against the tag's own repository version, and `publish` replaces the release's assets with `--clobber` (it never creates a release; it fails when the tag has no release). An empty `tag` stays a dry run. Unit tests for the plan: a dispatch with a beta tag, a stable tag, an empty tag.
6. `release-workflows.test.ts`: `DR-05.7 Publish beta and Publish stable call release.yml for their release` (the `uses`, the `with` values, the permissions); `DR-05.8 the image push waits for every build and smoke test` (`release.yml`'s `docker` job needs `build`) and `a run by hand rebuilds an existing tag without creating a release`; the DR-05.9 writing-jobs list now `["publish", "docker"]` (or what part 3's helper calls it); the DR-04.1 permissions test lists the new job.
7. `CHANGELOG.md` under `## [Unreleased]`, for users: each release now comes with the server for Linux (x86_64 and ARM), macOS (Apple silicon and Intel) and Windows, with `SHA256SUMS`, a `release-manifest.json` and build provenance attestations, each binary tested on its own system before anything is published.
8. Pull request #790: `gh pr edit 790 --body-file <file in ~/prefetch/dbtablesketch/release-build/>` (what it does, the decisions in short, the CI jobs added and that only `release passed` should be required, a plain bullet test plan, no "Closes #276"), then `gh pr ready 790` once every check on the head commit passes.

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DR-05.7 and DR-05.8 workflow tests pass, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
