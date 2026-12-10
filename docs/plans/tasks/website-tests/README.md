# website-tests Website tests

Delivers PROGRESS.md Next up 1, WS-10 Website tests: the Pages site's link crawler checks every page under the base path (WS-10.1), the axe tests are named for WS-10.2, and a Lighthouse test holds the landing page to at least 90 in performance, accessibility, best practices and SEO (WS-10.3). Not in this plan: the landing page redesign (WS-02, deferred by the owner), the user docs (WS-03.4, written for 1.0.0), versioned builds (WS-04).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue website-tests part N from docs/plans/tasks/website-tests/README.md.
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
| Worktree | `worktrees/website-tests` | 2026-12-10 |
| Branch | `feat/website-tests` from `origin/develop` at `ab37718`; every part pulls it first | 2026-12-10 |
| Commits | `<type>:[#288] summary` (#288 is the WS-10 feature issue) | 2026-12-10 |
| Pull request | #501 (draft; part 3 marks it ready) | 2026-12-10 |
| CI | every part | 2026-12-10 |
| Issues | feature #288 WS-10; part sub-issues in the Parts table (label `part`) | 2026-12-10 |
| Criteria | WS-10.1 to WS-10.3 in `docs/plans/acceptance/08-distribution-website.md` (lines 102 to 104) | 2026-12-10 |

The website's e2e runs in the `website build` job of `.github/workflows/website.yml` (`cd website && bun run test:e2e`, the whole Pages site built and served under `/dbtablesketch/`), and after a merge against the live site in `website live`.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/website-tests`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never run Playwright or Lighthouse on the laptop; the `website build` job runs them.
- The landing page's look and copy stay as they are (WS-02 is deferred by the owner); only changes that do not alter what the page shows are allowed.
- New dependencies only with an AGPL-compatible license; `bun scripts/ci/licenses.ts` must pass. Never add npm, pnpm or yarn lockfiles.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs (part 2 records the Lighthouse scores CI measured).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-link-crawler-and-axe-named.md` | sonnet | #498 | The crawler, named WS-10.1, starts from every docs page, `/changelog/`, `/llms.txt` and `/llms-full.txt` and follows the links in the text files too; the axe tests named WS-10.2 |
| 2 | `part-02-lighthouse-test.md` | opus | #499 | `lighthouse` added, a Playwright project that runs a WS-10.3 test on the landing page after the other tests, the scores CI measured in Handoff |
| 3 | `part-03-budgets-green-and-ready.md` | sonnet | #500 | The landing page meets every budget in CI without changing its look; every check green, the pull request ready |

The parts run one at a time, in order: 3 needs 2's scores; 1 stands alone but runs first on the one branch.

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Link crawler and axe named
- [x] Part 2 Lighthouse test
- [ ] Part 3 Budgets green and ready

## Decisions

- D1 (2026-12-10): every part commits and pushes to `feat/website-tests`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-10): WS-10.3 is a Playwright test that runs the `lighthouse` package (13.8.0, Apache-2.0) against Playwright's Chromium over a remote debugging port, not `@lhci/cli` with a `lighthouserc` (the 2026-11-30 handoff's idea). Reason: the acceptance check needs a passing test named `WS-10.3 ...`; a test in the existing `website build` job adds no new CI job or required check; `@lhci/cli` would add its own server, express, inquirer and a second Chrome on top of `lighthouse` itself. `07-site.md` says "Lighthouse budgets in a Playwright test" accordingly.
- D3 (2026-12-10): Lighthouse runs with its default settings (mobile form factor, simulated throttling), the median of 3 runs per category, in its own Playwright project that depends on the `chromium` project so no other test shares the CPU. Reason: the default is the score people know; the median and the quiet run keep CI noise out of a 90 budget.
- D4 (2026-12-10): part 1 runs on Sonnet, parts 2 and 3 on Opus. Reason: part 1 renames two tests and extends a loop from an exact Code section; parts 2 and 3 wire a new tool into Playwright and may need performance work judged against the unchanged look.
- D5 (2026-12-10, adviser after part 2): part 3 runs on Sonnet, not Opus, and changes no landing page code. Reason: part 2 measured every budget met in CI (performance 92, the others 100, the same in all three runs), so part 3 only confirms the checks, writes the pull request description and marks it ready from an exact Code section (D4 named Opus only for performance work).

## Handoff

Each part replaces this section when it ends.

- Done: part 2 (`18e1168`). `lighthouse` 13.8.0 in `website/package.json` devDependencies; `website/playwright.config.ts` exports `siteOrigin` and has two projects, `chromium` (ignores `lighthouse.spec.ts`) and `lighthouse` (only that spec, depends on `chromium`); `website/tests/e2e/landing-page-lighthouse.spec.ts` holds `WS-10.3 the landing page scores at least 90 ...`. Types used: `Result` from `lighthouse` (the `lhr`), as the Code section suggested. It passed in `website build` (run 48456847494, job 148847219555, 16.8s) with these medians on `http://127.0.0.1:4174/dbtablesketch/`: performance 92 (runs 92, 92, 92), accessibility 100, best practices 100, SEO 100 (each 100 in all three runs). No category was below 90, so no costliest audits were printed. Every check on `18e1168` passed.
- Left: part 3. Every budget already holds in CI; performance has 2 points of margin, so part 3 mainly confirms it stays green on its own run, then runs every check, writes the pull request description and marks #501 ready. The `website live` job on the pull request did not print a Lighthouse line (it does not run the site tests against a pull request); after the merge it runs the same project against the live site.
- Decisions: D1 to D4, no new ones.
- Files: `website/package.json`, `bun.lock`, `website/playwright.config.ts`, `website/tests/e2e/landing-page-lighthouse.spec.ts`. WS-10.3 is covered by that test, for ticking at the fold.
- Open questions: none.
