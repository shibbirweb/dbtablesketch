# Part 3: Publish and stable

## Goal

The publish workflow (a merged release pull request publishes the pre-release with the section word for word) and the stable promote and stable publish workflows with their dry runs, with tests naming DR-04.2's body rule and DR-04.3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `release-design.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2 built Prepare release (`release-prepare.yml`, `scripts/release/release-decisions.ts`, `github-api.ts`, `release.ts`, 14 tests); every check passed on `ab741c8`. `release.ts` throws `ReleaseRefused` for refusals and prefixes other errors with `release.ts:`; reuse `readTagNames`, `readRepositoryFile`, `writeStepOutputs`. Steps after `id: print` carry `if: ${{ !inputs.dry_run }}`.
- (2026-12-11, adviser) `release-design.md` Workflows 2 to 4 (Publish beta, Promote stable, Publish stable) and its "For part 3" list; D6 (`RELEASE_TOKEN`, optional) still waits on the owner.

## Code

Files: `scripts/release/release-decisions.ts`, `scripts/release/release.ts`, `scripts/release/release-decisions.test.ts`, `.github/workflows/beta-publish.yml`, `stable-promote.yml`, `stable-publish.yml` (new), `release-design.md` (Result).

1. Exactly as `release-design.md` "For part 3" lists them, the workflows per Workflows 2 to 4, each with its `passed` gate, least permissions, actions pinned as in `release-prepare.yml`, and a `dry_run` input (default `true`) on the two stable workflows.
2. Tests named `DR-04.2 ...` (the publication decision; the body checked word for word against the `[Unreleased]` section) and `DR-04.3 ...` (the stable decisions, the promote plan), on fixed inputs.
3. Never run a workflow, push a tag or create a release (README rules).
4. Fill Result in `release-design.md` for Workflows 2 to 4.

Local checks: `bun test scripts/release scripts/ci/workflow-gates.test.ts`, `bun run check`, `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `ci/release-workflows`.
2. Follow the Code section; fill Result in `release-design.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#275] ...` or `test:[#275] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `release-design.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
