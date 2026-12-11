# release-workflows Release workflows: Prepare release, publish, stable promote and publish (DR-04)

Delivers DR-04.1, DR-04.3 and DR-04.4 for the 0.1.0 milestone, and readies DR-04.2: Prepare release with `bump: minor` on `develop` opens `chore:[REL-N] release 0.1.0-beta.1` with the `[Unreleased]` section as its description (`dry_run` only prints the version and notes); merging it publishes the GitHub pre-release `v0.1.0-beta.1` with that section word for word (DR-04.2, ticked only after the real first beta, which the owner triggers); the stable promote and stable publish workflows exist and are tested with a dry run; releases are refused while CI is red or a code scanning alert is open. The design is in `docs/plans/08-releases.md` (Versioning, Bump choices, Changelog, Workflows, What each channel publishes) and `scripts/version.ts` already shows, checks, bumps and writes the changelog and notes (`version.test.ts`). No release workflow exists yet (`.github/workflows/` has `ci.yml` and `website.yml`). Independent of the canvas task running beside it.

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue release-workflows part N from docs/plans/tasks/release-workflows/README.md.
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
| Worktree | `worktrees/release-workflows` (a CI task beside the canvas task; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `ci/release-workflows` from `origin/develop` at `19a7488`; every part pulls it first | 2026-12-11 |
| Commits | `ci:[#275] summary` (or `feat:`/`test:` for scripts; DR-04 is #275) | 2026-12-11 |
| Pull request | #598 (draft; part 4 marks it ready) | 2026-12-11 |
| CI | every part (a workflow change runs every job) | 2026-12-11 |
| Issues | #275; part sub-issues #594 to #597 (label `part`) under #275, in the Parts table | 2026-12-11 |
| Criteria | DR-04.1 to DR-04.4 in `docs/plans/acceptance/08-distribution-website.md` (DR-04 at line 35) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `ci/release-workflows`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never publish a release, push a tag, create a release or run a release workflow for real: only dry runs and tests. The first beta is the owner's step after this plan (AGENTS.md: releases are cut by workflows; publishing is outward-facing).
- Every workflow follows the gate rules (`scripts/ci/workflow-gates.ts`, `bun test scripts/ci/workflow-gates.test.ts`); actions pinned to full commit SHAs with the version in a comment; least permissions per job; a new tool is AGPL-compatible. A part that adds or renames a job in `ci.yml` runs `bun scripts/ci/sync-required-checks.ts <pull request>` (dry run) and writes in Handoff what the adviser must apply.
- Never edit a version number, a dated changelog section or release notes by hand (AGENTS.md).
- Do not touch `features/canvas/` or the app code (the canvas task changes it now).
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `release-design.md` | part 1 writes, parts 2 to 4 fill Result | The three workflows step by step (triggers, inputs, permissions, jobs, the `version.ts` commands each runs, how REL-N is made, how `dry_run` short-circuits, how CI red and open code scanning alerts are detected and refuse), each mapped to DR-04.1 to DR-04.4, with the SendMock sources and what differs here |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-design.md` | opus | #594 | `release-design.md`: the Prepare release, publish and stable promote and publish workflows step by step from `08-releases.md` and `version.ts`, with the refusal checks and the dry runs, and the lists for parts 2 to 4 |
| 2 | `part-02-prepare-release.md` | opus | #595 | `.github/workflows/prepare-release.yml` and its script under `scripts/release/` (refusal checks, REL-N, the pull request body from `[Unreleased]`, `dry_run`), with tests naming DR-04.1 and DR-04.4 |
| 3 | `part-03-publish-and-stable.md` | opus | #596 | The publish workflow (a merged release pull request publishes the pre-release with the section word for word) and the stable promote and stable publish workflows with their dry runs, with tests naming DR-04.2's body rule and DR-04.3 |
| 4 | `part-04-checks-and-ready.md` | sonnet | #597 | Workflow-gate tests for the three workflows, the docs updated (`08-releases.md` Workflows, `docs/plans/README.md` if a doc is added), every check green, the pull request ready, and the steps for the owner's first beta in Handoff |

The parts run one at a time, in order.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Design (2026-12-11, `release-design.md`)
- [x] Part 2 Prepare release (2026-12-11, `release-prepare.yml`, `scripts/release/`)
- [ ] Part 3 Publish and stable
- [ ] Part 4 Checks and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `ci/release-workflows`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 to 3 on Opus, part 4 on Sonnet. Reason: workflow design, permissions and refusal rules need care; part 4 is tests and docs from listed steps.
- D3 (2026-12-11): workflow_dispatch workflows can only be run from the default branch once merged, so this plan proves them with script tests and a dry run the adviser starts after the merge (DR-04.1's `dry_run`, DR-04.3's dry runs); DR-04.2 is ticked after the owner's first beta. Reason: no release may be published from a branch or by a part session.
- D4 (2026-12-11, part 1): the workflow files and the release branch follow `08-releases.md`: `release-prepare.yml`, `beta-publish.yml`, `stable-promote.yml`, `stable-publish.yml`, and the branch `release/vX.Y.Z[-beta.N]`, not the `prepare-release.yml` in the Parts table or the `chore/release-*` in part 1's Code. Reason: the design doc names them, as SendMock does.
- D5 (2026-12-11, part 1): REL-N is one more than the number of `v*` tags (REL-1 for the first beta). Reason: no extra state, the same on every re-run, proven in SendMock; `pr-check.ts` already accepts `[REL-n]`.
- D6 (2026-12-11, part 1, assumed; Q1 in `release-design.md`): an optional `RELEASE_TOKEN` secret opens the release and promote pull requests so CI starts; without it the workflow falls back to `github.token` and prints a notice to close and reopen the pull request. Reason: a pull request opened with `GITHUB_TOKEN` starts no workflow; same as SendMock; the owner can add the token later.
- D7 (2026-12-11, part 1, assumed; Q2): Prepare release refuses when the notes pass the 65,536 character pull request body limit, never cutting them. Reason: the body must be the section word for word; it is 34,262 characters today.
- D8 (2026-12-11, part 1, assumed; Q3): open Dependabot pull requests do not block a release. Reason: DR-04.4 names only CI and code scanning, and Dependabot pull requests here are redone as `chore/*` pull requests and closed.

## Handoff

Each part replaces this section when it ends.

- Done: part 2. CI green on `48e0112` (29 checks, CodeQL too; `performance` first missed PF-03.1 at 1138 ms against 1000 ms for the 1 MB SQL import, a slow runner since this part changed no app code and develop passes it, and passed on a re-run). `.github/workflows/release-prepare.yml` (Prepare release: `bump`, `dry_run` default `true`, jobs `prepare` and `passed`, `permissions: {}` at the top), `scripts/release/release-decisions.ts` (`findNextReleaseNumber`, `planReleasePullRequest`, `ReleaseReadiness`, `findReleaseBlockers`, `findUnpublishedVersion`, `readReleaseBody`, `pullRequestBodyLimit`, `releaseBodyProblem`), `scripts/release/github-api.ts` (`fetchGitHubJson`, `fetchCiConclusion`, `fetchOpenReleasePullRequestNumbers`, `fetchCodeScanningAlerts`), `scripts/release/release.ts` (`readiness`, `release-number`, `release-body <version>`, `release-pull-request <version>`), 14 tests in `release-decisions.test.ts` (DR-04.1 and DR-04.4). Result for Workflow 1 filled in `release-design.md`.
- Left: part 3 (Publish beta, Promote stable, Publish stable: adds `decidePublication`, `findReleaseBodyDifferences`, `planPromotePullRequest` and the `decide`, `code-scanning`, `check-release-body`, `promote-pull-request` commands to the files above), part 4 (workflow tests, docs, ready).
- Decisions: none new. Changes from the design, recorded in its Result: design steps 6 and 7 are one `print` step (no `dry_run` condition; the dry run also shows the title and the body size refusal), so part 4 tests that every step after `id: print` has `if: ${{ !inputs.dry_run }}`; `releaseBodyProblem` also refuses empty notes; checkout has `persist-credentials: false` and the open step pushes with an `x-access-token` URL; the CI runs query adds `event=push`. The gate rules needed no change.
- Files: `.github/workflows/release-prepare.yml`, `scripts/release/*.ts`, `release-design.md`, this README.
- Open questions: none new; D6 (`RELEASE_TOKEN`) still waits on the owner. Note for part 3: `release.ts` throws `ReleaseRefused` for refusals (printed as is) and prefixes other errors with `release.ts:`; reuse `readTagNames`, `readRepositoryFile`, `writeStepOutputs` there. Base drift: `origin/develop` has two docs-only fold commits past `19a7488` (`82dd166`, `bacc6da`); nothing here depends on them.
