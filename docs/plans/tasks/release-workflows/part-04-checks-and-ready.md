# Part 4: Checks and ready

## Goal

Workflow-gate tests for the three workflows, the docs updated (`08-releases.md` Workflows), every check green, the pull request ready, and the steps for the owner's first beta in Handoff.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `release-design.md` (its "For part 4" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Parts 2 and 3 built `release-prepare.yml`, `beta-publish.yml`, `stable-promote.yml`, `stable-publish.yml` and `scripts/release/` with 27 tests (DR-04.1 to DR-04.4); every check passed on `647a079`. D9: the stable workflows have no `dry_run` input; a run by hand is always the dry run. Publication needs a version other than `0.0.0` without a tag, so merging this pull request publishes nothing (verified by the adviser on `decidePublication`).
- (2026-12-11, adviser) Pattern for the YAML test: `scripts/ci/website-workflow.test.ts` (`Bun.YAML.parse`).

## Code

Files: `scripts/release/release-workflows.test.ts` (new), `docs/plans/08-releases.md`, `release-design.md` (Result), this README's Handoff.

1. The YAML test exactly as `release-design.md` "For part 4" lists it, with part 3's changes: the publish steps' condition is `steps.trigger.outputs.is_publish == 'true' && steps.decision.outputs.should_act == 'true'`, and the trigger step passes `CI_CONCLUSION` and `CI_EVENT` from `github.event.workflow_run`; Prepare release's steps after `id: print` carry `if: ${{ !inputs.dry_run }}`.
2. `08-releases.md` Workflows: the four workflows as built (triggers, the dry runs, `RELEASE_TOKEN` optional with the reopen fallback, the `release/v*` branch, nothing attached until Phase 1b).
3. No CHANGELOG line (CI only).
4. Handoff, as the final summary for the fold: what each part built, and the owner's steps for the first beta (set `RELEASE_TOKEN` or plan to close and reopen the release pull request; run Prepare release with `dry_run`, then with `bump: minor` for real; merge the release pull request; check the pre-release body against `[Unreleased]`), and the dry runs the adviser starts after this pull request merges (Prepare release with `dry_run`, Promote stable and Publish stable by hand).
5. Push, read the commit's own checks, fix what this part broke. When every check passes: tick Status, commit, push, `gh pr ready 598`.

Local checks: `bun test scripts/release scripts/ci/workflow-gates.test.ts`, `bun run check`, `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `ci/release-workflows`.
2. Follow the Code section; fill Result in `release-design.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#275] ...` or `test:[#275] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 598`.

## Done when

- The Goal's output exists with tests naming its criteria, and `release-design.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
