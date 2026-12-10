# acceptance-test-results The acceptance check sees the Playwright and Rust results (#514)

Delivers PROGRESS.md Next up 1, the second of the Phase 0 review's gaps the owner chose to plan (2026-12-10): `12-phase-0.md` W3 and W5 promise that every test job's JUnit report reaches the `acceptance` job, so "has a test" means "has a test that passed in this run". Today only the Bun script tests and the Vitest packages do (`ci.yml:152` to `:185`); the app's e2e shards and the performance job write Playwright JUnit only into failure artifacts, the website's e2e runs in another workflow, and `cargo test` writes no report. Once a feature with Playwright or Rust criteria is marked Accepted, the check would report its criteria as not passed. Not in this plan: marking any feature Accepted (it needs a beta release), Dependabot (#513, #515).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue acceptance-test-results part N from docs/plans/tasks/acceptance-test-results/README.md.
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
| Worktree | `worktrees/acceptance-test-results` (a maintenance worktree; independent tasks may run in parallel, owner 2026-12-10) | 2026-12-10 |
| Branch | `ci/acceptance-test-results` from `origin/develop` at `976727d`; every part pulls it first | 2026-12-10 |
| Commits | `ci:[#514] summary` (or `feat:`/`test:` for script changes) | 2026-12-10 |
| Pull request | #536 (draft; part 3 marks it ready) | 2026-12-10 |
| CI | every part (a change to a workflow runs every job) | 2026-12-10 |
| Issues | #514; part sub-issues in the Parts table (label `part`) | 2026-12-10 |
| Criteria | DR-06.1 and DR-06.2 in `docs/plans/acceptance/08-distribution-website.md` (lines 48 and 49; ticked, their tests in `scripts/acceptance.test.ts` name them) | 2026-12-10 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `ci/acceptance-test-results`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Every job still reports on every change (no job-level `if`; no-ops are step conditions), and `bun test scripts/ci/workflow-gates.test.ts` passes. A part that adds or renames a job runs `bun scripts/ci/sync-required-checks.ts <pull request>` (dry run) and writes in Handoff what the adviser must apply; it never runs `--apply`.
- Actions are pinned to full commit SHAs with the version in a comment; a new tool is AGPL-compatible.
- Never run Playwright, the performance suite or a full `cargo build` locally; `cargo test` then `cargo clean` only if the part changes Rust config.
- No em-dash characters in any file.

## Shared result files

None: the output is the workflow and script changes with their tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-app-playwright-reports.md` | opus | #532 | The e2e shards and the performance job upload their JUnit reports on every run; `acceptance` waits for them and reads them; a test whose suite did not run in this change counts as not run (D3); tests naming DR-06 |
| 2 | `part-02-rust-reports.md` | sonnet | #533 | The Linux `rust` job writes JUnit with cargo-nextest and uploads it; `acceptance` reads it; a Rust test is matched by its function name |
| 3 | `part-03-website-reports-and-ready.md` | opus | #534 | The website workflow checks the WS and website-tested criteria against its own e2e reports (D4); every check green; the pull request ready |

The parts run one at a time, in order (all three change `ci.yml` or `scripts/acceptance.ts`).

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 App Playwright reports (2026-12-10)
- [x] Part 2 Rust reports (2026-12-10)
- [x] Part 3 Website reports and ready (2026-12-11)

## Decisions

- D1 (2026-12-10): every part commits and pushes to `ci/acceptance-test-results`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-10): parts 1 and 3 run on Opus, part 2 on Sonnet. Reason: 1 and 3 decide how reports flow between jobs and workflows and what "not run" means; 2 wires a known tool from exact steps.
- D3 (2026-12-10): a criterion's test that is named but whose suite did not run in this change (a no-op shard on a docs-only change) counts as not run (`passed: null`), never as failed; only a test that ran and failed, or a criterion with no test at all, fails an Accepted feature. Reason: no-op jobs must keep docs-only pull requests fast and green, as today.
- D4 (2026-12-10): the website's e2e stays in `website.yml`; its reports are checked there, by the same `acceptance.ts` limited to the tests that workflow runs, rather than carried across workflows. Reason: artifacts are per workflow run, and `website.yml` has its own gate.
- D5 (2026-12-10, adviser, part 2's Code section): the Rust report is placed in the `rust` suite by its file name, `rust-junit.xml` (`.config/nextest.toml`), checked before the other rules, as `performance-junit.xml` marks the performance suite. Reason: cargo-nextest names a top-level integration test without `::`, so the `::` rule alone misses it.
- D6 (2026-12-11, adviser, part 3's Code section): the website's JUnit file becomes `website-junit.xml`, placed in the `website` suite by its name (as D5), and the website build runs `acceptance.ts --run-results-only`, which fails only on an Accepted feature's criterion without a passing test in this run; the doc checks stay with `ci.yml`'s `acceptance` job. Reason: a doc problem must not fail the site build twice, and the website report shares the app's `.spec.ts` class names.

## Handoff

Each part replaces this section when it ends.

- Done: all 3 parts; the plan is finished and the pull request #536 is ready for the adviser's merge.
  - Part 1: the app's e2e shards and the performance job upload their JUnit reports on every run (`junit-*` artifacts); `acceptance` in `ci.yml` waits for them and reads them; a named test whose suite did not run counts as not run (D3).
  - Part 2: the Linux `rust` job runs cargo-nextest (profile `ci`, `.config/nextest.toml`) and uploads `rust-junit.xml` as `junit-rust`; `acceptance` reads it as the `rust` suite (D5).
  - Part 3: develop merged in (`0cf8e8d`). The website's CI JUnit file is `website/test-results/website-junit.xml`, placed in the `website` suite by its name (`resultSuite`, D6). `checkAcceptance` returns `runProblems` (the "is Accepted but ... has no passing test in this run" lines, still also in `problems`); `acceptance.ts --run-results-only` fails only on those. `website.yml`'s `website build` runs `bun scripts/acceptance.ts --reports website/test-results --run-results-only` after the e2e (`always()` with the website condition, a step condition, no job `if`). `scripts/acceptance.ts` is in `websitePatterns` (`scripts/ci/changes.ts`), tested in WS-01.2's list. Tests: `DR-06.1 a website report is read as the website suite` and `DR-06.2 run results only reports an Accepted feature's failed website test, not doc problems`.
- CI on `82cc0d6`: all 29 checks passed (CodeQL too) after one rerun: `e2e (parity 1/2)` failed in "Install Chromium for Playwright" (apt exit 100, before any test ran, a runner problem). The `website build` step logs `Results read: 18 website` and all 10 criteria the website tests name passed (PG-10.1, WS-01.1, WS-01.3, WS-03.2, WS-03.3, WS-05.1, WS-05.2, WS-06.1, WS-10.1, WS-10.3); `acceptance` logs `Results read: 812 playwright, 7 performance, 1 rust, 135 bun, 568 vitest`.
- Left for the adviser: merge #536 once every check on the head commit passes, fold the plan, close #534. No job was added or renamed, so no `sync-required-checks.ts --apply`. Watch RL-09.2 (`relationships.spec.ts`), which failed twice on one shard in part 2's run.
- Left for the owner: nothing in this plan. Marking a feature Accepted (needs a beta release) is where the new checks start to bite; Dependabot (#513, #515) stays separate.
- Decisions: D1 to D6.
- Files: `.config/nextest.toml`, `.github/workflows/ci.yml`, `.github/workflows/website.yml`, `website/playwright.config.ts`, `scripts/acceptance.ts`, `scripts/acceptance.test.ts`, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`.
- Open questions: none.
