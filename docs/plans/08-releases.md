# 08 - Branches, versions and release channels

Status: draft (2026-11-29)

Copied from our SendMock project
(`https://github.com/shibbirweb/sendmock/blob/develop/docs/plan/16-website-and-releases.md`
Part 2, its workflows under `.github/workflows/` and `scripts/version.ts`),
adapted to DBTableSketch. Releases are cut by workflows, never by hand.

## Branches

| Branch | Role |
| --- | --- |
| `develop` | Beta line. All pull requests target it. Default branch until the first stable release |
| `main` | Stable line. Only receives merges from `develop` when a stable release is promoted. Default branch after the first stable release |
| `release/vX.Y.Z[-beta.N]` | Short-lived branches opened by the release workflows |
| `feat/*`, `fix/*`, `docs/*`, `chore/*` | Normal work, merged into `develop` by pull request |

Branch protection on `develop` and `main`: pull requests only, every check
must pass.

## Required checks

As in SendMock:
- Every job reports on every pull request: path filtering happens in a first
  `changes` job, and unaffected jobs run as fast no-ops instead of being
  skipped (a skipped required check would block merging forever)
- Each workflow ends with a `passed` gate job that fails unless every other
  job succeeded or was skipped
- Every check is marked required in a repository ruleset, and the ruleset's
  code scanning rule requires CodeQL results (a pull request that adds a
  code scanning alert cannot merge)
- Pull requests are merged with a merge commit, never squashed or rebased,
  so the branch's commit history is kept (decided 2026-11-29). Every commit
  lands on `develop`, so a CI job checks that the title and every commit
  message follow the commit format; the merge commit takes the pull
  request title. `develop` into `main` is a merge commit too
  (`12-phase-0.md`, W10)
- A test keeps workflows following these rules

## Versioning

- SemVer: betas `X.Y.Z-beta.N`, stables `X.Y.Z`
- Source of truth: the workspace `Cargo.toml` `[workspace.package] version`.
  `scripts/version.ts` (Bun) keeps every copy in sync (crates, `Cargo.lock`,
  `apps/web/package.json`, `website/package.json`, `packages/ui`, Docker
  labels); CI fails when they disagree
- The version is worked out, never typed: a person only picks the kind of
  release in the Prepare release workflow

### Bump choices

| `bump` | From stable `0.3.1` | From beta `0.4.0-beta.2` |
| --- | --- | --- |
| `beta` | next version the commits call for: `0.3.2-beta.1` (only `fix:`), `0.4.0-beta.1` (any `feat:`), `1.0.0-beta.1` (`feat!:` / `fix!:`) | `0.4.0-beta.3` |
| `patch` | `0.3.2-beta.1` | refused |
| `minor` | `0.4.0-beta.1` | refused |
| `major` | `1.0.0-beta.1` | `1.0.0-beta.1` |
| `stable` | refused (no beta to finish) | `0.4.0`, only when the beta is published and nothing untried landed on top |

Edge cases:
- No `v*` tag yet: the current version counts as stable `0.0.0`, so the
  first beta, made with `minor`, is `0.1.0-beta.1`
- `beta` is refused in both columns when no `feat:` or `fix:` commit (or
  their `!` forms) landed since the last tag: there is nothing for users to
  try. `docs:`, `test:`, `chore:`, `ci:` and `refactor:` commits never call
  for a release

Every stable goes through at least one beta. Release scripts read every `v*`
tag, not only tags reachable from the current branch.

## Changelog

[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format, written by
hand:
- Every user-visible change adds a line under `## [Unreleased]` in
  `CHANGELOG.md` in the same pull request, under `### Added`, `### Changed`,
  `### Fixed`, `### Removed` (plus `### Breaking changes` and
  `### Upgrade notes` when needed), written for users
- Docs, tests, chores, CI and refactors add nothing
- A beta's release notes are the `[Unreleased]` section as it is; Prepare
  release refuses a beta while it is empty
- A stable dates the section (`## [x.y.z] - YYYY-MM-DD`) and adds a new empty
  `[Unreleased]` above it
- Release notes come only from `CHANGELOG.md`: the GitHub release body, the
  release pull request and the website's `/changelog/` page
- Nobody edits a version number, a dated section or a release's notes by
  hand

```bash
bun scripts/version.ts show
bun scripts/version.ts check
bun scripts/version.ts next beta
bun scripts/version.ts bump minor
bun scripts/version.ts changelog
bun scripts/version.ts notes
bun scripts/version.ts notes 0.4.0
```

## Workflows

| Workflow | Trigger | Does |
| --- | --- | --- |
| `ci.yml` | push to `develop` / `main`, pull requests | Rust (fmt, clippy, tests on Linux and Windows, and on macOS on `main` only), WASM build and size budget, app and website (lint, typecheck, unit, Playwright, build), version check, docs check, acceptance check |
| `release-prepare.yml` (Prepare release) | manual on `develop`: `bump`, `dry_run` (default `true`, prints the version and notes only) | Refuses while CI on `develop` is not green, a code scanning alert is open or a release is in progress; works out the version, writes it everywhere, dates the changelog for a stable; opens `chore:[REL-N] release X.Y.Z[-beta.N]` from `release/vX.Y.Z[-beta.N]` with the notes as description. An optional `RELEASE_TOKEN` secret lets CI start on that pull request; without it the workflow asks to close and reopen it once |
| `beta-publish.yml` (Publish beta) | CI finished on `develop`; by hand is a dry run | Unpublished beta version on `develop`, CI passed on a push, no open code scanning alert: GitHub pre-release with `[Unreleased]` as body, checked word for word; then calls `release.yml`, which attaches the server archives, `SHA256SUMS` and `release-manifest.json` and calls `docker.yml` for the image (DR-05.7) |
| `stable-promote.yml` (Promote stable) | CI finished on `develop`; by hand is a dry run | Untagged stable version on `develop`: opens the `develop` to `main` pull request (merge commit, never squash) |
| `stable-publish.yml` (Publish stable) | CI finished on `main`; by hand is a dry run | Untagged stable on `main`, CI passed on a push, no open code scanning alert: GitHub release marked latest with its dated changelog section; then calls `release.yml`, which attaches the server archives, `SHA256SUMS` and `release-manifest.json` and calls `docker.yml` for the image (DR-05.7) |
| `release.yml` | called by the publish workflows, or by hand to rebuild; a dry run on pull requests that change it | Builds server binaries for every target (Linux `x86_64` and `aarch64` musl, macOS `aarch64` and `x86_64`, Windows `x86_64`; a beta without the macOS ones, which a run by hand for its tag adds once GitHub has a Mac free), `SHA256SUMS`, `release-manifest.json`, build provenance attestations and Docker images; runs the binary tests on every platform before anything is published; the version must match the tag; then starts `website.yml` so `/download/` shows the release (DR-05, WS-07). No code signing before the extra channels are decided |
| `docker.yml` | push to `develop`, pull requests, release | Builds and tests the image every time; publishes tags only from a release |
| `website.yml` | see `07-site.md` | Builds every docs version (each with its `/app/`) and deploys GitHub Pages |

Repository settings: allow GitHub Actions to create and approve pull
requests; Pages source GitHub Actions; container registry permissions.

## What each channel publishes

| Channel | Beta (from `develop`) | Stable (from `main`) |
| --- | --- | --- |
| GitHub Releases | pre-release `vX.Y.Z-beta.N` with server binaries and checksums | release `vX.Y.Z` marked latest |
| Docker (`ghcr.io/shibbirweb/dbtablesketch`) | `beta`, `X.Y.Z-beta.N` | `latest`, `X`, `X.Y`, `X.Y.Z` |
| Website and static mode app | `/next/` (and `/next/app/`) | `/` (and `/app/`); previous minor moves to `/vX.Y/` |
| More channels (Homebrew, Scoop, `.deb`, `.rpm`) | later, decided before 1.0 | later |

Static mode on `/app/` is the stable app; `/next/app/` is the beta app.

## In-app version and update check

- Both modes show the running version and channel (`stable`, `beta`,
  `edge`, `dev`) in Help > About, linking to the matching changelog entry
  and docs version (`/` or `/next/`)
- Static mode is always the version deployed with its site, so it needs no
  update check
- Server mode update check, as in SendMock: modes `off` (default, never
  calls out), `manual` (a Check for updates button) and `daily`; one
  unauthenticated request to the GitHub Releases API, cached 24 hours;
  stable installs are offered stables, beta installs the newer of beta and
  stable; shows the version, date, release notes and the upgrade command for
  the install method (Docker pull or binary download); "Could not check for
  updates" when GitHub cannot be reached, no retry loop

## Commit and pull request conventions

Conventional prefixes drive the version bump and changelog review: `feat:`,
`fix:`, `feat!:` / `fix!:` for breaking changes, `docs:`, `test:`, `chore:`,
`ci:`, `refactor:`, each with its ticket (`feat:[#12] add table groups`).
Release commits are `chore:[REL-N] release X.Y.Z[-beta.N]`. Pull request test
plans are plain bullet lists. Full rules are in `AGENTS.md`.

## Roadmap placement

- Phase 0 (repository setup, before the UI work): `develop` and `main`,
  branch protection and rulesets, `ci.yml`, `CHANGELOG.md`,
  `scripts/version.ts`, `website.yml` with a website skeleton and `/app/`,
  acceptance check script
- End of Phase 1: first beta `0.1.0-beta.1` (static mode editor) through the
  beta channel, made with Prepare release `bump: minor`
- Phase 1b: release workflows for the server binary and Docker image;
  update check
- Phases 2 to 4: a beta per phase or more often
- A beta after each milestone, `0.1.0-beta.1` first, run by the adviser
  after a dry run (owner, 2026-12-24)
- Before 1.0: macOS passes, its Rust tests and both binaries (owner,
  2026-12-24); no extra install channels for 1.0.0 (owner, 2026-12-24);
  first stable `1.0.0` promoted
  to `main`, which then becomes the default branch
- With the first stable release, the design preview leaves GitHub Pages
  (owner, 2026-12-01): set `PUBLIC_DESIGN_PREVIEW=false` for every Pages
  build in `website.yml` (stable builds already leave it out), and remove
  the sample diagram from the wiki pages; it stays in `bun run dev`
