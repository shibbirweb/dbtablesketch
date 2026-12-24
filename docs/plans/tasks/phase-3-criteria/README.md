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
- [x] Part 3 Real-time (2026-12-25)
- [x] Part 4 Discussions (2026-12-25)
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
- D10 (2026-12-25, part 3): real-time editing is D26 in `04-decisions.md`: operations in the server's order, run by the same core everywhere, and no Yjs document; undo is one's own; the server keeps the DBML text, which always reads without errors. Reason: a merge does not know the model's rules, and text and schema would merge apart.
- D11 (2026-12-25, part 3): on a server every diagram is live, also for one person, and changes are saved as they are made; saving by `PUT` stays for editors without a WebSocket. Reason: one way to save, with no switch when a second person comes.
- D12 (2026-12-25, part 3): new features RT-04 to RT-07 beside RT-01 and RT-02. Reason: one feature each, with 7 to 10 criteria.
- D13 (2026-12-25, part 4): discussions are D27 in `04-decisions.md`: rows beside the document and never in it, so no revision and no undo step; "deleted" is worked out from the document; shared answers are the same bytes with and without threads; mails hold no message text; Markdown is drawn as elements, never as HTML. Reason: each rule can be tested whole, and nothing depends on a filter.
- D14 (2026-12-25, part 4): new features DS-09 (mentions and mails) and DS-10 (message text); rows A1 and A2 of D24 name the smaller actions (mark as read; reopen, attach elsewhere, change and delete one's own messages, see who can be mentioned). Reason: one feature each, and the route test of TM-03.1 needs a row for every route.

## Handoff

- Done: parts 1 to 4. Part 4 wrote D27 and 67 criteria: RT-03 discussions live (8), DS-01 threads (7), DS-02 starting and finding (7), DS-03 badges and unread (7), DS-04 resolving (4), DS-05 deleted objects (5), DS-06 who may write (7), DS-07 nothing in public (6), DS-08 hiding badges (3), DS-09 mentions and mails (7), DS-10 message text (6). Part 1's are D24, part 2's D25, part 3's D26. The status table counts 276 features and 1081 criteria.
- Checks: `acceptance.ts`, `plan.ts --check`, `no-em-dash.ts`, `links.ts` and Prettier on `docs/plans` pass. `bun run check` and 4 tests of `bun test scripts` need the WASM modules, which are not built in this worktree.
- CI: on part 4's starting commit `ddb150b3` nothing had failed when last read, but most checks were still queued (6 passed, 1 neutral, 25 not finished); the push of part 4 can cancel them. CI on part 4's commit is open: part 5 reads it first.
- Checked by the adviser on 2026-12-25: parts 1 to 4 are reviewed; D24 to D26 and part 4's decision stand; CI is read by the part after each.
- Left: part 5.
- For part 5, what the owner may want to change: invitations make accounts while sign-up is closed (on by default); the group Everyone starts at edit; guests never edit, so a personal diagram has no second editor; the instance admin sees nobody's diagrams; moving a diagram drops its grants, and only a team owner or admin moves one out; the only owner cannot delete their account while the team has others; folders are one level deep. From part 2: no SAML; sign-ins make no accounts by default; provider sessions end after 24 hours; a reset goes to an unconfirmed address too; the instance admin cannot read a team's audit log. From part 3: autosave off has no effect on a server while connected (RT-07.2); others see typed code when it reads without errors, not letter by letter (RT-06.2); viewers are seen by everybody (RT-02.6); one server process per instance; after 24 hours offline the waiting changes are not sent (RT-04.6). From part 4: a public visitor and the shared view never show discussions, also to somebody who could read them in the editor (DS-07.2); mails hold no message text (DS-09.5); what somebody wrote stays as "Deleted account" when their account is deleted (DS-01.7); edit deletes anybody's message, nobody changes another's (DS-06.3); a guest can mention only people who have written in the diagram's discussions (DS-09.2); threads go along when a diagram moves (DS-06.7).
- For part 5, the order: SV-11 before TM-09, AC-05 and AC-06; TM-08 after SV-10 (suspend) and before TM-10; SV-12 touches every write of rows A4 to C2, so it is cheapest right after teams, not last. Real-time: RT-05's recorder first (it needs no server and serves static mode), then RT-04 and RT-01 with RT-07, whose first part measures RT-01.9 and RT-06.8, then RT-06 (needs code mode, #1005, merged), then RT-02; RT-04 needs TM-03, and RT-03 needs RT-04. Discussions: DS-01 with DS-04, DS-06 and DS-10's server part first (they need only TM-03 and TM-06), then the panel (DS-02, DS-10), badges and unread (DS-03, DS-05, DS-08), DS-07 with the first routes and not at the end, then RT-03, then DS-09, whose mails need AC-06. DS-05.2 names Undo and Redo as they are after RT-05.
- To verify when building: the provider's container in CI (TM-08), `lettre`'s crypto backend and the encryption crate (SV-11), the server's time and memory for a live 2,000-table diagram (RT-01.9, RT-06.8), a rule for bare addresses as links (DS-10). The German layout types `;` with Shift, so Ctrl/Cmd+; and Ctrl/Cmd+Shift+; can meet there: `shortcuts.test.ts` needs both cases (DS-02.2).
- Decisions: D1 to D14.
- Files: `04-decisions.md` (D24 to D27, and D3 and D7 without Yjs), `09-core-interface.md` (Live editing, Discussions on the connection), `10-architecture.md`, `acceptance/02-diagrams-and-storage.md`, `acceptance/05-sharing-teams.md`, `acceptance/07-platform.md`, `acceptance/README.md`, `02-feature-inventory.md`, `03-feature-scope.md`, `06-data-model.md` (the tables), `11-ui-architecture.md` (routes).
- Open questions: none. For the adviser: SV-10, AC-05, AC-06, TM-09, TM-10, SV-11, SV-12, RT-04 to RT-07, DS-09 and DS-10 have no roadmap issue yet, TM-08 has a new name and SH-05 changed milestone, for the roadmap sync at the fold.
