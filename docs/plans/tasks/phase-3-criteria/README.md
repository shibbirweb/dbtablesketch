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
- [x] Part 5 Order and checks (2026-12-25)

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

- D15 (2026-12-25, part 5): the building order is 18 tasks in two lanes, in `03-feature-scope.md` (Building order of Phase 3): people and accounts in lane A, undo, live editing and the discussions' screens in lane B. Reason: two tasks can run at once without two canvas tasks, and each leaves `develop` ready for a beta. Email's sending comes earlier than D2 says, since it needs no teams.
- D16 (2026-12-25, part 5): live editing is built server first (`live-server`, `live-code`), and `live-editor` turns it on whole. Reason: an editor that is live but does not save, or not in Code mode, must not reach `develop`.
- D17 (2026-12-25, part 5): what did not fit together is settled in the criteria: Private embed is offered although SH-02.1 disables Embed; a person who is no guest gets 403 on leaving a diagram; the audit log records no reads; the dialog of SV-10.5 is the one place where an instance admin sees a team's name and members; a mail still waiting at a stop shows Not sent. Reason: each was a contradiction or a gap between two parts.

## Handoff

- Done: all five parts. Part 5 read the 238 criteria of 35 features as one, settled what did not fit (D17), filled the rights matrix of D24 (live connection, embed token, leaving as a guest, the provider's values, the audit log, the pages open without a session) and wrote the building order into `03-feature-scope.md`: 18 tasks in two lanes, about 110 parts, each criterion named once (checked with a script), and the list of criteria that wait for a later task.
- Checks: `acceptance.ts` (276 features, 1081 criteria), `plan.ts --check` (36 issues in 0.4.0), `no-em-dash.ts`, `links.ts` and Prettier pass. 4 tests of `bun test scripts` need the WASM modules, which are not built in this worktree; CI runs them.
- CI: on part 4's handover `37ef00a1` nothing had failed when last read, with 23 checks not finished. `develop` (`cce34b0f`, code mode) is merged in. The pull request was marked ready only after every check on its head commit had passed.
- Left: nothing in this task. The adviser checks CI on the head commit, merges and folds. At the fold the roadmap sync makes the issues of SV-10 to SV-12, AC-05, AC-06, TM-09, TM-10, RT-04 to RT-07, DS-09 and DS-10, renames TM-08 and moves SH-05 to 0.4.0. SPIKE-05 is not needed any more (D26): its text in `scripts/roadmap/config.ts` says so, and its issue can be closed as not planned.
- First tasks: `teams-and-levels` (A1) and `own-undo` (B1); they share no files.
- What the owner may want to change, with the choice made for each. Nothing waits for an answer:
  - Teams and access (D24)
    - Invitations make accounts while sign-up is closed: yes, with a setting to turn it off.
    - The group Everyone starts at edit.
    - Guests view or comment and never edit, so a personal diagram has no second editor.
    - The instance admin sees nobody's diagrams, and a team's name and members only when deleting its only owner.
    - Moving a diagram drops its grants, and only a team owner or admin moves one out.
    - The only owner cannot delete their account while the team has others.
    - Folders are one level deep.
  - Email, single sign-on and the audit log (D25)
    - No SAML; an identity broker stands in its place.
    - Sign-ins at the provider make no accounts by default, and their sessions end after 24 hours.
    - A password reset goes to an unconfirmed address too.
    - The instance admin cannot read a team's audit log.
  - Live editing (D26)
    - Autosave off has no effect on a server while connected (RT-07.2).
    - Others see typed code when it reads without errors, not letter by letter (RT-06.2).
    - Viewers are seen by everybody (RT-02.6).
    - An instance is one server process.
    - After 24 hours offline the waiting changes are not sent (RT-04.6).
  - Discussions (D27)
    - The shared view never shows them, also to somebody who could read them in the editor (DS-07.2).
    - Mails hold no message text (DS-09.5).
    - Messages stay as "Deleted account" when their author's account is deleted (DS-01.7).
    - Edit deletes anybody's message, and nobody changes another's (DS-06.3).
    - A guest can mention only people who have written in the diagram's discussions (DS-09.2).
    - Threads go along when a diagram moves (DS-06.7).
  - The order (D15): single sign-on is the last task of lane A.
- To verify when building: the provider's container in CI (TM-08), `lettre`'s crypto backend and the encryption crate (SV-11), the server's time and memory for a live 2,000-table diagram (RT-01.9, RT-06.8), a rule for bare addresses as links (DS-10), the German layout's `;` with Shift, where Ctrl/Cmd+; and Ctrl/Cmd+Shift+; can meet (`shortcuts.test.ts` needs both, DS-02.2).
- Decisions: D1 to D17.
- Files: `03-feature-scope.md` (the order), `04-decisions.md` (D24 to D27, and D3 and D7 without Yjs), `02-feature-inventory.md`, `06-data-model.md` (the tables), `09-core-interface.md` (Live editing), `10-architecture.md`, `11-ui-architecture.md` (routes), `acceptance/02-diagrams-and-storage.md`, `acceptance/05-sharing-teams.md`, `acceptance/07-platform.md`, `acceptance/README.md`.
- Open questions: none.
