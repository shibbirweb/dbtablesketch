# website-live-fix Website live tests green again

Delivers PROGRESS.md Next up 1: the `website live` job (`.github/workflows/website.yml`), red on every push to `develop` since #480, passes again, so the deployed site is tested after each merge and the WS-10.3 Lighthouse test runs against it. Not in this plan: any change to the app, the website or the Cloudflare settings of the custom domain.

The work is one short part (D2).

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue website-live-fix part N from docs/plans/tasks/website-live-fix/README.md.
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
| Worktree | `worktrees/website-live-fix` | 2026-12-10 |
| Branch | `fix/website-live-fix` from `origin/develop` at `56b02b8`; every part pulls it first | 2026-12-10 |
| Commits | `<type>:[#503] summary` (#503 is the issue) | 2026-12-10 |
| Pull request | #505 (draft; part 1 marks it ready) | 2026-12-10 |
| CI | every part | 2026-12-10 |
| Issues | #503; part sub-issue in the Parts table (label `part`) | 2026-12-10 |
| Criteria | none new; the fix makes WS-01.3, PG-10.1 and WS-10.3 pass on the live site | 2026-12-10 |

`website live` runs only on pushes to `develop` (`is_deploy`), so a pull request cannot show it; the adviser checks it on the merge commit (D3).

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/website-live-fix`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never run Playwright on the laptop.
- No em-dash characters in any file.

## Shared result files

None: the output is the workflow and test changes. Handoff carries what the adviser needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-final-address-and-own-scripts.md` | sonnet | #504 | `website live` tests the address the deployed site's redirects end at, and the PG-10.1 script check looks only at scripts from the site's own origin |

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Final address and own scripts

## Decisions

- D1 (2026-12-10): the part commits and pushes to `fix/website-live-fix`, CI runs on its push, the adviser opens the draft pull request and the part issue, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-10): one part on Sonnet, below the usual 3 to 12. Reason: the fix is two small edits with exact code (a workflow step and one test filter); splitting it would cost more sessions than it saves. The plan folder, issue and pull request still track it.
- D3 (2026-12-10): causes, from run 48460414298 (`1800c32`) and its `live-site-playwright-results` artifact. (a) The deploy reports `http://shibbir.me/dbtablesketch/`, the site redirects to `https`, and `answeredStorageState(siteUrl.origin)` (`website/playwright.config.ts:33`) stores the first-visit answer for the `http` origin, so on `https` the app shows "Where should new diagrams be saved?" and `createDiagramInApp` times out (WS-01.3 and the PG-10.1 deep link test). (b) The custom domain's Cloudflare injects its Web Analytics script from another host; `pages-app-deploy.spec.ts:11` to `:21` compare only script paths, so `/beacon.min.js/...` counts as outside `/dbtablesketch/app/`. Fix (a) by testing the final address (`curl --write-out '%{url_effective}'`), (b) by checking only scripts from the site's origin: a script the host adds is not the app's code. Whether to keep Cloudflare Web Analytics is the owner's choice, outside this plan.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `website.yml` wait step now has `id: live_site`, writes the final address after redirects to its output, and "Test the live site" uses it; the PG-10.1 script check counts only scripts from `siteOrigin`. Local checks passed (workflow tests, `bun run check`).
- Left: the adviser checks `website live` on the merge commit after merging (it runs only on `develop` pushes).
- Decisions: D1 to D3.
- Files: `.github/workflows/website.yml`, `website/tests/e2e/pages-app-deploy.spec.ts`.
- Open questions: none.
