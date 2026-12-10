# performance-budgets Performance budgets in CI: import time and bundle size (PF-03)

Delivers PF-03.1 and PF-03.2, Phase 1 criteria with no full test: CI measures the import time of a 1 MB SQL file (under 1 s), the auto layout of 200 tables (under 500 ms) and the app's JavaScript bundle size, and fails when a budget is exceeded; every budget lives in one config file. Auto layout is already measured (`apps/web/tests/performance/auto-layout-speed.spec.ts`, a test named PF-03.1) and `performance-budgets.json` already holds the canvas, auto layout and import budgets; the import test (`import-speed.spec.ts`, CR-02.2) measures long tasks, not the total time, and no bundle size is measured. Independent of the `schema-issues` and `hosted-database-dumps` tasks running beside it (owner, 2026-12-11). Not in this plan: WASM size budgets (Phase 1b), the canvas budgets (PF-01, done).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue performance-budgets part N from docs/plans/tasks/performance-budgets/README.md.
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
| Worktree | `worktrees/performance-budgets` (runs beside `schema-issues` and `hosted-database-dumps`; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/performance-budgets` from `origin/develop` at `525debd`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#258] summary` (PF-03 is #258) | 2026-12-11 |
| Pull request | #557 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part (the performance job runs on changes to the canvas, the core and the performance tests, `scripts/ci/changes.ts` `canvasPatterns`) | 2026-12-11 |
| Issues | #258; part sub-issues #553 to #555 (label `part`) under #258, in the Parts table | 2026-12-11 |
| Criteria | PF-03.1 and PF-03.2 in `docs/plans/acceptance/07-platform.md` | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/performance-budgets`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Every budget number lives in `performance-budgets.json` and is read from there (PF-03.2); a part never raises a budget to make a test pass: it records the measured numbers in Handoff and stops for the adviser (`Part N blocked`).
- Every CI job still reports on every change (no job-level `if`; no-ops are step conditions) and `bun test scripts/ci/workflow-gates.test.ts` passes. A part that adds or renames a job runs `bun scripts/ci/sync-required-checks.ts <pull request>` (dry run) and writes in Handoff what the adviser must apply; it never runs `--apply`.
- Do not touch `ts-core/validation/`, the Issues panel or `ts-core/import/` (the `schema-issues` and `hosted-database-dumps` tasks change them now); measuring the importer from the performance test is fine.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never run Playwright or the performance suite locally; CI runs them (AGENTS.md, Keep the laptop responsive).
- No em-dash characters in any file.

## Shared result files

None: the output is the tests, the script and the budgets file. Handoff carries the measured numbers each part saw on CI.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import-time.md` | opus | #553 | `import.milliseconds` (1000) in `performance-budgets.json` and a performance test named PF-03.1 that times a 1 MB SQL import from choosing the file to the imported tables in the status bar, measured on CI |
| 2 | `part-02-bundle-size.md` | opus | #554 | A script that measures the built app's JavaScript (the start page's first load and the total, gzip), its budgets in `performance-budgets.json`, a CI step that fails over budget, and tests naming PF-03.1 |
| 3 | `part-03-one-file-and-ready.md` | sonnet | #555 | A test naming PF-03.2 that every performance test and the bundle script read their budgets from `performance-budgets.json`, its `$comment` up to date, every check green, the pull request ready |

The parts run one at a time, in order (all change `performance-budgets.json`).

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Import time (2026-12-11: 826 ms on CI, budget 1000 ms)
- [x] Part 2 Bundle size (2026-12-11: first load 188895 B, total 523611 B gzip on CI; budgets 210000 B and 580000 B)
- [ ] Part 3 One file and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/performance-budgets`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: timing an import in the browser and deciding what the bundle size counts need judgment; part 3 is a test from listed steps and the release steps.
- D3 (2026-12-11, part 2): the first load also counts the start page's route node (`_app/immutable/nodes/<n>.*.js`, `n` read from the app entry's router dictionary, `"/":[n]`) and follows static imports. Reason: the static build's `index.html` is the fallback for every route, so its modulepreload list is only the shell: it leaves out the start page's own code (a 237 kB chunk before gzip) and one side-effect chunk `nodes/0` imports. Without them the first-load budget would not see the start page grow. The script fails loudly when the dictionary has no `"/"` route.

## Handoff

Each part replaces this section when it ends.

- Done: part 2. `scripts/bundle-size.ts`: `bundleSizes(buildFolder)` returns `firstLoadGzipBytes`, `totalGzipBytes` and `firstLoadFiles` (gzip level 9 per file, summed); `bundleProblems(sizes, budget)` returns one line per budget exceeded; the entry reads `performance-budgets.json`'s `bundle`, measures `apps/web/build`, prints both sizes and the first-load files, exits 1 over budget (or with no build). First load is every `_app/immutable/...js` path `index.html` names (modulepreloads and the inline `import(...)` calls; there is no `<script type="module">`), plus the start page's route node (D3), followed through static imports (`from "x.js"`, `import "x.js"`; dynamic `import(` is not followed). SvelteKit's modulepreload list was not complete (it misses `chunks/B2scwgNE.js`, which `nodes/0` imports for side effects), so following imports is needed. Total is every `.js` under `_app/immutable/`, the core worker included. `scripts/bundle-size.test.ts` has 6 tests named `PF-03.1 ...` on a fake build in a temp folder (first-load files and bytes, total bytes, a missing start route throws, within budget, both budgets exceeded, the budgets file has both numbers). `ci.yml` `js` job has the step "Bundle size against its budget (PF-03.1)" after "Script tests" (a step, no new job, no sync needed). `performance-budgets.json` has `bundle.firstLoadGzipBytes` 210000 and `bundle.totalGzipBytes` 580000, and its `$comment` says what each counts and the rule (measured on CI plus about 10%, rounded up to the next 10 kB), replacing the "added here when they are checked" sentence for bundles (the WASM sentence stays). No CHANGELOG line: CI only.
- Measured: laptop 188893 B first load (15 files), 523423 B total; CI (`f92065d`, run 48636270289, `js` job) 188895 B and 523611 B. CI's numbers give the same budgets by the rule (207785 to 210000, 575972 to 580000).
- CI on `f92065d`: every job passed except `rust (macos-latest)`, cancelled because no hosted macOS runner picked it up ("not acquired by Runner of type hosted"), which failed `passed`; not caused by this part (no Rust change). The re-run (`gh run rerun 48636270289 --failed`, attempt 2) was cancelled the same way after 15 minutes in the queue ("capacity constraints" on macOS arm64 runners). If the push of this README hits it again, the adviser re-runs it once runners free up; every other job, `js` (with the new step), `performance`, the e2e shards and CodeQL, passed.
- Left: part 3 (one-file test for PF-03.2, every check, pull request ready). Part 3's test can read the bundle budgets through `scripts/bundle-size.ts` (its entry reads `budgets.bundle`).
- Decisions: D3 (first load counts the start page's node).
- Files: `scripts/bundle-size.ts`, `scripts/bundle-size.test.ts`, `performance-budgets.json`, `.github/workflows/ci.yml`, this README.
- Open questions: none.
