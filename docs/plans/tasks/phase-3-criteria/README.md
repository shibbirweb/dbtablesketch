# phase-3-criteria Acceptance criteria for teams and real-time (#1024)

Milestone 0.4.0 is Phase 3 of `docs/plans/03-feature-scope.md`: teams and permissions, folders, real-time editing, discussions, single sign-on and email. Nothing of it is built before its acceptance criteria are written; this task writes them, decides what they need decided and orders the building.

It is done as Phase 2's were (`docs/plans/archive/phase-2-criteria/`).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-3-criteria part N from docs/plans/tasks/phase-3-criteria/README.md.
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
| Worktree | `worktrees/phase-3-criteria` | 2026-12-25 |
| Branch | `docs/phase-3-criteria` from `origin/develop` at `28e258ba`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#1024] summary` | 2026-12-25 |
| Pull request | #1030 (draft; part 5 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #1024 (planning); part sub-issues #1025 to #1029 (label `part`) | 2026-12-25 |
| Criteria | none ticked: this task writes criteria (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `docs/phase-3-criteria`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1024] merge develop into docs/phase-3-criteria"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/phase-3-criteria/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task changes docs only: nothing in `apps/`, `website/`, `crates/` or `packages/`, no CHANGELOG line, and `docs/wiki/` stays as it is.
- Criteria follow `docs/plans/acceptance/README.md`: numbered, one behavior each, and something a test in CI can check (a status code, a file, a count, a message), not a feeling. About 3 to 8 for a feature. A security rule names who is refused and with which code.
- Accepted features get no new criterion; what changes for them stands under the new feature. Write only the Phase 3 part of a feature and add one line for the rest: `Later: <what> (<phase>, <feature ID>).`
- Every feature is free for everyone, without tiers; optional limits are the admin's settings, off by default. Static mode has none of this milestone and says nothing about it.
- The owner wants no questions: take the option you recommend, write it into Decisions with its reason and into `docs/plans/04-decisions.md`, and go on.
- Look facts of libraries and protocols up in their own documentation, name the source, and mark what stays unverified as (verify). Licenses must fit AGPL-3.0.
- Before each commit run `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts` and `bun scripts/ci/links.ts`; the status table and its counts change with the criteria.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-teams-and-access.md` | opus | #1025 | Criteria for TM-01 to TM-07, DM-02, DM-06 and SH-05 |
| 2 | `part-02-email-and-single-sign-on.md` | opus | #1026 | Criteria for SMTP, invitations, notifications, password reset and TM-08 |
| 3 | `part-03-real-time.md` | opus | #1027 | Criteria for RT-01 and RT-02 and the decision on how changes meet |
| 4 | `part-04-discussions.md` | opus | #1028 | Criteria for DS-01 to DS-08 and RT-03 |
| 5 | `part-05-order-and-checks.md` | opus | #1029 | The building order as tasks, the status table and the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 Teams and access (2026-12-25)
- [x] Part 2 Email and single sign-on (2026-12-25)
- [ ] Part 3 Real-time
- [ ] Part 4 Discussions
- [ ] Part 5 Order and checks

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/phase-3-criteria`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): the milestone keeps the order people need it in: accounts and teams, then access to a diagram, then email, then real-time, then discussions, then single sign-on. Reason: each stands on the one before.
- D3 (2026-12-25, adviser): a server without email must stay fully usable: every invitation is also a link the inviter can copy. Reason: many self-hosted servers have no SMTP.
- D4 (2026-12-25, part 1): the rights matrix, the rule that the highest level wins, places, invitations, guests and moving are D24 in `04-decisions.md`. Reason: every later part names its rows.
- D5 (2026-12-25, part 1): SH-05 moved from Phase 5 to Phase 3 in `03-feature-scope.md`. Reason: this plan names it, and it needs only the levels of TM-03.
- D6 (2026-12-25, part 1): new feature SV-10, user management by the instance admin. Reason: Phase 3's scope and the Later lines of SV-05 and AC-01 promise it, and no ID held it.
- D7 (2026-12-25, part 2): email, single sign-on and the audit log are D25 in `04-decisions.md`: OpenID Connect with one provider, an identity is issuer plus subject and never an email, teams choose their claim values themselves, mails wait in memory. Reason: the later parts and the building tasks name its rules.
- D8 (2026-12-25, part 2): SAML is not in this milestone; an identity broker stands in its place, and it is looked at again after 1.0.0. Reason: the Rust library's rewrite was four days old, and a mistake there means signing in as anybody.
- D9 (2026-12-25, part 2): new features AC-05, AC-06, TM-09, TM-10, SV-11 and SV-12; TM-08 is only single sign-on now. Reason: one feature each, with 5 to 9 criteria.

## Handoff

- Done: parts 1 and 2. Part 2 wrote D25 and 49 criteria: AC-05 password reset (6), AC-06 notifications (7), TM-08 single sign-on (9), TM-09 invitations by email (5), TM-10 teams from the provider (6), SV-11 SMTP (8), SV-12 audit log (8). Part 1's are D24 and TM-01 to TM-07, SH-05, DM-02, DM-06 and SV-10. The status table counts 259 features and 963 criteria.
- Checks: `acceptance.ts`, `plan.ts --check`, `no-em-dash.ts`, `links.ts` and Prettier on `docs/plans` pass. `bun run check` and 4 tests of `bun test scripts` need the WASM modules, which are not built in this worktree.
- CI: on part 2's starting commit `2224e9a4` nothing had failed when read, with most jobs still queued (`ddda2540`'s run was cancelled by the next push, which is why `docker passed` and `website passed` are red there). Part 2's push replaces that run; CI on its commit is open: part 3 reads it first.
- Checked by the adviser on 2026-12-25: parts 1 and 2 are reviewed; D24 and D25 stand; CI is read by the part after each.
- Left: parts 3 to 5.
- For part 3: the level is asked on every request (TM-03), so a live connection has to end or drop to read-only when it changes; TM-03.5 has the two messages. View receives changes, edit sends them. SH-05's Later line waits for RT-01. Suspending, and the 24 hour end of a session from the provider (TM-08.7), end a live connection too; the editor must keep unsaved changes through the new sign-in.
- For part 4: view reads discussions (A1), comment writes (A2), edit deletes anybody's (A3). A guest sees nothing of the team (TM-06.3), so mentions must not offer a guest the member list. Discussions add their kinds to the notification registry (AC-06): each says who gets it, its default, and that it goes only to a confirmed address of somebody who can still read the thread (AC-06.4); AC-06.4 also says a mail holds nothing from inside the diagram, so decide whether a message's text may be in it. Deleting somebody else's message is row A3, which the audit log does not record.
- For part 5, what the owner may want to change: invitations make accounts while sign-up is closed (on by default); the group Everyone starts at edit; guests never edit, so a personal diagram has no second editor; the instance admin sees nobody's diagrams; moving a diagram drops its grants, and only a team owner or admin moves one out; the only owner cannot delete their account while the team has others; folders are one level deep. From part 2: no SAML; sign-ins make no accounts by default; provider sessions end after 24 hours; a reset goes to an unconfirmed address too; the instance admin cannot read a team's audit log.
- For part 5, the order: SV-11 before TM-09, AC-05 and AC-06; TM-08 after SV-10 (suspend) and before TM-10; SV-12 touches every write of rows A4 to C2, so it is cheapest right after teams, not last.
- To verify when building: the provider's container in CI (TM-08), `lettre`'s crypto backend and the encryption crate (SV-11).
- Decisions: D1 to D9.
- Files: `04-decisions.md` (D24, D25), `acceptance/02-diagrams-and-storage.md`, `acceptance/05-sharing-teams.md`, `acceptance/07-platform.md`, `acceptance/README.md`, `02-feature-inventory.md`, `03-feature-scope.md`, `06-data-model.md` (the tables), `11-ui-architecture.md` (routes).
- Open questions: none. For the adviser: SV-10, AC-05, AC-06, TM-09, TM-10, SV-11 and SV-12 have no roadmap issue yet, TM-08 has a new name and SH-05 changed milestone, for the roadmap sync at the fold.
