# phase-0-review Phase 0 review against 12-phase-0.md

Delivers PROGRESS.md Next up 1: every Phase 0 criterion is ticked (25 / 25), so Phase 0 is reviewed against its plan, `docs/plans/12-phase-0.md`. Each done-when bullet, W0, Runtimes, workstreams W1 to W10 and the dependency list are checked against the repository and GitHub's live settings; the results go into `findings.md`; the last part brings the plan doc up to date and files real gaps as issues. Findings and doc edits only: no code, workflow or GitHub setting changes (a gap becomes an issue for a later task). No feature is marked Accepted: Definition of Done item 9 needs a beta release first (`acceptance/README.md`).

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-0-review part N from docs/plans/tasks/phase-0-review/README.md.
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
| Worktree | `worktrees/phase-0-review` | 2026-12-10 |
| Branch | `docs/phase-0-review` from `origin/develop` at `d8252ae`; every part pulls it first | 2026-12-10 |
| Commits | `docs:[#507] summary` (#507 is the review issue) | 2026-12-10 |
| Pull request | #512 (draft; part 4 marks it ready) | 2026-12-10 |
| CI | every part | 2026-12-10 |
| Issues | #507; part sub-issues in the Parts table (label `part`) | 2026-12-10 |
| Criteria | none new; the Phase 0 criteria (DR-01 to DR-03, DR-06, DR-07, WS-01, CR-01) are all ticked | 2026-12-10 |
| Live settings (2026-12-10) | default branch `develop`; merge commits only, branches deleted on merge; ruleset "Core Protection" (id 28317018) active; Pages `build_type` workflow, `html_url` `http://shibbir.me/dbtablesketch/` | 2026-12-10 |

The repository on `origin/develop` and GitHub's live settings are the truth; `HISTORY.md` may help find when something changed, but never stands in for checking the repository.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, commits, CI, end report line).
- Commit only to `docs/phase-0-review`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Parts 1 to 3 change only `findings.md` and this README. Part 4 changes only `docs/plans/12-phase-0.md`, `findings.md` and this README, and creates the gap issues.
- Read-only on GitHub: `gh api` GET requests only, never `--apply`, never a setting change, never `-X POST/PATCH/PUT/DELETE` (part 4 may only `gh issue create`). Print no tokens or secrets.
- Never run Playwright, Lighthouse or a full `cargo build`; reading files, `gh api`, `curl -sI` and the Bun scripts named in the part are enough. `cargo` only if a part names it, then `cargo clean`.
- Never edit `PROGRESS.md`, `HISTORY.md` or the acceptance files; findings about them go into `findings.md` for the adviser.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `findings.md` | parts 1 to 3 add rows, part 4 fills Result | One row per checked promise of `12-phase-0.md` |

Row format (a markdown table, one row per promise, in the order of the doc):

`| ID | Section | Plan says | Found | Kind | Action | Result |`

- ID: `R01`, `R02`, ... one more than the highest ID in the file; never reused or renumbered. A wrong row is marked `dropped: <reason>` in Kind, not deleted.
- Section: `Done-when 3`, `W0`, `Runtimes`, `W4`, `Dependencies`, with the doc's line (`12-phase-0.md:27`).
- Plan says: the promise, short, in the doc's words.
- Found: what is true now, with the evidence: `path:line`, the command and its key output, or the `gh api` path; and the PR or decision that changed it if known.
- Kind: `holds` (true as written), `drift` (the doc is out of date and the repository is right, a later decision or PR changed it), `gap` (the promise is not met and nothing dropped it), `superseded` (the section was replaced by a later doc).
- Action: `none` for holds; for drift the exact doc edit, as `old text` -> `new text` (short, unique phrases of `12-phase-0.md`); for gap an issue title and one-line body for part 4 to file; for superseded the pointer line to add.
- Result: empty until part 4 fills it (`edited`, `#<issue>`, `none`).

Group many identical holds into one row when they share a cause (for example "W3 jobs all report: changes, rust, js, ..."). Findings about `PROGRESS.md` (its Stage row says Phase 0) get Kind `drift` and Action `adviser: <edit>`; part 4 leaves them for the fold.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-done-when-and-runtimes.md` | opus | #508 | `findings.md` rows for the done-when bullets, W0, Runtimes and the workstream table (`12-phase-0.md:1` to `:101`) |
| 2 | `part-02-workstreams-w1-to-w5.md` | opus | #509 | Rows for W1 to W5 (`:102` to `:261`) |
| 3 | `part-03-workstreams-w6-to-w10.md` | opus | #510 | Rows for W6 to W10, Criteria and New dependencies (`:262` to `:525`) |
| 4 | `part-04-apply-findings.md` | sonnet | #511 | `12-phase-0.md` edited per the drift and superseded rows, Status line updated, gap issues filed, Result filled, the pull request ready |

The parts run one at a time, in order: parts 2 and 3 add rows after part 1's; part 4 needs all rows.

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Done-when and runtimes (2026-12-10, R01 to R18)
- [x] Part 2 Workstreams W1 to W5 (2026-12-10, R19 to R45)
- [ ] Part 3 Workstreams W6 to W10
- [ ] Part 4 Apply findings

## Decisions

- D1 (2026-12-10): every part commits and pushes to `docs/phase-0-review`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-10): parts 1 to 3 run on Opus, part 4 on Sonnet. Reason: deciding whether a promise holds, drifted or is a gap needs judgment; part 4 applies edits and files issues exactly as the rows say.
- D3 (2026-12-10): the review changes no code or settings; a gap becomes an issue for a later task. Reason: a review that also fixes would mix many unrelated changes into one docs pull request; the owner picks which gaps to plan.
- D4 (2026-12-10): no Phase 0 feature is set to Accepted in this plan. Reason: Definition of Done item 9 ("shipped in at least one beta release") cannot hold before `0.1.0-beta.1`.

## Handoff

Each part replaces this section when it ends.

- Done: part 1 (R01 to R18) and part 2 (2026-12-10, R19 to R45 for `12-phase-0.md:102` to `:261`): 20 holds (R19, R20, R22 to R29, R31, R34 to R36, R39, R41 to R45), 5 drift (R21, R30, R32, R33, R40), 2 gaps: R37 (Playwright and Rust test results never reach the `acceptance` job, so the first Accepted feature with such criteria fails `acceptance.ts --reports`) and R38 (the `pr` check refuses Dependabot pull requests: #491 fails on its `chore:[#310]: ...` title and its `Signed-off-by` trailer). 0 superseded. Next free ID: R46.
- Left: parts 3 and 4. Part 3: R37 also covers W5 `:253` to `:254`; R35 lists which CI scripts are tested from which test file; #491 (open Dependabot pull request) is the only Dependabot pull request so far. Part 4: R21, R30, R32, R33 and R40 actions contain escaped backticks and pipes (`\``, `\|`); R33 adds two table rows after the `acceptance` row. R38 is a gap only (an issue, no doc edit); the "(verify)" at `12-phase-0.md:189` stays until that issue is fixed.
- Decisions: D1 to D4; none new.
- Files: `docs/plans/tasks/phase-0-review/findings.md`, this README. Local checks: `bun scripts/ci/no-em-dash.ts`, Prettier on the plan folder.
- Open questions: none.
