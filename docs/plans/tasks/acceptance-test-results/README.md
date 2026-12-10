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
- [ ] Part 2 Rust reports (code pushed, CI result in Handoff)
- [ ] Part 3 Website reports and ready

## Decisions

- D1 (2026-12-10): every part commits and pushes to `ci/acceptance-test-results`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-10): parts 1 and 3 run on Opus, part 2 on Sonnet. Reason: 1 and 3 decide how reports flow between jobs and workflows and what "not run" means; 2 wires a known tool from exact steps.
- D3 (2026-12-10): a criterion's test that is named but whose suite did not run in this change (a no-op shard on a docs-only change) counts as not run (`passed: null`), never as failed; only a test that ran and failed, or a criterion with no test at all, fails an Accepted feature. Reason: no-op jobs must keep docs-only pull requests fast and green, as today.
- D4 (2026-12-10): the website's e2e stays in `website.yml`; its reports are checked there, by the same `acceptance.ts` limited to the tests that workflow runs, rather than carried across workflows. Reason: artifacts are per workflow run, and `website.yml` has its own gate.
- D5 (2026-12-10, adviser, part 2's Code section): the Rust report is placed in the `rust` suite by its file name, `rust-junit.xml` (`.config/nextest.toml`), checked before the other rules, as `performance-junit.xml` marks the performance suite. Reason: cargo-nextest names a top-level integration test without `::`, so the `::` rule alone misses it.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. The e2e shards upload `junit-e2e-<project>-<job index>` and the performance job `junit-performance` (only the JUnit file, `if: always()` when their area ran); `acceptance` needs `[changes, e2e, performance]` and downloads `junit-*` with `actions/download-artifact` v8.0.2 into `test-reports/playwright/`. CI on `c955e63` passed every check; the `acceptance` log shows six artifacts and `Results read: 812 playwright, 7 performance, 128 bun, 568 vitest`.
- Suite rule (`scripts/acceptance.ts`): `TestSuite` is `bun | vitest | playwright | performance | website | rust`. A test's suite comes from its file (`testFileSuite`): `.rs` rust; `.spec.ts` under `website/` website, under `/tests/performance/` performance, else playwright; other tests under `scripts/` or `website/` bun; the rest vitest. A result's suite comes from its report (`resultSuite`): a `file` attribute is Bun; a `.spec.ts` class name is Playwright, performance when the report file is `performance-junit.xml`; a `.test.ts` class name is Vitest; a name with `::` and none of these is Rust. `criterionPassed`: true if a test passed, null if no test's suite ran (D3), else false; a result of unknown format counts as every suite having run. Results match only tests of the same suite; Playwright names match `... › title`.
- Deviations from the Code section: no `merge-multiple` (every shard's report is `e2e-junit.xml`, so merged files would overwrite each other; each artifact gets its own folder); no `continue-on-error` (v8.0.2 does not fail on a pattern that matches nothing, `src/download-artifact.ts` lines 157 to 200); Playwright files are found by `.spec.ts`, not by `tests/` folder, since `apps/web/tests/design-parity/*.test.ts` runs in Vitest; performance and website are suites of their own, since they run on other changes or in another workflow.
- Docs-only check (D3): covered by the test `DR-06.2 an Accepted feature does not fail when its Playwright suite did not run` and the download step's behavior above; not seen on a docs-only CI run, since a workflow change runs every area.
- For part 2: the Rust report's test cases get suite `rust` from the `::` rule only when they have no `file` attribute and no `.test.ts`/`.spec.ts` class name; check the real cargo-nextest report and, if its class name or name breaks the rule, tighten `resultSuite` (a report file named like `rust-junit.xml` is the other option). `testPassed` already matches `module::function` by `::<function>`. The log line prints `Results read: <count> <suite>, ...`, so the Rust count shows there.
- Note: when an e2e shard or performance fails, `acceptance` is skipped (no job-level `if` is allowed); the `passed` gate still fails on the failed job.
- Left: parts 2 and 3.
- Decisions: D1 to D4; D5 added by the adviser with part 2's Code section.
- Files: `scripts/acceptance.ts`, `scripts/acceptance.test.ts`, `.github/workflows/ci.yml`.
- Open questions: none.
