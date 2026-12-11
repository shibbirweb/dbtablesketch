# Part 2: Prepare release

## Goal

`.github/workflows/prepare-release.yml` and its script under `scripts/release/` (refusal checks, REL-N, the pull request body from `[Unreleased]`, `dry_run`), with tests naming DR-04.1 and DR-04.4.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `release-design.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1's `release-design.md` gives Workflow 1 (Prepare release) step by step, the Criteria map, the file and function list for this part ("For part 2") and D4 to D8: branch `release/v<version>`, REL-N from the tag count (D5), an optional `RELEASE_TOKEN` with a `github.token` fallback and a notice (D6, the owner may still add the secret), refuse a body past 65,536 characters (D7), Dependabot pull requests are not blockers (D8).
- (2026-12-11, adviser) The bump also runs `bun install --lockfile-only`, since `bun.lock` records each workspace's version.

## Code

Files: `scripts/release/release-decisions.ts`, `scripts/release/github-api.ts`, `scripts/release/release.ts`, `scripts/release/release-decisions.test.ts` (all new), `.github/workflows/release-prepare.yml` (new), `release-design.md` (Result).

1. The files exactly as `release-design.md` "For part 2" lists them, with the workflow per its Workflow 1 section; tests named `DR-04.1 ...` and `DR-04.4 ...` per the Criteria map, on fixed inputs (no network: `github-api.ts` is a thin layer the decisions do not import).
2. The workflow follows the gate rules (`scripts/ci/workflow-gates.ts`); if the gate rules need a change for `workflow_dispatch` workflows, make it with a test in `workflow-gates.test.ts` and say so in Handoff.
3. Never run the workflow or push a tag (README rules).
4. Fill Result in `release-design.md` for DR-04.1 and DR-04.4.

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
