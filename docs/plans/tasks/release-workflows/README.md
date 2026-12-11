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
| Pull request | (draft, opened by the adviser; part 4 marks it ready) | 2026-12-11 |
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
- [ ] Part 1 Design
- [ ] Part 2 Prepare release
- [ ] Part 3 Publish and stable
- [ ] Part 4 Checks and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `ci/release-workflows`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 to 3 on Opus, part 4 on Sonnet. Reason: workflow design, permissions and refusal rules need care; part 4 is tests and docs from listed steps.
- D3 (2026-12-11): workflow_dispatch workflows can only be run from the default branch once merged, so this plan proves them with script tests and a dry run the adviser starts after the merge (DR-04.1's `dry_run`, DR-04.3's dry runs); DR-04.2 is ticked after the owner's first beta. Reason: no release may be published from a branch or by a part session.

## Handoff

Each part replaces this section when it ends.

- Done: plan drafted.
- Left: parts 1 to 4.
- Decisions: D1 to D3.
- Files: this README and the part files.
- Open questions: none.
