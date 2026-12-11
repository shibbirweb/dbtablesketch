# Part 1: Design

## Goal

`release-design.md`: the Prepare release, publish, and stable promote and stable publish workflows step by step, from `docs/plans/08-releases.md` and `scripts/version.ts`, with the refusal checks (CI red, open code scanning alerts) and the dry runs, each step mapped to DR-04.1 to DR-04.4, plus the lists for parts 2, 3 and 4. No code changes.

## Read first

- `README.md` (rules, the `release-design.md` format, D3) and Handoff.
- `docs/plans/acceptance/08-distribution-website.md` lines 35 to 43 (DR-04).
- `docs/plans/08-releases.md` (all of it).
- `scripts/version.ts` and `scripts/version.test.ts` (the commands `show`, `check`, `next`, `bump`, `changelog`, `notes`).
- `.github/workflows/ci.yml` and `website.yml` (the pinned actions to reuse, the gate pattern), `scripts/ci/workflow-gates.ts`.

## Known facts

- (2026-12-11, adviser) No release workflow exists yet. `version.ts` keeps every version copy in sync from the workspace `Cargo.toml`, works out the next version from `v*` tags and commit prefixes, and prepares `CHANGELOG.md`; nobody types a version.
- (2026-12-11, adviser) The source process is SendMock's (`https://github.com/shibbirweb/sendmock`, its `.github/workflows/` and `docs/plan/16-website-and-releases.md`); fetch with `curl` into `~/prefetch/dbtablesketch/release-workflows/` and copy what fits, noting differences.
- (2026-12-11, adviser) `develop` and `main` are protected by the "Core Protection" ruleset (pull request, merge commit, every check and CodeQL results required): a workflow that opens the release pull request cannot push to `develop` directly; it pushes a `chore/release-*` branch and opens a pull request.
- (2026-12-11, adviser) Commit and pull request titles follow `chore:[REL-n] release x.y.z` (AGENTS.md); `scripts/ci/pr-check.ts` checks titles: check how it treats `REL-n` tickets.

## Code

No code. In `release-design.md`, one section per workflow:

- Prepare release (`workflow_dispatch`, inputs `bump` and `dry_run`): the refusal step first (DR-04.4: the latest `CI` run on `develop`'s head is green, through `gh api`; no open code scanning alert, through `gh api repos/.../code-scanning/alerts?state=open`), then `version.ts next`, then with `dry_run` print the version and the `[Unreleased]` notes and stop; else make REL-N (how: an issue labelled `release`, or a counter; pick one and say why), `version.ts bump` and `changelog`, push `chore/release-<version>`, open the pull request titled `chore:[REL-n] release <version>` whose body is the `[Unreleased]` section (DR-04.1).
- Publish (on a merged release pull request into `develop`, or on push of the release commit): tag `v<version>`, create the GitHub pre-release (beta) with `version.ts notes` as the body word for word (DR-04.2); what it builds or attaches per `08-releases.md` "What each channel publishes" for a beta (keep it to what exists today).
- Stable promote and stable publish (DR-04.3): promote merges `develop` into `main` through a pull request; publish tags and releases a stable from `main`; both with `dry_run` that prints and stops; no stable in Phase 1.
- Permissions per job, the actions to pin (reuse SHAs from `ci.yml`), how the workflow gates apply to `workflow_dispatch` workflows (read `workflow-gates.ts`).
- Under the sections: "For part 2" (files, script functions and their tests), "For part 3", "For part 4" (gate tests, docs), and questions as Q1, Q2 with a recommended option each.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `ci/release-workflows`.
2. Write `release-design.md` (clean stop point: after any section).
3. Add the three lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#275] the release workflows design`), push, wait for CI.

## Done when

- `release-design.md` covers the three workflows mapped to DR-04.1 to DR-04.4, with the lists for parts 2 to 4.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references and one SendMock source and confirm them.
- Tick this part in README Status and rewrite README Handoff.
