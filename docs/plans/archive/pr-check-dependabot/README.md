# pr-check-dependabot The pr check accepts Dependabot's pull requests (#515)

Delivers PROGRESS.md Next up 2, the first of the Phase 0 review's gaps the owner chose to plan (2026-12-10): Dependabot's pull requests (#491, open) fail the `pr` check, against `12-phase-0.md` W3 ("the check accepts that form for Dependabot"). Two causes (#515): the title's `chore:[#310]: ...` form is accepted only for commit subjects, because the check gets no author for the title; and every Dependabot commit ends with `Signed-off-by: dependabot[bot] <support@github.com>`, which the trailer rule refuses. Not in this plan: Dependabot security updates (#513, an owner setting), test results for the acceptance check (#514).

The work is one short part. Run it in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue pr-check-dependabot part N from docs/plans/tasks/pr-check-dependabot/README.md.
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
| Worktree | `worktrees/pr-check-dependabot` (a maintenance worktree beside the low zoom feature) | 2026-12-10 |
| Branch | `ci/pr-check-dependabot` from `origin/develop` at `976727d`; the part pulls it first | 2026-12-10 |
| Commits | `ci:[#515] summary` | 2026-12-10 |
| Pull request | #531 (draft; part 1 marks it ready) | 2026-12-10 |
| CI | every part (a change to `ci.yml` runs every job) | 2026-12-10 |
| Issues | #515; part sub-issue #530 (label `part`) | 2026-12-10 |
| Criteria | DR-02.5 in `docs/plans/acceptance/08-distribution-website.md` (the `pr` check; its tests are `scripts/ci/pr-check.test.ts`, already ticked) | 2026-12-10 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `ci/pr-check-dependabot`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issue; the adviser closes it once it has checked the part.
- The exceptions are for Dependabot only (the author `dependabot[bot]`); every other author meets the same rules as before, and no existing test is weakened.
- Never comment on or change #491; the adviser asks Dependabot to rebase it after the merge.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the adviser needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-dependabot-title-and-sign-off.md` | sonnet | #530 | `pr-check.ts` checks the title with the pull request's author and accepts Dependabot's `Signed-off-by` line on its own commits; tests naming DR-02.5; `ci.yml` passes the author; the pull request ready |

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Dependabot title and sign-off

## Decisions

- D1 (2026-12-10): one part on Sonnet, on a `ci/*` branch in a maintenance worktree beside the low zoom feature. Reason: a small rule change with exact steps; AGENTS.md allows one maintenance worktree beside a feature.
- D2 (2026-12-10): only the exact line `Signed-off-by: dependabot[bot] <support@github.com>` is accepted, and only in a commit whose author is `dependabot[bot]`; it is removed from the message before the attribution rules run, so anything else in it is still checked. Reason: the no-trailers rule (AGENTS.md) stays as strict for every person and tool; Dependabot's sign-off is GitHub's own and cannot be turned off.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `pr-check.ts` checks the title with the pull request's author (`PR_AUTHOR`, set in `ci.yml`) and removes Dependabot's exact sign-off line from `dependabot[bot]` commits before the attribution rules; three DR-02.5 tests added. Local: pr-check and workflow-gates tests, `bun run check` pass. CI on the head commit: every check passed except `rust (macos-latest)`, still queued when last read.
- Left: the adviser checks the part, closes #530, merges #531, then asks Dependabot to rebase #491.
- Decisions: D1, D2.
- Files: `scripts/ci/pr-check.ts`, `scripts/ci/pr-check.test.ts`, `.github/workflows/ci.yml`.
- Open questions: none.
