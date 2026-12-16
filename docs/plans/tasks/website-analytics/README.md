# website-analytics The live site's analytics beacon passes WS-02.2 (#737)

Cloudflare injects its Web Analytics beacon (`https://static.cloudflareinsights.com/beacon.min.js/...`) into the live site, so `website live` fails WS-02.2's test "the landing page loads nothing from other sites and sets no cookies" on `develop`. The owner keeps Cloudflare Web Analytics on (2026-12-16), so WS-02.2 is reworded (`docs/plans/acceptance/08-distribution-website.md`, unticked until `website live` passes on `develop`) and the test allows only Cloudflare Web Analytics URLs.

The work is one short part. Run it in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue website-analytics part N from docs/plans/tasks/website-analytics/README.md.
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
| Worktree | `worktrees/website-analytics` (a maintenance worktree; no feature worktree is open) | 2026-12-16 |
| Branch | `fix/website-analytics` from `origin/develop` at `9ea0e53`; the part pulls it first | 2026-12-16 |
| Commits | `<type>:[#737] summary` | 2026-12-16 |
| Pull request | #739 (draft; part 1 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #737 (the bug); part sub-issue #738 (label `part`) | 2026-12-16 |
| Criteria | WS-02.2 in `docs/plans/acceptance/08-distribution-website.md` (reworded and unticked in the plan commit; the adviser ticks it once `website live` passes on `develop`) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/website-analytics`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 32 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com`.
- Never close or edit the part issue; the adviser closes it once it has checked the part.
- Allow only Cloudflare Web Analytics URLs, by exact host and path start; every other site still fails the test, and cookies stay forbidden. Never run Playwright locally: the `website` job runs the test on the local build (no beacon there), `website live` runs it on the live site after the merge.
- The site's copy and docs never claim "no tracking" or "no analytics" (owner, 2026-12-16). No em-dash characters in any file.

## Shared result files

None: the output is the test change. Handoff carries what the adviser needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-allow-the-analytics-beacon.md` | sonnet | #738 | WS-02.2's test allows only Cloudflare Web Analytics URLs, its title follows the reworded criterion, the pull request ready |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Allow the analytics beacon

## Decisions

- D1 (2026-12-16): one part on Sonnet. Reason: a small test change with exact steps, as `mariadb-sql-export` was (#640).
- D2 (2026-12-16, owner): Cloudflare Web Analytics stays on. WS-02.2 and `07-site.md` reworded in the plan commit: nothing from other sites and no cookies, apart from the host's analytics beacon.
- D3 (2026-12-16, adviser): no CHANGELOG line: the app does not change, and the site already loads the beacon.

## Handoff

- Done: part 1. `website/tests/e2e/landing-page.spec.ts` has `isHostAnalyticsUrl` (exact origin and path start for `static.cloudflareinsights.com/beacon.min.js` and `cloudflareinsights.com/cdn-cgi/rum`), both lists filter with it, the test title follows the reworded WS-02.2, the cookies check is unchanged.
- Left: the adviser checks the head commit's check runs, closes #738, merges, then checks `website live` on `develop` and ticks WS-02.2 once it passes.
- Decisions: D1 to D3.
- Open questions: the `cloudflareinsights.com/cdn-cgi/rum` report address is unverified (Cloudflare's get-started page did not name it); if `website live` shows another beacon address, add it by exact host and path. `bun run check` fails in `apps/web` typecheck only because the wasm modules are not built in this worktree (unrelated); the website package passes.
